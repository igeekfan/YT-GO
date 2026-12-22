package core

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"YT-GO/internal/platform"
	"github.com/lrstanley/go-ytdlp"
)

// YT-GO installs FFmpeg into its own data directory instead of going through a
// system package manager, so no administrator rights or restart are needed:
//
//	<data dir>/ffmpeg/current.json   names the build in use
//	<data dir>/ffmpeg/build-*/       one directory per installed build
//
// An upgrade adds a build and then switches current.json. The previous build
// stays until the next start because a running download may still be using it.

const (
	ffmpegManifestName   = "current.json"
	ffmpegBuildPrefix    = "build-"
	ffmpegInstallTimeout = time.Hour
	ffmpegStallTimeout   = time.Minute
	maxFFmpegFileSize    = int64(1024 * 1024 * 1024)

	FFmpegInstallIdle      = "idle"
	FFmpegInstallRunning   = "running"
	FFmpegInstallSucceeded = "succeeded"
	FFmpegInstallFailed    = "failed"

	FFmpegStagePreparing   = "preparing"
	FFmpegStageDownloading = "downloading"
	FFmpegStageInstalling  = "installing"
)

// Download locations are variables so tests can point them at a local server.
var (
	ffmpegGyanReleaseURL = "https://api.github.com/repos/GyanD/codexffmpeg/releases/latest"
	ffmpegGyanMirrorURL  = "https://www.gyan.dev/ffmpeg/builds"
	ffmpegRiedlURL       = "https://ffmpeg.martin-riedl.de/redirect/latest"
)

var (
	ffmpegReleasePattern  = regexp.MustCompile(`^n?(\d+(?:\.\d+)+)(?:[^\d.].*)?$`)
	ffmpegRiedlURLPattern = regexp.MustCompile(`/\d+_(\d+(?:\.\d+)+)/`)
)

type ffmpegManifest struct {
	Build   string `json:"build"`
	Version string `json:"version"`
}

type ffmpegArchive struct {
	URL       string
	SHA256    string // expected checksum, or empty when SHA256URL is set
	SHA256URL string
}

type ffmpegRelease struct {
	Version  string
	Archives []ffmpegArchive
}

// ffmpegSource resolves the latest stable FFmpeg release from one provider.
type ffmpegSource struct {
	name    string
	resolve func(context.Context, *http.Client) (ffmpegRelease, error)
}

type ffmpegInstaller struct {
	mu    sync.Mutex
	state FFmpegInstallState
}

func ffmpegSources(goos, goarch string) []ffmpegSource {
	switch goos {
	case "windows":
		// Windows 11 on ARM runs the x64 build through emulation.
		if goarch != "amd64" && goarch != "arm64" {
			return nil
		}
		return []ffmpegSource{
			{name: "GitHub (Gyan)", resolve: resolveGyanRelease},
			{name: "gyan.dev", resolve: resolveGyanMirror},
		}
	case "darwin", "linux":
		if goarch != "amd64" && goarch != "arm64" {
			return nil
		}
		osName := goos
		if goos == "darwin" {
			osName = "macos"
		}
		return []ffmpegSource{{
			name: "ffmpeg.martin-riedl.de",
			resolve: func(ctx context.Context, client *http.Client) (ffmpegRelease, error) {
				return resolveRiedlRelease(ctx, client, osName, goarch)
			},
		}}
	default:
		return nil
	}
}

func resolveGyanRelease(ctx context.Context, client *http.Client) (ffmpegRelease, error) {
	body, _, err := fetchFFmpegText(ctx, client, ffmpegGyanReleaseURL)
	if err != nil {
		return ffmpegRelease{}, err
	}
	var release githubRelease
	if err := json.Unmarshal([]byte(body), &release); err != nil {
		return ffmpegRelease{}, fmt.Errorf("failed to parse FFmpeg release: %w", err)
	}
	version := strings.TrimSpace(release.TagName)
	for _, asset := range release.Assets {
		if !strings.HasSuffix(asset.Name, "-essentials_build.zip") {
			continue
		}
		digest, ok := updateDigest(asset.Digest)
		if !ok {
			return ffmpegRelease{}, errors.New("FFmpeg release has no checksum")
		}
		return ffmpegRelease{
			Version:  version,
			Archives: []ffmpegArchive{{URL: asset.BrowserDownloadURL, SHA256: digest}},
		}, nil
	}
	return ffmpegRelease{}, errors.New("FFmpeg release has no essentials build")
}

