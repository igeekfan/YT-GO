package core

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/lrstanley/go-ytdlp"
)

func (s *Service) loadFromDB() error {
	db := s.database()
	if db == nil {
		return nil
	}
	var records []DownloadRecord
	if err := db.Order("created_at desc").Find(&records).Error; err != nil {
		return err
	}
	s.mu.Lock()
	for _, record := range records {
		task := recordToTask(record)
		s.downloads[task.ID] = task
	}
	s.mu.Unlock()
	return nil
}

type queuedDownload struct {
	taskID string
	ready  chan struct{}
}

const youtubeOutputPrefix = "[YT-GO-YOUTUBE]"

func (s *Service) enqueueDownload(req DownloadRequest, ytdlpPath string) (string, error) {
	s.lifecycleMu.Lock()
	defer s.lifecycleMu.Unlock()
	if !s.accepting {
		return "", s.localizeError("download.service_closed", ErrServiceClosed)
	}
	s.ensureRuntimeLocked()
	s.mu.Lock()
	entry, err := s.enqueueDownloadLocked(req, ytdlpPath, false)
	s.mu.Unlock()
	if err != nil {
		return "", err
	}
	s.publishQueuedDownload(entry)
	return entry.taskID, nil
}

func (s *Service) enqueueDownloadLocked(req DownloadRequest, ytdlpPath string, incremental bool) (queuedDownload, error) {
	req = cloneDownloadRequest(req)
	if req.mediaOptions == nil {
		opts := resolveDownloadMediaOptions(s.GetSettings(), req)
		req.mediaOptions = &opts
	}
	taskID := uuid.New().String()
	task := &DownloadTask{
		ID: taskID, URL: downloadHistoryURL(req.URL), OutputDir: req.OutputDir,
		Quality: req.Quality, Status: "pending", CreatedAt: time.Now().Format(time.RFC3339),
		mediaOptions: req.mediaOptions,
	}
	if task.URL != req.URL {
		task.sourceURL = req.URL
	}
	if req.VideoInfo != nil {
		task.Title = req.VideoInfo.Title
		task.Thumbnail = downloadHistoryURL(req.VideoInfo.Thumbnail)
	}
	control := newDownloadControl(context.Background())
	job := downloadJob{taskID: taskID, request: req, ytdlpPath: ytdlpPath, control: control, ready: make(chan struct{}), incremental: incremental}
	select {
	case s.jobs <- job:
		s.downloads[taskID] = task
		s.activeDownloads[taskID] = control
		s.enqueueTaskSaveLocked(task)
		return queuedDownload{taskID: taskID, ready: job.ready}, nil
	default:
		control.cancel(nil)
		return queuedDownload{}, s.localizeError("download.queue_full", ErrDownloadQueueFull)
	}
}

func (s *Service) publishQueuedDownload(entry queuedDownload) {
	if task, err := s.GetDownload(entry.taskID); err == nil {
		s.emitDownloadUpdate(task)
	}
	close(entry.ready)
}

func (s *Service) executeDownload(job downloadJob) {
	var result downloadResult
	var err error
	if err = ensureYouTubeJSRuntime(s.i18n, job.request.URL, s.GetSettings()); err != nil {
		s.finishDownload(job.taskID, job.control, downloadFailed, downloadResult{}, err)
		return
	}
	switch {
	case isDouyinURL(job.request.URL):
		result, err = s.runDouyinDownload(job.taskID, job.request, job.control.ctx)
	case isWechatChannelsURL(job.request.URL):
		result, err = s.runWechatChannelsDownload(job.taskID, job.request, job.control.ctx)
	default:
		if job.ytdlpPath == "" {
			job.ytdlpPath = s.resolveYtDlp()
		}
		if job.ytdlpPath == "" {
			err = errors.New(s.i18n.T("playlist.ytdlpNotFound"))
			break
		}
		result, err = s.runYtDlpDownload(job)
	}
	if job.control.ctx.Err() != nil {
		s.finishDownload(job.taskID, job.control, downloadCancelled, downloadResult{}, context.Canceled)
		return
	}
	if err != nil {
		s.finishDownload(job.taskID, job.control, downloadFailed, downloadResult{}, err)
		return
	}
	if result.warning != "" {
		s.emitDownloadLog(job.taskID, result.warning)
	}
	s.finishDownload(job.taskID, job.control, downloadCompleted, result, nil)
}

