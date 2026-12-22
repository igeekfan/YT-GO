package core

import (
	"regexp"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	maxConsoleLogLines = 500
	maxTaskLogLines    = 200
	maxTasksWithLogs   = 100
	maxLogLineLength   = 4000
	logFlushDelay      = 2 * time.Second
	logBatchSize       = 100
)

// LogLine is one line of the log. TaskID is empty for lines that belong to no download.
type LogLine struct {
	TaskID string    `json:"taskId"`
	Time   time.Time `json:"time"`
	Line   string    `json:"line"`
}

// LogHistory holds the log of the whole app and the log of each task.
type LogHistory struct {
	Console []LogLine            `json:"console"`
	Tasks   map[string][]LogLine `json:"tasks"`
}

// LogRecord is a saved log line. A line leaves the console when the user clears it,
// and leaves its task when the task is removed. It is deleted once it is in neither.
type LogRecord struct {
	ID      int64  `gorm:"primaryKey;autoIncrement:false"`
	TaskID  string `gorm:"not null"`
	Time    time.Time
	Line    string `gorm:"not null"`
	Console bool   `gorm:"not null"`

	inTask bool
	saved  bool
	gone   bool
}

type logChanges struct {
	clearConsole bool
	deleted      []int64
	written      []LogRecord
}

// logStore keeps a limited number of lines in memory and saves them in batches.
type logStore struct {
	flushMu sync.Mutex // Keeps batches in order.

	mu           sync.Mutex
	nextID       int64
	console      []*LogRecord
	tasks        map[string][]*LogRecord
	dirty        map[*LogRecord]struct{}
	deleted      []int64
	clearConsole bool
	open         bool // Lines are only saved between Startup and Shutdown.
	timer        *time.Timer
}

func newLogStore() *logStore {
	return &logStore{nextID: 1, tasks: make(map[string][]*LogRecord), dirty: make(map[*LogRecord]struct{})}
}

var (
	logProgressPattern = regexp.MustCompile(`^\[[^\]\s]+\]\s*[\d.]+% of`)
	logUserInfoPattern = regexp.MustCompile(`([A-Za-z][A-Za-z0-9+.-]*://)[^\s/'"]*@`)
	logHeaderPattern   = regexp.MustCompile(`(?im)\b((?:set-)?cookie|(?:proxy-)?authorization)(["']?\s*[:=]).*$`)
	logSecretPattern   = regexp.MustCompile(`(?i)(--(?:username|password|video-password|twofactor|ap-username|ap-password|client-certificate-password))([ =])\S+`)
)

// redactLogLine removes sign-in details, because saved logs outlive the session.
func redactLogLine(line string) string {
	line = downloadErrorURLPattern.ReplaceAllStringFunc(line, downloadHistoryURL)
	line = logUserInfoPattern.ReplaceAllString(line, "$1***@")
	line = logSecretPattern.ReplaceAllString(line, "$1$2***")
	line = logHeaderPattern.ReplaceAllString(line, "$1$2 ***")
	if len(line) > maxLogLineLength {
		line = strings.ToValidUTF8(line[:maxLogLineLength], "") + "…"
	}
	return line
}

func (l *logStore) add(taskID, line string, flush func()) {
	record := &LogRecord{TaskID: taskID, Time: time.Now(), Line: redactLogLine(line), Console: true, inTask: taskID != ""}

	l.mu.Lock()
	defer l.mu.Unlock()
	defer l.scheduleLocked(flush)
	// A running download reports its progress every second, so the latest line replaces the one before.
	if lines := l.tasks[taskID]; len(lines) > 0 && logProgressPattern.MatchString(record.Line) {
		if last := lines[len(lines)-1]; last.Console && logProgressPattern.MatchString(last.Line) {
			last.Time, last.Line = record.Time, record.Line
			l.dirty[last] = struct{}{}
			return
		}
	}
	record.ID = l.nextID
	l.nextID++
	l.insertLocked(record)
	l.dirty[record] = struct{}{}
}

func (l *logStore) insertLocked(record *LogRecord) {
	if record.Console {
		l.console = append(l.console, record)
		if len(l.console) > maxConsoleLogLines {
			oldest := l.console[0]
			l.console = l.console[1:]
			oldest.Console = false
			l.releaseLocked(oldest)
		}
	}
	if !record.inTask {
		return
	}
	lines := append(l.tasks[record.TaskID], record)
	if len(lines) > maxTaskLogLines {
		oldest := lines[0]
		lines = lines[1:]
		oldest.inTask = false
		l.releaseLocked(oldest)
	}
	l.tasks[record.TaskID] = lines
	if len(l.tasks) > maxTasksWithLogs {
		quietest := record.TaskID
		for id, lines := range l.tasks {
			if lines[len(lines)-1].ID < l.tasks[quietest][len(l.tasks[quietest])-1].ID {
				quietest = id
			}
		}
		l.removeTaskLocked(quietest)
	}
}

// releaseLocked deletes a line that is no longer shown anywhere.
func (l *logStore) releaseLocked(record *LogRecord) {
	if record.Console || record.inTask || record.gone {
		return
	}
	record.gone = true
	delete(l.dirty, record)
	if record.saved {
		l.deleted = append(l.deleted, record.ID)
	}
}

func (l *logStore) removeTaskLocked(taskID string) {
	for _, record := range l.tasks[taskID] {
		record.inTask = false
		l.releaseLocked(record)
	}
	delete(l.tasks, taskID)
}

