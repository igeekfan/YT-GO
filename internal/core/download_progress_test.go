package core

import (
	"context"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestDownloadProgressAddsUpStreams(t *testing.T) {
	plan, ok := parseDownloadPlan(downloadPlanPrefix + `{"title": "a|[b", "filesize": null}|[{"filesize": 9000, "filesize_approx": null}, {"filesize": 1000}]`)
	if !ok || plan.Title != "a|[b" || plan.exactSize() != 10000 {
		t.Fatalf("plan = %+v, ok = %v", plan, ok)
	}
	var progress downloadProgress
	progress.begin(plan)
	now := time.Now()
	steps := []struct {
		update  structuredProgressUpdate
		percent float64
	}{
		{structuredProgressUpdate{Status: "downloading", Filename: "v", DownloadedBytes: 4500, TotalBytes: 9000, Speed: 500}, 45},
		{structuredProgressUpdate{Status: "finished", Filename: "v", DownloadedBytes: 9000, TotalBytes: 9000}, 90},
		{structuredProgressUpdate{Status: "downloading", Filename: "a", DownloadedBytes: 500, TotalBytes: 1000, Speed: 250}, 95},
		{structuredProgressUpdate{Status: "finished", Filename: "a", DownloadedBytes: 1000, TotalBytes: 1000}, 100},
	}
	for index, step := range steps {
		totals := progress.update(step.update, now)
		if totals.percent != step.percent || totals.total != 10000 {
			t.Errorf("step %d: percent = %v, total = %d", index, totals.percent, totals.total)
		}
		if index == 0 && (totals.speed != 500 || totals.eta != 11*time.Second) {
			t.Errorf("speed = %v, eta = %v", totals.speed, totals.eta)
		}
	}
}

func TestDownloadProgressWithUnknownSizes(t *testing.T) {
	var progress downloadProgress
	progress.begin(downloadPlan{Formats: make([]plannedFormat, 2)})
	totals := progress.update(structuredProgressUpdate{Status: "finished", Filename: "v", DownloadedBytes: 10}, time.Now())
	if totals.percent != 50 || totals.total != 0 {
		t.Fatalf("percent = %v, total = %d", totals.percent, totals.total)
	}
}

func TestRemovePartialFilesKeepsOtherFiles(t *testing.T) {
	dir := t.TempDir()
	leftovers := []string{"a [x].f137.mp4", "a [x].f140.m4a.part", "a [x].f140.m4a.ytdl", "a [x].f140.m4a.part-Frag3", "a [x].temp.mp4"}
	others := []string{"a [x].mp4", "a [x] 2.f137.mp4", "a [x].f999.mp4", "notes.part"}
	for _, name := range append(append([]string{}, leftovers...), others...) {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("x"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	var progress downloadProgress
	progress.begin(downloadPlan{Formats: make([]plannedFormat, 2)})
	progress.update(structuredProgressUpdate{Status: "finished", Filename: filepath.Join(dir, "a [x].f137.mp4")}, time.Now())
	progress.update(structuredProgressUpdate{Status: "downloading", Filename: "a [x].f140.m4a"}, time.Now())
	if err := progress.removePartialFiles(dir); err != nil {
		t.Fatal(err)
	}
	for _, name := range leftovers {
		if _, err := os.Stat(filepath.Join(dir, name)); !os.IsNotExist(err) {
			t.Errorf("%s was left behind", name)
		}
	}
	for _, name := range others {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Errorf("%s was removed", name)
		}
	}
}

func TestExistingFileOfAnotherDownloadGetsANewName(t *testing.T) {
	useLocalDownloadFixture(t)
	service := openDownloadTestService(t)
	dir := t.TempDir()
	path := filepath.Join(dir, "clip.mp4")
	if err := os.WriteFile(path, make([]byte, 1<<20), 0600); err != nil {
		t.Fatal(err)
	}
	req := DownloadRequest{URL: "https://video.example/a", OutputDir: dir, Quality: "720p"}
	service.downloads["old"] = &DownloadTask{ID: "old", URL: req.URL, Quality: "360p", Status: "completed", OutputPath: path}

	if service.isSameDownload("new", req, downloadPlan{}, path) {
		t.Error("another quality of the video counts as the same download")
	}
	if !service.isSameDownload("new", req, downloadPlan{Filesize: 1 << 20}, path) {
		t.Error("a file of the expected size does not count as the same download")
	}
	if service.isSameDownload("new", req, downloadPlan{Filesize: 9 << 20}, path) {
		t.Error("a file of another size counts as the same download")
	}
	if got := service.nextFilenameTemplate("new", req, downloadPlan{}, "%(title)s.%(ext)s", path); got != "%(title)s (2).%(ext)s" {
		t.Errorf("template = %q", got)
	}
	if err := os.WriteFile(filepath.Join(dir, "clip (2).mp4"), make([]byte, 1<<20), 0600); err != nil {
		t.Fatal(err)
	}
	if got := service.nextFilenameTemplate("new", req, downloadPlan{Filesize: 9 << 20}, "%(title)s.%(ext)s", path); got != "%(title)s (3).%(ext)s" {
		t.Errorf("template = %q", got)
	}
	delete(service.downloads, "old")
	if !service.isSameDownload("new", req, downloadPlan{}, path) {
		t.Error("a file nobody knows is downloaded again")
	}
}

func TestDownloadTargetLockHonoursCancel(t *testing.T) {
	service := NewService("test")
	req := DownloadRequest{URL: "https://video.example/a", OutputDir: "x"}
	release, err := service.lockDownloadTarget(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := service.lockDownloadTarget(cancelled, req); err == nil {
		t.Fatal("a second download got the same target")
	}
	release()
	release, err = service.lockDownloadTarget(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	release()
}

func TestDefaultTransportUsesProxyFromContext(t *testing.T) {
	want, _ := url.Parse("http://proxy.example:8080")
	ctx := withDefaultTransportProxy(context.Background(), http.ProxyURL(want))
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://github.com/", nil)
	proxy := http.DefaultTransport.(*http.Transport).Proxy
	if got, err := proxy(req); err != nil || got == nil || got.String() != want.String() {
		t.Fatalf("proxy = %v, err = %v", got, err)
	}
	direct, _ := http.NewRequestWithContext(withDefaultTransportProxy(context.Background(), nil), http.MethodGet, "https://github.com/", nil)
	if got, err := proxy(direct); err != nil || got != nil {
		t.Fatalf("direct proxy = %v, err = %v", got, err)
	}
}

func TestResetSettingsIsNotAFirstRun(t *testing.T) {
	useLocalDownloadFixture(t)
	service := openDownloadTestService(t)
	if !service.IsFirstRun() {
		t.Fatal("a new profile is not a first run")
	}
	if err := service.ResetSettings(); err != nil {
		t.Fatal(err)
	}
	if service.IsFirstRun() {
		t.Fatal("resetting the settings counts as a first run")
	}
}

func TestChangedSettingsMustBeKnownValues(t *testing.T) {
	current := Settings{Quality: "old-value", Language: "zh-CN", Theme: "dark", MaxConcurrent: 3}
	for key, value := range map[string]string{"quality": `"8k"`, "language": `"xx"`, "theme": `"pink"`, "rateLimit": `"fast"`} {
		if _, err := MergeSettingsPatch(current, SettingsPatch{key: []byte(value)}); err == nil {
			t.Errorf("%s accepts %s", key, value)
		}
	}
	for _, rate := range []string{`"1.5M"`, `"500K"`, `".5m"`, `"1."`, `""`} {
		if _, err := MergeSettingsPatch(current, SettingsPatch{"rateLimit": []byte(rate)}); err != nil {
			t.Errorf("rateLimit rejects %s: %v", rate, err)
		}
	}
}