func (s *Service) runYtDlpDownload(job downloadJob) (downloadResult, error) {
	release, err := s.lockDownloadTarget(job.control.ctx, job.request)
	if err != nil {
		return downloadResult{}, context.Canceled
	}
	defer release()

	options := job.request.mediaOptions
	if options == nil {
		resolved := resolveDownloadMediaOptions(s.GetSettings(), job.request)
		options = &resolved
	}
	result, plan, err := s.runYtDlpAttempt(job)
	if err != nil || !result.reused || s.isSameDownload(job.taskID, job.request, plan, result.outputPath) {
		return result, err
	}
	renamed := *options
	renamed.FilenameTemplate = s.nextFilenameTemplate(job.taskID, job.request, plan, options.FilenameTemplate, result.outputPath)
	job.request.mediaOptions = &renamed
	s.emitDownloadLog(job.taskID, fmt.Sprintf("[YT-GO] %s belongs to another download. Saving as: %s", result.outputPath, renamed.FilenameTemplate))
	result, _, err = s.runYtDlpAttempt(job)
	return result, err
}

func (s *Service) runYtDlpAttempt(job downloadJob) (downloadResult, downloadPlan, error) {
	taskID := job.taskID
	req := job.request
	ctx := job.control.ctx
	ytdlpPath := job.ytdlpPath
	processCtx, processCancel := context.WithCancel(context.Background())
	defer processCancel()

	s.emitDownloadLog(taskID, fmt.Sprintf("[YT-GO] Starting download: %s", req.URL))
	s.emitDownloadLog(taskID, fmt.Sprintf("[YT-GO] yt-dlp path: %s", ytdlpPath))
	s.emitDownloadLog(taskID, fmt.Sprintf("[YT-GO] Output dir: %s", req.OutputDir))

	// Use BuildCommand to get exec.Cmd, then manage execution ourselves
	// for proper cancel support. We use a lineWriter to parse progress
	// from stdout/stderr, just like the old implementation.
	execCmd, buildErr := s.buildDownloadCommand(processCtx, req, ytdlpPath)
	if buildErr != nil {
		return downloadResult{}, downloadPlan{}, buildErr
	}
	if ctx.Err() != nil {
		return downloadResult{}, downloadPlan{}, context.Canceled
	}

	var plan downloadPlan
	var progress downloadProgress
	plannedVideos := 0
	outputFiles := make(map[string]struct{})
	var lastOutputFile string
	var lastErrorLine string
	var youtubeFiles map[string]string
	writer := &lineWriter{handler: func(line string) {
		line = sanitizeYTLine(line)
		if line == "" {
			return
		}
		if progressUpdate, ok := parseStructuredProgressLine(line); ok {
			if isSidecarProgressFile(progressUpdate.Filename) {
				return
			}
			s.handleStructuredProgressLog(taskID, &progress, progressUpdate)
			return
		}
		if next, ok := parseDownloadPlan(line); ok {
			plan = next
			plannedVideos++
			progress.begin(plan)
			s.describeDownload(taskID, plan)
			return
		}
		if payload, ok := strings.CutPrefix(line, youtubeOutputPrefix); ok {
			var output struct {
				ID        string `json:"id"`
				Extractor string `json:"extractor_key"`
				Path      string `json:"filepath"`
			}
			if err := json.Unmarshal([]byte(payload), &output); err == nil && output.Path != "" {
				lastOutputFile = output.Path
				outputFiles[output.Path] = struct{}{}
				if strings.EqualFold(output.Extractor, "Youtube") && youtubeVideoIDPattern.MatchString(output.ID) {
					if youtubeFiles == nil {
						youtubeFiles = make(map[string]string)
					}
					youtubeFiles[output.ID] = output.Path
				}
			}
			return
		}
		if m := finalPathRe.FindStringSubmatch(line); m != nil {
			lastOutputFile = strings.TrimSpace(m[1])
			outputFiles[lastOutputFile] = struct{}{}
			return
		}
		s.emitDownloadLog(taskID, line)
		if strings.HasPrefix(line, "ERROR:") {
			lastErrorLine = line
		}
		m := progressRe.FindStringSubmatch(line)
		if m != nil {
			pct, _ := strconv.ParseFloat(m[1], 64)
			var updated *DownloadTask
			s.mu.Lock()
			if t, ok := s.downloads[taskID]; ok {
				t.Progress = pct
				t.Size = m[2]
				t.Speed = m[3]
				if len(m) > 4 {
					t.ETA = m[4]
				}
				copy := *t
				updated = &copy
			}
			s.mu.Unlock()
			if updated != nil {
				s.emitActiveDownloadUpdate(taskID, updated)
			}
		} else if m := progressDoneRe.FindStringSubmatch(line); m != nil {
			pct, _ := strconv.ParseFloat(m[1], 64)
			var updated *DownloadTask
			s.mu.Lock()
			if t, ok := s.downloads[taskID]; ok {
				t.Progress = pct
				t.Size = m[2]
				t.Speed = m[3]
				t.ETA = ""
				copy := *t
				updated = &copy
			}
			s.mu.Unlock()
			if updated != nil {
				s.emitActiveDownloadUpdate(taskID, updated)
			}
		} else if m := destRe1.FindStringSubmatch(line); m != nil {
			lastOutputFile = m[1]
		} else if m := destRe2.FindStringSubmatch(line); m != nil {
			lastOutputFile = strings.Trim(m[1], `"`)
		} else if m := destRe3.FindStringSubmatch(line); m != nil {
			lastOutputFile = m[1]
		}
	}}

	execCmd.Stdout = writer
	execCmd.Stderr = writer

	runErr := execCmd.Start()
	if runErr != nil {
		return downloadResult{}, downloadPlan{}, runErr
	}
	pid := execCmd.Process.Pid
	if err := job.control.attachProcess(pid, processCancel); err != nil {
		s.emitLog("failed to terminate cancelled process tree for task %s: %v", taskID, err)
	}

	// Wait for the process to finish.
	runErr = execCmd.Wait()
	job.control.detachProcess(pid)
	// Emit any remaining buffered bytes that lacked a trailing newline.
	writer.Flush()

	if ctx.Err() != nil {
		// Closing the app also stops downloads, but those can be resumed later.
		if context.Cause(ctx) != ErrServiceClosed {
			if err := progress.removePartialFiles(req.OutputDir); err != nil {
				s.emitLog("failed to remove partial files for task %s: %v", taskID, err)
			}
		}
		return downloadResult{}, plan, context.Canceled
	}
	result := downloadResult{}
	if runErr != nil {
		// If the output file was produced, treat as completed despite non-zero exit
		// (e.g. subtitle/danmaku postprocessing errors shouldn't fail the whole download).
		outputReady := false
		if lastOutputFile != "" {
			absPath := lastOutputFile
			if !filepath.IsAbs(absPath) {
				absPath = filepath.Join(req.OutputDir, absPath)
			}
			if _, statErr := os.Stat(absPath); statErr == nil {
				outputReady = true
			}
		}
		if outputReady {
			result.outputPath = lastOutputFile
			if !filepath.IsAbs(result.outputPath) {
				result.outputPath = filepath.Join(req.OutputDir, result.outputPath)
			}
			result.warning = fmt.Sprintf("[YT-GO] Download completed with warnings: %s", runErr.Error())
		} else if lastErrorLine != "" {
			// yt-dlp's own message says more than its exit status.
			return downloadResult{}, downloadPlan{}, errors.New(normalizeYtDlpError(s.i18n, lastErrorLine, s.GetSettings()))
		} else {
			return downloadResult{}, downloadPlan{}, runErr
		}
	} else if lastOutputFile != "" {
		if !filepath.IsAbs(lastOutputFile) {
			lastOutputFile = filepath.Join(req.OutputDir, lastOutputFile)
		}
		result.outputPath = lastOutputFile
	}
	expectedID := youtubeVideoID(req.URL)
	for videoID, outputFile := range youtubeFiles {
		if job.incremental && videoID != expectedID {
			continue
		}
		if !filepath.IsAbs(outputFile) {
			outputFile = filepath.Join(req.OutputDir, outputFile)
		}
		if info, statErr := os.Stat(outputFile); statErr == nil && info.Mode().IsRegular() {
			result.youtubeVideoIDs = append(result.youtubeVideoIDs, videoID)
			if job.incremental {
				result.outputPath = outputFile
			}
		}
	}
	if size := outputFilesSize(req.OutputDir, outputFiles); size > 0 {
		result.size = formatBytes(size)
	}
	result.reused = plannedVideos == 1 && len(outputFiles) == 1 && progress.foundExisting(result.outputPath)
	if job.incremental && len(result.youtubeVideoIDs) == 0 {
		return downloadResult{}, downloadPlan{}, errors.New(s.i18n.T("incremental.outputMissing"))
	}
	return result, plan, nil
}