func (l *logStore) removeTasks(ids []string, flush func()) {
	l.mu.Lock()
	defer l.mu.Unlock()
	for _, id := range ids {
		l.removeTaskLocked(id)
	}
	l.scheduleLocked(flush)
}

func (l *logStore) clear() {
	l.mu.Lock()
	defer l.mu.Unlock()
	for _, record := range l.console {
		record.Console = false
		l.releaseLocked(record)
	}
	l.console = nil
	l.clearConsole = true
}

func (l *logStore) scheduleLocked(flush func()) {
	if l.open && l.timer == nil && (len(l.dirty) > 0 || len(l.deleted) > 0) {
		l.timer = time.AfterFunc(logFlushDelay, flush)
	}
}

// restore puts the saved lines in front of the ones logged since the app started.
func (l *logStore) restore(records []LogRecord, taskIDs map[string]bool, flush func()) {
	l.mu.Lock()
	defer l.mu.Unlock()
	recent := l.console
	l.nextID, l.console, l.deleted = 1, nil, nil
	l.tasks = make(map[string][]*LogRecord)
	clear(l.dirty)
	for i := range records {
		record := &records[i]
		record.saved = true
		record.inTask = record.TaskID != "" && taskIDs[record.TaskID]
		l.nextID = record.ID + 1
		if !record.Console && !record.inTask {
			l.releaseLocked(record)
			continue
		}
		l.insertLocked(record)
	}
	for _, record := range recent {
		record.ID = l.nextID
		l.nextID++
		l.insertLocked(record)
		l.dirty[record] = struct{}{}
	}
	l.open = true
	l.scheduleLocked(flush)
}

// take returns what has to be saved since the last call.
func (l *logStore) take(closing bool) logChanges {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.timer != nil {
		l.timer.Stop()
		l.timer = nil
	}
	if !l.open {
		return logChanges{}
	}
	changes := logChanges{clearConsole: l.clearConsole, deleted: l.deleted}
	for record := range l.dirty {
		record.saved = true
		changes.written = append(changes.written, *record)
	}
	l.clearConsole, l.deleted = false, nil
	clear(l.dirty)
	if closing {
		l.open = false
	}
	return changes
}

func (l *logStore) history() LogHistory {
	l.mu.Lock()
	defer l.mu.Unlock()
	copyLines := func(records []*LogRecord) []LogLine {
		lines := make([]LogLine, len(records))
		for i, record := range records {
			lines[i] = LogLine{TaskID: record.TaskID, Time: record.Time, Line: record.Line}
		}
		return lines
	}
	result := LogHistory{Console: copyLines(l.console), Tasks: make(map[string][]LogLine, len(l.tasks))}
	for id, records := range l.tasks {
		result.Tasks[id] = copyLines(records)
	}
	return result
}

func (c logChanges) empty() bool {
	return !c.clearConsole && len(c.deleted) == 0 && len(c.written) == 0
}

func (c logChanges) save(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		if c.clearConsole {
			if err := tx.Where("task_id = ''").Delete(&LogRecord{}).Error; err != nil {
				return err
			}
			if err := tx.Model(&LogRecord{}).Where("console").Update("console", false).Error; err != nil {
				return err
			}
		}
		for start := 0; start < len(c.deleted); start += logBatchSize {
			ids := c.deleted[start:min(start+logBatchSize, len(c.deleted))]
			if err := tx.Delete(&LogRecord{}, ids).Error; err != nil {
				return err
			}
		}
		if len(c.written) == 0 {
			return nil
		}
		return tx.Clauses(clause.OnConflict{UpdateAll: true}).CreateInBatches(c.written, logBatchSize).Error
	})
}

func (s *Service) restoreLogs(db *gorm.DB) error {
	var records []LogRecord
	if err := db.Order("id").Find(&records).Error; err != nil {
		return err
	}
	s.mu.RLock()
	taskIDs := make(map[string]bool, len(s.downloads))
	for id := range s.downloads {
		taskIDs[id] = true
	}
	s.mu.RUnlock()
	s.logs.restore(records, taskIDs, s.flushLogs)
	return nil
}

func (s *Service) flushLogs() {
	if s.ensureRuntime() != nil {
		return // Shutdown saves the rest.
	}
	s.logs.flushMu.Lock()
	defer s.logs.flushMu.Unlock()
	if changes := s.logs.take(false); !changes.empty() {
		if err := s.submitPersistence(persistenceOperation{kind: persistenceSaveLogs, logs: changes}); err != nil {
			s.recordPersistenceError(err)
		}
	}
}

// closeLogs saves the last lines before the database closes.
func (s *Service) closeLogs(writerStarted bool) {
	s.logs.flushMu.Lock()
	defer s.logs.flushMu.Unlock()
	changes := s.logs.take(true)
	if changes.empty() {
		return
	}
	operation := persistenceOperation{kind: persistenceSaveLogs, logs: changes}
	save := s.submitPersistence
	if !writerStarted {
		save = s.applyPersistenceOperation
	}
	if err := save(operation); err != nil {
		s.recordPersistenceError(err)
	}
}

// GetLogs returns the log lines kept from this and earlier runs.
func (s *Service) GetLogs() LogHistory {
	return s.logs.history()
}

// ClearLogs empties the app log, also on disk. A task keeps its own log until it is removed.
func (s *Service) ClearLogs() error {
	if err := s.ensureRuntime(); err != nil {
		return err
	}
	s.logs.clear()
	s.flushLogs()
	return s.flushPersistence()
}
