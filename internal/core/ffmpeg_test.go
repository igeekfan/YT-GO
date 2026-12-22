package core

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/lrstanley/go-ytdlp"
)

func fakeFFmpegZip(t *testing.T, version string, names ...string) []byte {
	t.Helper()
	var buffer bytes.Buffer
	archive := zip.NewWriter(&buffer)
	for _, name := range names {
		entry, err := archive.Create("ffmpeg-build/bin/" + name)
		if err != nil {
			t.Fatal(err)
		}
		fmt.Fprintf(entry, "#!/bin/sh\necho \"%s version %s Copyright\"\n", name, version)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}

func checksum(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// newFFmpegTestService isolates the data directory, the go-ytdlp cache and PATH.
func newFFmpegTestService(t *testing.T) (*Service, string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the fake FFmpeg programs are shell scripts")
	}
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(home, "config"))
	t.Setenv("XDG_CACHE_HOME", filepath.Join(home, "cache"))
	t.Setenv("PATH", filepath.Join(home, "bin"))
	// go-ytdlp remembers the FFmpeg that earlier tests found. The cache directory
	// it deletes here is the temporary one set above.
	if err := ytdlp.RemoveInstallCache(); err != nil {
		t.Fatal(err)
	}
	service := NewService("test")
	return service, filepath.Join(service.GetDataDir(), "ffmpeg")
}

func staticFFmpegSource(name string, release ffmpegRelease) ffmpegSource {
	return ffmpegSource{name: name, resolve: func(context.Context, *http.Client) (ffmpegRelease, error) { return release, nil }}
}

func TestInstallFFmpegFallsBackAndUpgrades(t *testing.T) {
	service, root := newFFmpegTestService(t)
	files := map[string][]byte{
		"/9.1.zip":     fakeFFmpegZip(t, "9.1-essentials", "ffmpeg", "ffprobe"),
		"/9.2.zip":     fakeFFmpegZip(t, "9.2-essentials", "ffmpeg", "ffprobe"),
		"/partial.zip": fakeFFmpegZip(t, "9.3", "ffmpeg"),
	}
	requests := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if name, ok := strings.CutSuffix(r.URL.Path, ".sha256"); ok {
			fmt.Fprintf(w, "%s  file.zip\n", checksum(files[name]))
			return
		}
		requests++
		_, _ = w.Write(files[r.URL.Path])
	}))
	defer server.Close()
	release := func(version, file, digest string) ffmpegRelease {
		archive := ffmpegArchive{URL: server.URL + file, SHA256: digest}
		if digest == "" {
			archive.SHA256URL = archive.URL + ".sha256"
		}
		return ffmpegRelease{Version: version, Archives: []ffmpegArchive{archive}}
	}
	install := func(sources ...ffmpegSource) error {
		return service.installFFmpeg(context.Background(), server.Client(), sources, root)
	}
	assertInUse := func(version string) string {
		t.Helper()
		path, got, found := service.detectFFmpeg()
		if !found || got != version {
			t.Fatalf("expected FFmpeg %s in use, got %q (found=%v)", version, got, found)
		}
		if _, err := os.Stat(filepath.Join(filepath.Dir(path), "ffprobe")); err != nil {
			t.Fatalf("ffprobe is not beside ffmpeg: %v", err)
		}
		return path
	}

	// The first source serves a file that does not match its checksum.
	bad := staticFFmpegSource("bad", release("9.1", "/9.1.zip", strings.Repeat("0", 64)))
	if err := install(bad); err == nil || !strings.Contains(err.Error(), "checksum") {
		t.Fatalf("expected a checksum error, got %v", err)
	}
	if _, _, found := service.detectFFmpeg(); found {
		t.Fatal("a failed installation must not be used")
	}
	if err := install(bad, staticFFmpegSource("good", release("9.1", "/9.1.zip", ""))); err != nil {
		t.Fatal(err)
	}
	first := assertInUse("9.1-essentials")

	requests = 0
	if err := install(staticFFmpegSource("good", release("9.1", "/9.1.zip", ""))); err != nil {
		t.Fatal(err)
	}
	if requests != 0 || !service.GetFFmpegInstallState().UpToDate {
		t.Fatal("the latest version must not be downloaded again")
	}

	// A broken upgrade keeps the working version.
	if err := install(staticFFmpegSource("partial", release("9.3", "/partial.zip", ""))); err == nil {
		t.Fatal("expected an archive without ffprobe to fail")
	}
	assertInUse("9.1-essentials")

	if err := install(staticFFmpegSource("good", release("9.2", "/9.2.zip", checksum(files["/9.2.zip"])))); err != nil {
		t.Fatal(err)
	}
	second := assertInUse("9.2-essentials")
	if _, err := os.Stat(first); err != nil {
		t.Fatalf("the replaced build must stay until the next start: %v", err)
	}

	removeUnusedFFmpegBuilds(root)
	if _, err := os.Stat(filepath.Dir(first)); !os.IsNotExist(err) {
		t.Fatalf("expected the replaced build to be removed, got %v", err)
	}
	if assertInUse("9.2-essentials") != second {
		t.Fatal("cleanup changed the FFmpeg in use")
	}
}