// describeDownload fills in what the task list shows when a link was queued
// without looking up its video first.
func (s *Service) describeDownload(taskID string, plan downloadPlan) {
	title := plan.taskTitle()
	if title == "" {
		return
	}
	var updated *DownloadTask
	s.mu.Lock()
	if task, ok := s.downloads[taskID]; ok && (task.Title == "" || task.Title == task.URL) {
		task.Title = title
		if task.Thumbnail == "" {
			task.Thumbnail = downloadHistoryURL(plan.Thumbnail)
		}
		updated = cloneDownloadTask(task)
		s.enqueueTaskSaveLocked(updated)
	}
	s.mu.Unlock()
	if updated != nil {
		s.emitActiveDownloadUpdate(taskID, updated)
	}
}

func outputFilesSize(outputDir string, files map[string]struct{}) int64 {
	total := int64(0)
	for path := range files {
		if !filepath.IsAbs(path) {
			path = filepath.Join(outputDir, path)
		}
		if info, err := os.Stat(path); err == nil && info.Mode().IsRegular() {
			total += info.Size()
		}
	}
	return total
}

// lineWriter buffers bytes into complete lines and calls handler for each.
// Splits on both '\n' and '\r' so yt-dlp progress bars (which can use
// carriage-return overwrites when --newline isn't honored) still stream.
type lineWriter struct {
	mu      sync.Mutex
	buf     []byte
	handler func(string)
}