func resolveGyanMirror(ctx context.Context, client *http.Client) (ffmpegRelease, error) {
	version, _, err := fetchFFmpegText(ctx, client, ffmpegGyanMirrorURL+"/release-version")
	if err != nil {
		return ffmpegRelease{}, err
	}
	archiveURL := ffmpegGyanMirrorURL + "/ffmpeg-release-essentials.zip"
	return ffmpegRelease{
		Version:  strings.TrimSpace(version),
		Archives: []ffmpegArchive{{URL: archiveURL, SHA256URL: archiveURL + ".sha256"}},
	}, nil
}

// resolveRiedlRelease follows the "latest release" redirect. Its target names
// both the version and the directory that holds every file of that build.
func resolveRiedlRelease(ctx context.Context, client *http.Client, osName, arch string) (ffmpegRelease, error) {
	_, finalURL, err := fetchFFmpegText(ctx, client,
		fmt.Sprintf("%s/%s/%s/release/ffmpeg.zip.sha256", ffmpegRiedlURL, osName, arch))
	if err != nil {
		return ffmpegRelease{}, err
	}
	match := ffmpegRiedlURLPattern.FindStringSubmatch(finalURL)
	if match == nil {
		return ffmpegRelease{}, errors.New("failed to determine the latest FFmpeg version")
	}
	base := finalURL[:strings.LastIndex(finalURL, "/")]
	release := ffmpegRelease{Version: match[1]}
	for _, name := range []string{"ffmpeg.zip", "ffprobe.zip"} {
		archiveURL := base + "/" + name
		release.Archives = append(release.Archives, ffmpegArchive{URL: archiveURL, SHA256URL: archiveURL + ".sha256"})
	}
	return release, nil
}

func getFFmpegURL(ctx context.Context, client *http.Client, rawURL string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "YT-GO-ffmpeg-installer")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		_ = resp.Body.Close()
		return nil, fmt.Errorf("%s returned status code %d", req.URL.Host, resp.StatusCode)
	}
	return resp, nil
}

// fetchFFmpegText reads a small text response and returns it with the final URL.
func fetchFFmpegText(ctx context.Context, client *http.Client, rawURL string) (string, string, error) {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	resp, err := getFFmpegURL(ctx, client, rawURL)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return "", "", err
	}
	return string(body), resp.Request.URL.String(), nil
}

func (s *Service) ffmpegHTTPClient() (*http.Client, error) {
	client, err := s.updateHTTPClient(ffmpegInstallTimeout)
	if err != nil {
		return nil, err
	}
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 10 {
			return errors.New("too many redirects")
		}
		if via[0].URL.Scheme == "https" && req.URL.Scheme != "https" {
			return errors.New("FFmpeg download redirects to an insecure address")
		}
		return nil
	}
	return client, nil
}

// ffmpegReleaseVersion returns the release number in an FFmpeg version string,
// such as "9.1" in "9.1-essentials_build-www.gyan.dev". Development builds
// ("N-12345-g...", "2026-11-26-git-...") have none and return "".
func ffmpegReleaseVersion(version string) string {
	if match := ffmpegReleasePattern.FindStringSubmatch(strings.TrimSpace(version)); match != nil {
		return match[1]
	}
	return ""
}

// CheckFFmpegVersion compares the FFmpeg in use with the latest stable release.
func (s *Service) CheckFFmpegVersion() (FFmpegVersionCheck, error) {
	_, current, found := s.detectFFmpeg()
	if !found {
		return FFmpegVersionCheck{}, errors.New("FFmpeg not found")
	}
	result := FFmpegVersionCheck{CurrentVersion: current, IsDevelopment: ffmpegReleaseVersion(current) == ""}
	client, err := s.ffmpegHTTPClient()
	if err != nil {
		return result, err
	}
	var failures []error
	for _, source := range ffmpegSources(runtime.GOOS, runtime.GOARCH) {
		release, err := source.resolve(context.Background(), client)
		if err != nil {
			failures = append(failures, fmt.Errorf("%s: %w", source.name, err))
			continue
		}
		result.LatestVersion = release.Version
		result.IsLatest = isFFmpegCurrent(current, release.Version)
		return result, nil
	}
	if len(failures) == 0 {
		return result, unsupportedFFmpegPlatform()
	}
	return result, errors.Join(failures...)
}

func isFFmpegCurrent(current, latest string) bool {
	release := ffmpegReleaseVersion(current)
	return release != "" && compareVersion(release, latest) >= 0
}

