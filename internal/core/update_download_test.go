package core

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"crypto/tls"
	"encoding/hex"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
)

type fakeGitHub struct {
	version  string
	releases []githubRelease
	payload  []byte
	digest   string
	block    chan struct{} // when set, the download stops halfway until it is closed
}

// serveGitHub answers every HTTPS request of the update client locally.
func serveGitHub(t *testing.T, fake *fakeGitHub) *Service {
	t.Helper()
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/releases") {
			page, _ := strconv.Atoi(r.URL.Query().Get("page"))
			size, _ := strconv.Atoi(r.URL.Query().Get("per_page"))
			end := min(page*size, len(fake.releases))
			_ = json.NewEncoder(w).Encode(fake.releases[min((page-1)*size, end):end])
			return
		}
		if r.Host == "api.github.com" {
			suffix := map[string]string{"windows": "_windows_x64.exe", "darwin": "_mac_arm64.dmg", "linux": "_x86_64.AppImage"}[runtime.GOOS]
			_ = json.NewEncoder(w).Encode(githubRelease{TagName: "v" + fake.version, Assets: []githubReleaseAsset{{
				Name: "YT-GO_" + fake.version + suffix, BrowserDownloadURL: "https://github.com/download",
				Size: int64(len(fake.payload)), Digest: fake.digest,
			}}})
			return
		}
		if fake.block == nil {
			_, _ = w.Write(fake.payload)
			return
		}
		_, _ = w.Write(fake.payload[:len(fake.payload)/2])
		w.(http.Flusher).Flush()
		select {
		case <-fake.block:
		case <-r.Context().Done():
		}
	}))
	previous := http.DefaultTransport
	http.DefaultTransport = &http.Transport{
		TLSClientConfig: &tls.Config{InsecureSkipVerify: true},
		DialContext: func(ctx context.Context, network, _ string) (net.Conn, error) {
			return (&net.Dialer{}).DialContext(ctx, network, server.Listener.Addr().String())
		},
	}
	t.Cleanup(func() {
		http.DefaultTransport = previous
		server.Close()
	})
	dir := t.TempDir()
	t.Setenv("XDG_CONFIG_HOME", dir)
	t.Setenv("AppData", dir)
	t.Setenv("HOME", dir)
	return NewService("1.0.0")
}

func sha256Digest(data []byte) string {
	sum := sha256.Sum256(data)
	return "sha256:" + hex.EncodeToString(sum[:])
}