func (lw *lineWriter) Write(p []byte) (int, error) {
	lw.mu.Lock()
	defer lw.mu.Unlock()
	lw.buf = append(lw.buf, p...)
	for {
		idx := bytes.IndexAny(lw.buf, "\r\n")
		if idx < 0 {
			break
		}
		line := strings.TrimRight(toUTF8(lw.buf[:idx]), "\r\n")
		lw.buf = lw.buf[idx+1:]
		if line != "" {
			lw.handler(line)
		}
	}
	return len(p), nil
}

// Flush emits any bytes still in the buffer as a final line. Call after the
// process exits so the last update (which may lack a trailing newline) isn't lost.
func (lw *lineWriter) Flush() {
	lw.mu.Lock()
	defer lw.mu.Unlock()
	if len(lw.buf) == 0 {
		return
	}
	line := strings.TrimRight(toUTF8(lw.buf), "\r\n")
	lw.buf = nil
	if line != "" {
		lw.handler(line)
	}
}

// formatSpeed formats bytes per second as a human-readable string.
func formatSpeed(bytesPerSec float64) string {
	if bytesPerSec < 1024 {
		return fmt.Sprintf("%.0fB/s", bytesPerSec)
	}
	if bytesPerSec < 1024*1024 {
		return fmt.Sprintf("%.1fKB/s", bytesPerSec/1024)
	}
	return fmt.Sprintf("%.1fMB/s", bytesPerSec/1024/1024)
}

func formatBytes(bytes int64) string {
	if bytes < 1024 {
		return fmt.Sprintf("%dB", bytes)
	}
	if bytes < 1024*1024 {
		return fmt.Sprintf("%.1fKB", float64(bytes)/1024)
	}
	if bytes < 1024*1024*1024 {
		return fmt.Sprintf("%.1fMB", float64(bytes)/1024/1024)
	}
	return fmt.Sprintf("%.1fGB", float64(bytes)/1024/1024/1024)
}