func TestInstallFFmpegRunsInBackground(t *testing.T) {
	service, _ := newFFmpegTestService(t)
	if len(ffmpegSources(runtime.GOOS, runtime.GOARCH)) == 0 {
		t.Skip("no FFmpeg download for this platform")
	}
	mux := http.NewServeMux()
	server := httptest.NewServer(mux)
	defer server.Close()
	previous := ffmpegRiedlURL
	ffmpegRiedlURL = server.URL + "/latest"
	defer func() { ffmpegRiedlURL = previous }()
	mux.HandleFunc("/latest/", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/download/1795207104_9.1/"+filepath.Base(r.URL.Path), http.StatusFound)
	})
	for _, name := range []string{"ffmpeg", "ffprobe"} {
		data := fakeFFmpegZip(t, "9.1", name)
		mux.HandleFunc("/download/1795207104_9.1/"+name+".zip", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write(data) })
		mux.HandleFunc("/download/1795207104_9.1/"+name+".zip.sha256", func(w http.ResponseWriter, _ *http.Request) {
			fmt.Fprint(w, checksum(data))
		})
	}

	if state := service.GetFFmpegInstallState(); state.Status != FFmpegInstallIdle {
		t.Fatalf("unexpected initial state: %+v", state)
	}
	if err := service.InstallFFmpeg(); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(20 * time.Second)
	for service.GetFFmpegInstallState().Status == FFmpegInstallRunning && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if state := service.GetFFmpegInstallState(); state.Status != FFmpegInstallSucceeded || state.Version != "9.1" || state.Percent != 100 {
		t.Fatalf("unexpected final state: %+v", state)
	}
	check, err := service.CheckFFmpegVersion()
	if err != nil || !check.IsLatest || check.LatestVersion != "9.1" {
		t.Fatalf("unexpected version check: %+v, %v", check, err)
	}
}

func TestResolveGyanReleases(t *testing.T) {
	digest := strings.Repeat("ab", 32)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/mirror/release-version" {
			fmt.Fprint(w, "9.1\n")
			return
		}
		fmt.Fprintf(w, `{"tag_name":"9.1","assets":[
			{"name":"ffmpeg-9.1-essentials_build.7z","browser_download_url":"https://example.com/a.7z","digest":"sha256:%[1]s"},
			{"name":"ffmpeg-9.1-essentials_build.zip","browser_download_url":"https://example.com/a.zip","digest":"sha256:%[1]s"}]}`, digest)
	}))
	defer server.Close()
	previousRelease, previousMirror := ffmpegGyanReleaseURL, ffmpegGyanMirrorURL
	ffmpegGyanReleaseURL, ffmpegGyanMirrorURL = server.URL+"/release", server.URL+"/mirror"
	defer func() { ffmpegGyanReleaseURL, ffmpegGyanMirrorURL = previousRelease, previousMirror }()

	for _, source := range ffmpegSources("windows", "amd64") {
		release, err := source.resolve(context.Background(), server.Client())
		if err != nil {
			t.Fatalf("%s: %v", source.name, err)
		}
		if release.Version != "9.1" || len(release.Archives) != 1 || !strings.HasSuffix(release.Archives[0].URL, ".zip") {
			t.Fatalf("%s: unexpected release %+v", source.name, release)
		}
		if release.Archives[0].SHA256 != digest && release.Archives[0].SHA256URL == "" {
			t.Fatalf("%s: release has no checksum: %+v", source.name, release)
		}
	}
}

func TestFFmpegReleaseVersion(t *testing.T) {
	for version, want := range map[string]string{
		"9.1-essentials_build-www.gyan.dev": "9.1",
		"n8.0.1-12-gabcdef-20261101":        "8.0.1",
		"5.1.6-0+deb12u1":                   "5.1.6",
		"9.1":                               "9.1",
		"N-129895-g2e35c08f41":              "",
		"2026-11-26-git-17de9f8597":         "",
		"":                                  "",
	} {
		if got := ffmpegReleaseVersion(version); got != want {
			t.Errorf("ffmpegReleaseVersion(%q) = %q, want %q", version, got, want)
		}
	}
}

func TestManagedFFmpegRejectsPathsOutsideRoot(t *testing.T) {
	root := t.TempDir()
	if err := writeFFmpegManifest(root, ffmpegManifest{Build: "build-1/../../elsewhere", Version: "9.1"}); err != nil {
		t.Fatal(err)
	}
	if _, _, found := managedFFmpeg(root); found {
		t.Fatal("expected a build outside the FFmpeg directory to be ignored")
	}
}