func unsupportedFFmpegPlatform() error {
	return fmt.Errorf("automatic FFmpeg installation is not supported on %s/%s", runtime.GOOS, runtime.GOARCH)
}

// InstallFFmpeg starts installing or upgrading FFmpeg in the background.
// Calling it again while an installation is running has no effect. Progress is
// available from GetFFmpegInstallState.
func (s *Service) InstallFFmpeg() error {
	sources := ffmpegSources(runtime.GOOS, runtime.GOARCH)
	if len(sources) == 0 {
		return unsupportedFFmpegPlatform()
	}
	client, err := s.ffmpegHTTPClient()
	if err != nil {
		return err
	}
	dataDir := s.GetDataDir()
	if dataDir == "" {
		return errors.New("failed to determine the application data directory")
	}

	s.ffmpeg.mu.Lock()
	if s.ffmpeg.state.Status == FFmpegInstallRunning {
		s.ffmpeg.mu.Unlock()
		return nil
	}
	s.ffmpeg.state = FFmpegInstallState{Status: FFmpegInstallRunning, Stage: FFmpegStagePreparing}
	s.ffmpeg.mu.Unlock()

	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), ffmpegInstallTimeout)
		defer cancel()
		err := s.installFFmpeg(ctx, client, sources, filepath.Join(dataDir, "ffmpeg"))
		s.updateFFmpegState(func(state *FFmpegInstallState) {
			state.Stage = ""
			if err != nil {
				state.Status = FFmpegInstallFailed
				state.Error = err.Error()
				return
			}
			state.Status = FFmpegInstallSucceeded
			state.Percent = 100
		})
		if err != nil {
			s.emitLog("[InstallFFmpeg] failed: %v", err)
		}
	}()
	return nil
}

// GetFFmpegInstallState returns the progress or result of the last installation.
func (s *Service) GetFFmpegInstallState() FFmpegInstallState {
	s.ffmpeg.mu.Lock()
	defer s.ffmpeg.mu.Unlock()
	state := s.ffmpeg.state
	if state.Status == "" {
		state.Status = FFmpegInstallIdle
	}
	return state
}

func (s *Service) updateFFmpegState(update func(*FFmpegInstallState)) {
	s.ffmpeg.mu.Lock()
	defer s.ffmpeg.mu.Unlock()
	update(&s.ffmpeg.state)
}

func (s *Service) installFFmpeg(ctx context.Context, client *http.Client, sources []ffmpegSource, root string) error {
	_, current, found := s.detectFFmpeg()
	var failures []error
	for _, source := range sources {
		s.updateFFmpegState(func(state *FFmpegInstallState) {
			state.Stage = FFmpegStagePreparing
			state.Percent = 0
		})
		s.emitLog("[InstallFFmpeg] looking up the latest release from %s", source.name)
		release, err := source.resolve(ctx, client)
		if err == nil {
			s.updateFFmpegState(func(state *FFmpegInstallState) { state.Version = release.Version })
			if found && isFFmpegCurrent(current, release.Version) {
				s.updateFFmpegState(func(state *FFmpegInstallState) { state.UpToDate = true })
				s.emitLog("[InstallFFmpeg] FFmpeg %s is already up to date", current)
				return nil
			}
			err = s.installFFmpegRelease(ctx, client, release, root)
		}
		if err == nil {
			return nil
		}
		s.emitLog("[InstallFFmpeg] %s: %v", source.name, err)
		failures = append(failures, fmt.Errorf("%s: %w", source.name, err))
	}
	return errors.Join(failures...)
}

