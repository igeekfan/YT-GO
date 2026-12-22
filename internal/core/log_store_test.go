package core

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

func reopenLogs(t *testing.T, service *Service) *Service {
	t.Helper()
	if err := service.Close(); err != nil {
		t.Fatal(err)
	}
	return openDownloadTestService(t)
}

func addLogTask(t *testing.T, service *Service, id string) {
	t.Helper()
	service.mu.Lock()
	defer service.mu.Unlock()
	task := &DownloadTask{ID: id, URL: "https://video.example/" + id, Status: "error", OutputDir: t.TempDir(), CreatedAt: time.Now().Format(time.RFC3339)}
	service.downloads[id] = task
	service.enqueueTaskSaveLocked(task)
}

func TestLogsSurviveRestart(t *testing.T) {
	useLocalDownloadFixture(t)
	service := openDownloadTestService(t)
	if err := service.ensureRuntime(); err != nil {
		t.Fatal(err)
	}
	addLogTask(t, service, "task")
	service.emitLog("general line")
	service.emitDownloadLog("task", "[download] 10.0% of 5MB")
	service.emitDownloadLog("task", "[download] 100.0% of 5MB")

	service = reopenLogs(t, service)
	logs := service.GetLogs()
	if len(logs.Console) != 2 || logs.Console[0].Line != "general line" || logs.Console[1].TaskID != "task" {
		t.Fatalf("console = %+v", logs.Console)
	}
	if lines := logs.Tasks["task"]; len(lines) != 1 || !strings.Contains(lines[0].Line, "100.0%") || lines[0].Time.IsZero() {
		t.Fatalf("task lines = %+v", lines)
	}

	if err := service.ClearLogs(); err != nil {
		t.Fatal(err)
	}
	service.emitLog("after clear")
	service = reopenLogs(t, service)
	logs = service.GetLogs()
	if len(logs.Console) != 1 || logs.Console[0].Line != "after clear" || len(logs.Tasks["task"]) != 1 {
		t.Fatalf("after clear = %+v", logs)
	}

	if err := service.RemoveDownload("task"); err != nil {
		t.Fatal(err)
	}
	service = reopenLogs(t, service)
	if logs = service.GetLogs(); len(logs.Tasks) != 0 {
		t.Fatalf("removed task still has lines: %+v", logs.Tasks)
	}
	var saved int64
	if err := service.database().Model(&LogRecord{}).Count(&saved).Error; err != nil || saved != 1 {
		t.Fatalf("saved %d lines, %v", saved, err)
	}
}

func TestLogsWithoutRuntimeAreSaved(t *testing.T) {
	useLocalDownloadFixture(t)
	service := openDownloadTestService(t)
	service.emitLog("only a lookup")
	service = reopenLogs(t, service)
	if console := service.GetLogs().Console; len(console) != 1 {
		t.Fatalf("console = %+v", console)
	}
}

func TestLogsAreLimited(t *testing.T) {
	useLocalDownloadFixture(t)
	service := openDownloadTestService(t)
	if err := service.ensureRuntime(); err != nil {
		t.Fatal(err)
	}
	addLogTask(t, service, "task")
	for i := range maxConsoleLogLines + 300 {
		service.emitDownloadLog("task", fmt.Sprintf("line %d", i))
		if i == 400 {
			service.flushLogs()
		}
	}
	for i := range maxTasksWithLogs + 5 {
		id := fmt.Sprintf("task-%d", i)
		addLogTask(t, service, id)
		service.emitDownloadLog(id, "line")
	}
	service = reopenLogs(t, service)
	logs := service.GetLogs()
	if len(logs.Console) != maxConsoleLogLines || len(logs.Tasks) != maxTasksWithLogs || logs.Tasks["task"] != nil {
		t.Fatalf("console %d, tasks %d", len(logs.Console), len(logs.Tasks))
	}
	var saved int64
	if err := service.database().Model(&LogRecord{}).Count(&saved).Error; err != nil || saved != maxConsoleLogLines {
		t.Fatalf("saved %d lines, %v", saved, err)
	}
}

func TestRedactLogLine(t *testing.T) {
	for line, want := range map[string]string{
		"exec: yt-dlp --proxy http://user:p@ss@proxy.example:80 https://a.example/v": "exec: yt-dlp --proxy http://proxy.example:80 https://a.example/v",
		"exec: yt-dlp --proxy socks5://user:secret@127.0.0.1:1080 x":                 "exec: yt-dlp --proxy socks5://***@127.0.0.1:1080 x",
		"fetching https://a.example/v?id=1&token=secret":                             "fetching https://a.example/v?id=1",
		"exec: yt-dlp --username me --password secret x":                             "exec: yt-dlp --username *** --password *** x",
		"Cookie: SID=secret; HSID=secret":                                            "Cookie: ***",
		"yt-dlp --cookies-from-browser edge":                                         "yt-dlp --cookies-from-browser edge",
	} {
		if got := redactLogLine(line); got != want {
			t.Errorf("redactLogLine(%q) = %q, want %q", line, got, want)
		}
	}
	if got := redactLogLine(strings.Repeat("字", maxLogLineLength)); len(got) > maxLogLineLength+3 {
		t.Errorf("long line kept %d bytes", len(got))
	}
}