func waitForUpdate(t *testing.T, s *Service, status string) UpdateState {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if state := s.GetUpdateState(); state.Status == status {
			return state
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("update state = %+v, want status %q", s.GetUpdateState(), status)
	return UpdateState{}
}

func requireNoDownloads(t *testing.T, s *Service) {
	t.Helper()
	if left, _ := filepath.Glob(filepath.Join(s.updatesDir(), updateDownloadPrefix+"*")); len(left) != 0 {
		t.Fatalf("downloads left behind: %v", left)
	}
}

func requireAMD64(t *testing.T) {
	if runtime.GOARCH != "amd64" || runtime.GOOS == "darwin" {
		t.Skip("the fake release has packages for amd64 only")
	}
}

func TestUpdateDownload(t *testing.T) {
	requireAMD64(t)
	payload := []byte(strings.Repeat("new version", 1000))
	s := serveGitHub(t, &fakeGitHub{version: "1.1.0", payload: payload, digest: sha256Digest(payload)})
	if err := s.StartUpdateDownload(); err != nil {
		t.Fatal(err)
	}
	if state := waitForUpdate(t, s, UpdateReady); state.Version != "1.1.0" {
		t.Fatalf("state = %+v", state)
	}
	update, err := s.DownloadedUpdate()
	if err != nil || update.Version != "1.1.0" {
		t.Fatalf("DownloadedUpdate() = %+v, %v", update, err)
	}

	// A package changed on disk is never handed to the installer.
	if err := os.WriteFile(update.Path, []byte("changed"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DownloadedUpdate(); err == nil {
		t.Fatal("accepted a changed package")
	}
	waitForUpdate(t, s, UpdateFailed)
}

func TestUpdateDownloadRejectsWrongChecksum(t *testing.T) {
	requireAMD64(t)
	s := serveGitHub(t, &fakeGitHub{version: "1.1.0", payload: []byte("tampered"), digest: sha256Digest([]byte("original"))})
	if err := s.StartUpdateDownload(); err != nil {
		t.Fatal(err)
	}
	if state := waitForUpdate(t, s, UpdateFailed); !strings.Contains(state.Error, "checksum") {
		t.Fatalf("state = %+v", state)
	}
	requireNoDownloads(t, s)
}

func TestUpdateRequiresChecksum(t *testing.T) {
	requireAMD64(t)
	s := serveGitHub(t, &fakeGitHub{version: "1.1.0", payload: []byte("package")})
	info, err := s.CheckForUpdate()
	if err != nil || !info.HasUpdate || info.CanInstall {
		t.Fatalf("CheckForUpdate() = %+v, %v, want an update that cannot be installed", info, err)
	}
}

func TestCancelUpdateDownload(t *testing.T) {
	requireAMD64(t)
	payload := []byte(strings.Repeat("x", 1<<20))
	block := make(chan struct{})
	defer close(block)
	s := serveGitHub(t, &fakeGitHub{version: "1.1.0", payload: payload, digest: sha256Digest(payload), block: block})
	if err := s.StartUpdateDownload(); err != nil {
		t.Fatal(err)
	}
	for s.GetUpdateState().Version == "" {
		time.Sleep(5 * time.Millisecond)
	}
	s.CancelUpdateDownload()
	waitForUpdate(t, s, UpdateIdle)
	requireNoDownloads(t, s)
}

func TestFinishPreviousUpdate(t *testing.T) {
	for _, test := range []struct{ version, want string }{{"1.0.0", UpdateSucceeded}, {"1.1.0", UpdateFailed}} {
		s := serveGitHub(t, &fakeGitHub{})
		old := filepath.Join(s.updatesDir(), updateDownloadPrefix+"old")
		recent := filepath.Join(s.updatesDir(), updateDownloadPrefix+"recent")
		for _, dir := range []string{old, recent} {
			if err := os.MkdirAll(dir, 0o700); err != nil {
				t.Fatal(err)
			}
		}
		past := time.Now().Add(-2 * updateKeepDownloads)
		if err := os.Chtimes(old, past, past); err != nil {
			t.Fatal(err)
		}
		if err := WritePendingUpdate(s.PendingUpdatePath(), PendingUpdate{Version: test.version, From: "0.9.0", ExitCode: 4}); err != nil {
			t.Fatal(err)
		}
		s.finishPreviousUpdate()
		if state := s.GetUpdateState(); state.Status != test.want || (test.want == UpdateFailed) != strings.Contains(state.Error, "(4)") {
			t.Fatalf("updating to %s gave %+v, want %s", test.version, state, test.want)
		}
		if state := s.GetUpdateState(); test.want == UpdateSucceeded && state.PreviousVersion != "0.9.0" {
			t.Fatalf("the replaced version is missing: %+v", state)
		}
		if _, err := os.Stat(s.PendingUpdatePath()); !os.IsNotExist(err) {
			t.Fatal("the result would be reported again")
		}
		if _, err := os.Stat(old); !os.IsNotExist(err) {
			t.Fatal("old download was kept")
		}
		if _, err := os.Stat(recent); err != nil {
			t.Fatal("recent download was removed")
		}
	}
}

func TestGetReleaseNotes(t *testing.T) {
	s := serveGitHub(t, &fakeGitHub{releases: []githubRelease{
		{TagName: "v2.0.0", Draft: true},
		{TagName: "v2.0.0-rc.1", Prerelease: true},
		{TagName: "v1.9.0", Body: "nine", PublishedAt: "2026-01-02T00:00:00Z"},
		{TagName: "v1.10.0", Body: "ten"},
		{TagName: "v1.8.0"},
		{TagName: "v1.7.0", Body: "seven"},
	}})
	for page, want := range map[int]ReleaseNotesPage{
		1: {HasMore: true, Items: []ReleaseNote{{Version: "1.10.0", Notes: "ten"}, {Version: "1.9.0", Notes: "nine", PublishedAt: "2026-01-02T00:00:00Z"}, {Version: "1.8.0"}}},
		2: {Items: []ReleaseNote{{Version: "1.7.0", Notes: "seven"}}},
		3: {Items: []ReleaseNote{}},
	} {
		got, err := s.GetReleaseNotes(page)
		if err != nil || got.HasMore != want.HasMore || !slices.Equal(got.Items, want.Items) {
			t.Errorf("GetReleaseNotes(%d) = %+v, %v, want %+v", page, got, err, want)
		}
	}
}

func TestIsPortableDir(t *testing.T) {
	dir := t.TempDir()
	if !isPortableDir(dir) {
		t.Fatal("a writable directory without an uninstaller should be portable")
	}
	if err := os.WriteFile(filepath.Join(dir, "uninstall.exe"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if isPortableDir(dir) {
		t.Fatal("an installed copy should not be portable")
	}
}

func TestReplaceExecutable(t *testing.T) {
	dir := t.TempDir()
	executable := filepath.Join(dir, "My YT-GO.exe")
	write := func(name, content string) string {
		archive := filepath.Join(dir, "update.zip")
		file, err := os.Create(archive)
		if err != nil {
			t.Fatal(err)
		}
		defer file.Close()
		writer := zip.NewWriter(file)
		entry, err := writer.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := entry.Write([]byte(content)); err != nil {
			t.Fatal(err)
		}
		if err := writer.Close(); err != nil {
			t.Fatal(err)
		}
		return archive
	}
	requireContent := func(want string) {
		t.Helper()
		if got, err := os.ReadFile(executable); err != nil || string(got) != want {
			t.Fatalf("executable = %q, %v, want %q", got, err, want)
		}
	}
	if err := os.WriteFile(executable, []byte("old"), 0o700); err != nil {
		t.Fatal(err)
	}

	if _, err := ReplaceExecutable(write("other.exe", "new"), executable); err == nil {
		t.Fatal("accepted a package without YT-GO.exe")
	}
	requireContent("old")

	restore, err := ReplaceExecutable(write("YT-GO.exe", "new"), executable)
	if err != nil {
		t.Fatal(err)
	}
	requireContent("new")
	if err := restore(); err != nil {
		t.Fatal(err)
	}
	requireContent("old")
}