func (s *Service) installFFmpegRelease(ctx context.Context, client *http.Client, release ffmpegRelease, root string) (err error) {
	if err := os.MkdirAll(root, 0o755); err != nil {
		return fmt.Errorf("failed to create FFmpeg directory: %w", err)
	}
	buildDir, err := os.MkdirTemp(root, ffmpegBuildPrefix)
	if err != nil {
		return fmt.Errorf("failed to create FFmpeg directory: %w", err)
	}
	defer func() {
		if err != nil {
			_ = os.RemoveAll(buildDir)
		}
	}()

	wanted := []string{ffmpegExecutableName("ffmpeg"), ffmpegExecutableName("ffprobe")}
	for index, archive := range release.Archives {
		s.emitLog("[InstallFFmpeg] downloading FFmpeg %s: %s", release.Version, archive.URL)
		s.updateFFmpegState(func(state *FFmpegInstallState) { state.Stage = FFmpegStageDownloading })
		archivePath := filepath.Join(buildDir, fmt.Sprintf("download-%d.zip", index))
		err := downloadFFmpegArchive(ctx, client, archive, archivePath, func(done, total int64) {
			percent := (index*100 + int(done*100/total)) / len(release.Archives)
			s.updateFFmpegState(func(state *FFmpegInstallState) { state.Percent = percent })
		})
		if err != nil {
			return err
		}
		s.updateFFmpegState(func(state *FFmpegInstallState) { state.Stage = FFmpegStageInstalling })
		if err := extractFFmpegArchive(archivePath, buildDir, wanted); err != nil {
			return fmt.Errorf("failed to extract FFmpeg: %w", err)
		}
		if err := os.Remove(archivePath); err != nil {
			s.emitLog("[InstallFFmpeg] could not remove the downloaded archive: %v", err)
		}
	}

	// Run both programs before switching, so a build that does not work on this
	// computer never replaces one that does.
	var version string
	for _, name := range wanted {
		if version, err = readFFmpegVersion(ctx, filepath.Join(buildDir, name)); err != nil {
			return fmt.Errorf("the downloaded %s does not run: %w", name, err)
		}
	}
	if err := writeFFmpegManifest(root, ffmpegManifest{Build: filepath.Base(buildDir), Version: version}); err != nil {
		return fmt.Errorf("failed to activate FFmpeg: %w", err)
	}
	s.emitLog("[InstallFFmpeg] installed FFmpeg %s: %s", version, buildDir)
	return nil
}

func ffmpegExecutableName(name string) string {
	if runtime.GOOS == "windows" {
		return name + ".exe"
	}
	return name
}

func downloadFFmpegArchive(ctx context.Context, client *http.Client, archive ffmpegArchive, destination string, onProgress func(done, total int64)) error {
	expected := archive.SHA256
	if archive.SHA256URL != "" {
		text, _, err := fetchFFmpegText(ctx, client, archive.SHA256URL)
		if err != nil {
			return fmt.Errorf("failed to download FFmpeg checksum: %w", err)
		}
		if fields := strings.Fields(text); len(fields) > 0 {
			expected = fields[0]
		}
	}
	expected, ok := updateDigest("sha256:" + expected)
	if !ok {
		return errors.New("FFmpeg checksum is invalid")
	}

	// A slow download may take a long time, but one that stops moving is ended.
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	stall := time.AfterFunc(ffmpegStallTimeout, func() { cancel(errors.New("the download stopped responding")) })
	defer stall.Stop()

	resp, err := getFFmpegURL(ctx, client, archive.URL)
	if err != nil {
		return fmt.Errorf("failed to download FFmpeg: %w", causeOr(ctx, err))
	}
	defer resp.Body.Close()
	file, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return fmt.Errorf("failed to create FFmpeg download: %w", err)
	}
	defer file.Close()

	hash := sha256.New()
	progress := &ffmpegProgressWriter{total: resp.ContentLength, stall: stall, report: onProgress}
	written, err := io.Copy(io.MultiWriter(file, hash, progress), io.LimitReader(resp.Body, maxFFmpegFileSize+1))
	if err != nil {
		return fmt.Errorf("failed to download FFmpeg: %w", causeOr(ctx, err))
	}
	if written > maxFFmpegFileSize {
		return errors.New("FFmpeg download is too large")
	}
	if !strings.EqualFold(expected, hex.EncodeToString(hash.Sum(nil))) {
		return errors.New("FFmpeg download does not match its checksum")
	}
	return file.Close()
}

func causeOr(ctx context.Context, err error) error {
	if cause := context.Cause(ctx); cause != nil {
		return cause
	}
	return err
}

type ffmpegProgressWriter struct {
	done, total int64
	stall       *time.Timer
	report      func(done, total int64)
}

func (w *ffmpegProgressWriter) Write(p []byte) (int, error) {
	w.stall.Reset(ffmpegStallTimeout)
	w.done += int64(len(p))
	if w.total > 0 {
		w.report(w.done, w.total)
	}
	return len(p), nil
}