func mergeSubtitleLangs(groups ...string) string {
	seen := make(map[string]struct{})
	merged := make([]string, 0)
	for _, group := range groups {
		for _, lang := range strings.Split(group, ",") {
			lang = strings.TrimSpace(lang)
			if lang == "" {
				continue
			}
			if _, ok := seen[lang]; ok {
				continue
			}
			seen[lang] = struct{}{}
			merged = append(merged, lang)
		}
	}
	return strings.Join(merged, ",")
}

type subtitleDownloadConfig struct {
	WriteSubtitles    bool
	WriteManualSubs   bool
	WriteAutoSubs     bool
	SubtitleLangs     string
	AutoSubtitleLangs string
	EmbedSubtitles    bool
	ExplicitMode      bool
}

func resolveSubtitleDownloadConfig(settings Settings, opts *DownloadOptions) subtitleDownloadConfig {
	cfg := subtitleDownloadConfig{
		WriteSubtitles:    settings.WriteSubtitles,
		WriteManualSubs:   settings.WriteSubtitles,
		WriteAutoSubs:     settings.WriteSubtitles,
		SubtitleLangs:     settings.SubtitleLangs,
		AutoSubtitleLangs: settings.SubtitleLangs,
		EmbedSubtitles:    settings.EmbedSubtitles,
	}
	if opts == nil {
		return cfg
	}
	if opts.WriteSubtitles != nil {
		cfg.WriteSubtitles = *opts.WriteSubtitles
		cfg.WriteManualSubs = cfg.WriteSubtitles
		cfg.WriteAutoSubs = cfg.WriteSubtitles
	}
	if opts.WriteManualSubs != nil {
		cfg.WriteManualSubs = *opts.WriteManualSubs
		cfg.ExplicitMode = true
	}
	if opts.WriteAutoSubs != nil {
		cfg.WriteAutoSubs = *opts.WriteAutoSubs
		cfg.ExplicitMode = true
	}
	if opts.SubtitleLangs != "" {
		cfg.SubtitleLangs = opts.SubtitleLangs
		cfg.ExplicitMode = true
	}
	if opts.AutoSubtitleLangs != "" {
		cfg.AutoSubtitleLangs = opts.AutoSubtitleLangs
		cfg.ExplicitMode = true
	}
	if opts.EmbedSubtitles != nil {
		cfg.EmbedSubtitles = *opts.EmbedSubtitles
	}
	if !cfg.WriteSubtitles {
		cfg.WriteManualSubs = false
		cfg.WriteAutoSubs = false
		cfg.SubtitleLangs = ""
		cfg.AutoSubtitleLangs = ""
		cfg.EmbedSubtitles = false
		return cfg
	}
	if cfg.ExplicitMode {
		if !cfg.WriteManualSubs {
			cfg.SubtitleLangs = ""
		}
		if !cfg.WriteAutoSubs {
			cfg.AutoSubtitleLangs = ""
		}
	}
	return cfg
}

func applySubtitleDownloadConfig(builder interface {
	WriteSubs() *ytdlp.Command
	WriteAutoSubs() *ytdlp.Command
	SubLangs(string) *ytdlp.Command
	EmbedSubs() *ytdlp.Command
	Retries(string) *ytdlp.Command
	ExtractorRetries(string) *ytdlp.Command
	FragmentRetries(string) *ytdlp.Command
	RetrySleep(string) *ytdlp.Command
	SleepRequests(float64) *ytdlp.Command
	SleepSubtitles(float64) *ytdlp.Command
}, cfg subtitleDownloadConfig, rawURL string) {
	if !cfg.WriteSubtitles {
		return
	}
	if cfg.WriteManualSubs {
		builder.WriteSubs()
	}
	if cfg.WriteAutoSubs {
		builder.WriteAutoSubs()
		applyYouTubeAutoSubtitleWorkarounds(builder, rawURL)
	}
	langs := cfg.SubtitleLangs
	if cfg.ExplicitMode {
		langs = mergeSubtitleLangs(cfg.SubtitleLangs, cfg.AutoSubtitleLangs)
	}
	if langs != "" {
		builder.SubLangs(langs)
	}
	if cfg.EmbedSubtitles {
		builder.EmbedSubs()
	}
}