// extractFFmpegArchive copies the wanted programs, wherever they are in the
// archive, straight into destination. Archive paths are never used on disk.
func extractFFmpegArchive(archivePath, destination string, wanted []string) error {
	reader, err := zip.OpenReader(archivePath)
	if err != nil {
		return err
	}
	defer reader.Close()
	for _, entry := range reader.File {
		if !entry.Mode().IsRegular() {
			continue
		}
		for _, name := range wanted {
			if path.Base(strings.ReplaceAll(entry.Name, `\`, "/")) != name {
				continue
			}
			if err := extractFFmpegFile(entry, filepath.Join(destination, name)); err != nil {
				return err
			}
		}
	}
	return nil
}

func extractFFmpegFile(entry *zip.File, destination string) error {
	source, err := entry.Open()
	if err != nil {
		return err
	}
	defer source.Close()
	file, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o755)
	if err != nil {
		return err
	}
	defer file.Close()
	written, err := io.Copy(file, io.LimitReader(source, maxFFmpegFileSize+1))
	if err != nil {
		return err
	}
	if written > maxFFmpegFileSize {
		return fmt.Errorf("%s is too large", entry.Name)
	}
	return file.Close()
}

func readFFmpegVersion(ctx context.Context, executable string) (string, error) {
	// Antivirus software may scan a new program before its first run.
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, executable, "-version")
	platform.HideCmdWindow(cmd)
	output, err := cmd.Output()
	if err != nil {
		return "", err
	}
	fields := strings.Fields(string(output))
	if len(fields) < 3 || fields[1] != "version" {
		return "", errors.New("unexpected version output")
	}
	return fields[2], nil
}

func writeFFmpegManifest(root string, manifest ffmpegManifest) error {
	data, err := json.Marshal(manifest)
	if err != nil {
		return err
	}
	temporaryPath := filepath.Join(root, ffmpegManifestName+".tmp")
	if err := os.WriteFile(temporaryPath, data, 0o644); err != nil {
		return err
	}
	return os.Rename(temporaryPath, filepath.Join(root, ffmpegManifestName))
}

// managedFFmpeg returns the FFmpeg that YT-GO installed under root, if any.
func managedFFmpeg(root string) (executable, version string, found bool) {
	data, err := os.ReadFile(filepath.Join(root, ffmpegManifestName))
	if err != nil {
		return "", "", false
	}
	var manifest ffmpegManifest
	if json.Unmarshal(data, &manifest) != nil ||
		!strings.HasPrefix(manifest.Build, ffmpegBuildPrefix) || filepath.Base(manifest.Build) != manifest.Build {
		return "", "", false
	}
	executable = filepath.Join(root, manifest.Build, ffmpegExecutableName("ffmpeg"))
	if info, err := os.Stat(executable); err != nil || !info.Mode().IsRegular() {
		return "", "", false
	}
	return executable, manifest.Version, true
}

// removeUnusedFFmpegBuilds deletes replaced and unfinished builds. It must run
// only while no download is active.
func removeUnusedFFmpegBuilds(root string) {
	current := ""
	if executable, _, found := managedFFmpeg(root); found {
		current = filepath.Base(filepath.Dir(executable))
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		return
	}
	for _, entry := range entries {
		if entry.IsDir() && strings.HasPrefix(entry.Name(), ffmpegBuildPrefix) && entry.Name() != current {
			_ = os.RemoveAll(filepath.Join(root, entry.Name()))
		}
	}
}

// detectFFmpeg returns the FFmpeg to use. The copy installed by YT-GO wins
// unless the system has a newer release, for example after a package manager or
// Docker image update.
func (s *Service) detectFFmpeg() (path string, version string, found bool) {
	systemPath, systemVersion, systemFound := detectSystemFFmpeg()
	dataDir := s.GetDataDir()
	if dataDir == "" {
		return systemPath, systemVersion, systemFound
	}
	managedPath, managedVersion, managedFound := managedFFmpeg(filepath.Join(dataDir, "ffmpeg"))
	if !managedFound {
		return systemPath, systemVersion, systemFound
	}
	if systemFound {
		systemRelease, managedRelease := ffmpegReleaseVersion(systemVersion), ffmpegReleaseVersion(managedVersion)
		if systemRelease != "" && managedRelease != "" && compareVersion(systemRelease, managedRelease) > 0 {
			return systemPath, systemVersion, true
		}
	}
	return managedPath, managedVersion, true
}

// detectSystemFFmpeg tries go-ytdlp's InstallFFmpeg first, then falls back to manual lookup.
func detectSystemFFmpeg() (path string, version string, found bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	resolved, err := ytdlp.InstallFFmpeg(ctx, &ytdlp.InstallFFmpegOptions{
		DisableDownload: true,
		DisableSystem:   false,
	})
	if err == nil && resolved.Executable != "" {
		return resolved.Executable, resolved.Version, true
	}
	return detectFFmpegFallback()
}