func applyYouTubeAutoSubtitleWorkarounds(builder interface {
	Retries(string) *ytdlp.Command
	ExtractorRetries(string) *ytdlp.Command
	FragmentRetries(string) *ytdlp.Command
	RetrySleep(string) *ytdlp.Command
	SleepRequests(float64) *ytdlp.Command
	SleepSubtitles(float64) *ytdlp.Command
}, rawURL string) {
	if !isYouTubeURL(rawURL) {
		return
	}
	builder.Retries("5")
	builder.ExtractorRetries("5")
	builder.FragmentRetries("5")
	builder.RetrySleep("http:linear=1::2")
	builder.RetrySleep("fragment:linear=1::2")
	builder.SleepRequests(0.75)
	builder.SleepSubtitles(1.5)
}

func (s *Service) handleStructuredProgressLog(taskID string, tracker *downloadProgress, progress structuredProgressUpdate) {
	totals := tracker.update(progress, time.Now())
	eta := ""
	if totals.eta > 0 {
		eta = formatDuration(totals.eta)
	}
	var updated *DownloadTask
	var logLine string

	s.mu.Lock()
	if task, ok := s.downloads[taskID]; ok {
		task.Progress = totals.percent
		if totals.total > 0 {
			task.Size = formatBytes(totals.total)
		} else if totals.downloaded > 0 {
			task.Size = formatBytes(totals.downloaded)
		}
		if totals.speed > 0 {
			task.Speed = formatSpeed(totals.speed)
		}
		task.ETA = eta

		copy := *task
		updated = &copy

		if totals.total > 0 {
			logLine = fmt.Sprintf("[download] %.1f%% of %s", totals.percent, formatBytes(totals.total))
		} else {
			logLine = fmt.Sprintf("[download] %s downloaded", formatBytes(totals.downloaded))
		}
		if task.Speed != "" {
			logLine += " at " + task.Speed
		}
		if eta != "" {
			logLine += fmt.Sprintf(" ETA %s", eta)
		}
		if progress.FragmentCount > 0 {
			logLine += fmt.Sprintf(" (frag %d/%d)", progress.FragmentIndex, progress.FragmentCount)
		}
	}
	s.mu.Unlock()

	if updated != nil {
		s.emitActiveDownloadUpdate(taskID, updated)
		if logLine != "" {
			s.emitDownloadLog(taskID, logLine)
		}
	}
}

// formatDuration formats a duration for display (e.g. "1:23:45").
func formatDuration(d time.Duration) string {
	d = d.Round(time.Second)
	h := d / time.Hour
	d -= h * time.Hour
	m := d / time.Minute
	d -= m * time.Minute
	s := d / time.Second
	if h > 0 {
		return fmt.Sprintf("%d:%02d:%02d", h, m, s)
	}
	return fmt.Sprintf("%d:%02d", m, s)
}

func (s *Service) RemoveDownload(taskID string) error {
	if err := s.ensureRuntime(); err != nil {
		return err
	}
	s.mu.Lock()
	task, ok := s.downloads[taskID]
	if !ok {
		s.mu.Unlock()
		return errors.New(s.i18n.T("download.not_found"))
	}
	if task.Status == "pending" || task.Status == "downloading" {
		s.mu.Unlock()
		return errors.New(s.i18n.T("download.remove_active"))
	}
	delete(s.downloads, taskID)
	s.enqueueTaskDeleteLocked([]string{taskID})
	s.mu.Unlock()

	s.emitDownloadRemove(taskID)
	return nil
}

func (s *Service) GetDownloads() []*DownloadTask {
	s.mu.RLock()
	defer s.mu.RUnlock()
	result := make([]*DownloadTask, 0, len(s.downloads))
	for _, task := range s.downloads {
		copy := *task
		result = append(result, &copy)
	}
	return result
}

func (s *Service) ClearCompleted() {
	if err := s.ensureRuntime(); err != nil {
		s.emitLog("failed to clear completed downloads: %v", err)
		return
	}
	s.mu.Lock()
	var ids []string
	for id, task := range s.downloads {
		if task.Status == "completed" || task.Status == "error" || task.Status == "cancelled" {
			ids = append(ids, id)
			delete(s.downloads, id)
		}
	}
	s.enqueueTaskDeleteLocked(ids)
	s.mu.Unlock()
	for _, id := range ids {
		s.emitDownloadRemove(id)
	}
}
