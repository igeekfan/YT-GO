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
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

// An update is downloaded in the background and applied only when the user asks
// for it. Everything it needs is kept in the application data directory:
//
//	<data dir>/updates/pending.json   the version being installed
//	<data dir>/updates/download-*/    one directory per download
//
// The next start compares pending.json with the running version to find out
// whether the update worked.

const (
	updatePendingName     = "pending.json"
	updateDownloadPrefix  = "download-"
	updateDownloadTimeout = time.Hour
	updateStallTimeout    = time.Minute
	updateKeepDownloads   = 24 * time.Hour

	replacedExecutableSuffix = ".old"

	UpdateIdle        = "idle"
	UpdateDownloading = "downloading"
	UpdateReady       = "ready"
	UpdateFailed      = "failed"
	UpdateSucceeded   = "succeeded"
)

type updateManager struct {
	mu         sync.Mutex
	state      UpdateState
	cancel     context.CancelFunc
	downloaded DownloadedUpdate
}

// DownloadedUpdate is a verified update package that is ready to be applied.
type DownloadedUpdate struct {
	Path    string
	Version string
	digest  string
}

// PendingUpdate records an update that is being installed.
type PendingUpdate struct {
	Version  string `json:"version"`
	From     string `json:"from,omitempty"`
	ExitCode uint32 `json:"exitCode,omitempty"`
}

func WritePendingUpdate(path string, pending PendingUpdate) error {
	data, err := json.Marshal(pending)
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

func (s *Service) updatesDir() string {
	dataDir := s.GetDataDir()
	if dataDir == "" {
		return ""
	}
	return filepath.Join(dataDir, "updates")
}

// PendingUpdatePath names the file that records the update being installed.
func (s *Service) PendingUpdatePath() string {
	return filepath.Join(s.updatesDir(), updatePendingName)
}

// usesPortableUpdate reports whether this copy of the app can replace its own
// program file. An installed copy has an uninstaller next to it and lives in a
// protected directory, so only the installer can update it.
func usesPortableUpdate() bool {
	if runtime.GOOS != "windows" {
		return false
	}
	executable, err := os.Executable()
	return err == nil && isPortableDir(filepath.Dir(executable))
}

func isPortableDir(dir string) bool {
	if _, err := os.Stat(filepath.Join(dir, "uninstall.exe")); err == nil {
		return false
	}
	probe, err := os.CreateTemp(dir, ".ytgo-write-test-*")
	if err != nil {
		return false
	}
	_ = probe.Close()
	_ = os.Remove(probe.Name())
	return true
}

// StartUpdateDownload downloads the latest version in the background. Calling
// it again during a download has no effect. Progress is available from
// GetUpdateState.
func (s *Service) StartUpdateDownload() error {
	root := s.updatesDir()
	if root == "" {
		return errors.New("failed to determine the application data directory")
	}
	client, err := s.updateHTTPClient(updateDownloadTimeout)
	if err != nil {
		return err
	}
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 10 {
			return errors.New("too many redirects")
		}
		if !isAllowedUpdateURL(req.URL.String()) {
			return errors.New("update redirect points to an untrusted host")
		}
		return nil
	}

	s.update.mu.Lock()
	if s.update.state.Status == UpdateDownloading {
		s.update.mu.Unlock()
		return nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	previous := s.update.downloaded
	s.update.cancel = cancel
	s.update.downloaded = DownloadedUpdate{}
	s.update.state = UpdateState{Status: UpdateDownloading}
	s.update.mu.Unlock()

	go func() {
		defer cancel()
		if previous.Path != "" {
			_ = os.RemoveAll(filepath.Dir(previous.Path))
		}
		downloaded, err := s.downloadUpdate(ctx, client, root)

		s.update.mu.Lock()
		s.update.cancel = nil
		version := s.update.state.Version
		switch {
		case err == nil:
			s.update.downloaded = downloaded
			s.update.state = UpdateState{Status: UpdateReady, Version: downloaded.Version}
		case ctx.Err() != nil:
			s.update.state = UpdateState{Status: UpdateIdle}
		default:
			s.update.state = UpdateState{Status: UpdateFailed, Version: version, Error: err.Error()}
		}
		s.update.mu.Unlock()
		if err != nil {
			s.emitLog("[Update] download stopped: %v", err)
		} else {
			s.emitLog("[Update] downloaded YT-GO %s", downloaded.Version)
		}
	}()
	return nil
}

// CancelUpdateDownload stops the running download, if there is one.
func (s *Service) CancelUpdateDownload() {
	s.update.mu.Lock()
	defer s.update.mu.Unlock()
	if s.update.cancel != nil {
		s.update.cancel()
	}
}

func (s *Service) GetUpdateState() UpdateState {
	s.update.mu.Lock()
	defer s.update.mu.Unlock()
	state := s.update.state
	if state.Status == "" {
		state.Status = UpdateIdle
	}
	return state
}

func (s *Service) changeUpdateState(change func(*UpdateState)) {
	s.update.mu.Lock()
	defer s.update.mu.Unlock()
	change(&s.update.state)
}

func (s *Service) downloadUpdate(ctx context.Context, client *http.Client, root string) (result DownloadedUpdate, err error) {
	checkCtx, cancelCheck := context.WithTimeout(ctx, 30*time.Second)
	info, err := s.checkForUpdate(checkCtx)
	cancelCheck()
	if err != nil {
		return result, err
	}
	if !info.HasUpdate {
		return result, errors.New("no update is available")
	}
	digest, ok := updateDigest(info.AssetDigest)
	if !info.CanInstall || !ok {
		return result, fmt.Errorf("no installable update is available for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	s.changeUpdateState(func(state *UpdateState) {
		state.Version = info.LatestVersion
		state.Total = info.AssetSize
	})
	s.emitLog("[Update] downloading YT-GO %s: %s", info.LatestVersion, info.AssetURL)

	if err := os.MkdirAll(root, 0o700); err != nil {
		return result, fmt.Errorf("failed to create update directory: %w", err)
	}
	dir, err := os.MkdirTemp(root, updateDownloadPrefix)
	if err != nil {
		return result, fmt.Errorf("failed to create update directory: %w", err)
	}
	defer func() {
		if err != nil {
			_ = os.RemoveAll(dir)
		}
	}()

	path := filepath.Join(dir, "YT-GO-update"+filepath.Ext(info.AssetName))
	if err := s.fetchUpdate(ctx, client, info, path); err != nil {
		return result, err
	}
	if err := verifyUpdateFile(path, digest); err != nil {
		return result, err
	}
	return DownloadedUpdate{Path: path, Version: info.LatestVersion, digest: digest}, nil
}

func (s *Service) fetchUpdate(ctx context.Context, client *http.Client, info UpdateInfo, destination string) error {
	// A slow download may take a long time, but one that stops moving is ended.
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	stall := time.AfterFunc(updateStallTimeout, func() { cancel(errors.New("the download stopped responding")) })
	defer stall.Stop()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, info.AssetURL, nil)
	if err != nil {
		return fmt.Errorf("failed to create update download request: %w", err)
	}
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("User-Agent", "YT-GO-update-downloader")
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("failed to download update: %w", causeOr(ctx, err))
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("update download returned status code: %d", resp.StatusCode)
	}

	file, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return fmt.Errorf("failed to create update file: %w", err)
	}
	defer file.Close()
	progress := &updateProgress{service: s, stall: stall, last: time.Now()}
	written, err := io.Copy(io.MultiWriter(file, progress), io.LimitReader(resp.Body, maxUpdateDownloadSize+1))
	if err != nil {
		return fmt.Errorf("failed to download update: %w", causeOr(ctx, err))
	}
	if written > maxUpdateDownloadSize {
		return errors.New("update package is too large")
	}
	if info.AssetSize > 0 && written != info.AssetSize {
		return errors.New("downloaded update size does not match release metadata")
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("failed to save update: %w", err)
	}
	return nil
}

type updateProgress struct {
	service  *Service
	stall    *time.Timer
	done     int64
	last     time.Time
	lastDone int64
}

func (p *updateProgress) Write(data []byte) (int, error) {
	p.stall.Reset(updateStallTimeout)
	p.done += int64(len(data))
	if elapsed := time.Since(p.last); elapsed >= 500*time.Millisecond {
		speed := int64(float64(p.done-p.lastDone) / elapsed.Seconds())
		p.last, p.lastDone = time.Now(), p.done
		p.service.changeUpdateState(func(state *UpdateState) {
			state.Downloaded, state.BytesPerSecond = p.done, speed
		})
	}
	return len(data), nil
}

func verifyUpdateFile(path, digest string) error {
	file, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("failed to read downloaded update: %w", err)
	}
	defer file.Close()
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return fmt.Errorf("failed to read downloaded update: %w", err)
	}
	if !strings.EqualFold(digest, hex.EncodeToString(hash.Sum(nil))) {
		return errors.New("downloaded update checksum does not match release metadata")
	}
	return nil
}

// DownloadedUpdate returns the downloaded package after checking it again, as
// it may have been waiting on disk for a long time.
func (s *Service) DownloadedUpdate() (DownloadedUpdate, error) {
	s.update.mu.Lock()
	downloaded := s.update.downloaded
	s.update.mu.Unlock()
	if downloaded.Path == "" {
		return DownloadedUpdate{}, errors.New("no update has been downloaded")
	}
	if err := verifyUpdateFile(downloaded.Path, downloaded.digest); err != nil {
		s.update.mu.Lock()
		s.update.downloaded = DownloadedUpdate{}
		s.update.state = UpdateState{Status: UpdateFailed, Version: downloaded.Version, Error: err.Error()}
		s.update.mu.Unlock()
		return DownloadedUpdate{}, err
	}
	return downloaded, nil
}

// ReplaceExecutable puts the program from a portable package in the place of
// executable. Windows lets a running program be renamed but not overwritten, so
// the old one stays next to it until the next start. Calling restore undoes the
// replacement.
func ReplaceExecutable(archivePath, executable string) (restore func() error, err error) {
	staged := executable + ".new"
	if err := os.Remove(staged); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	defer os.Remove(staged)
	if err := extractPortableExecutable(archivePath, staged); err != nil {
		return nil, fmt.Errorf("failed to extract update: %w", err)
	}
	backup := executable + replacedExecutableSuffix
	if err := os.Remove(backup); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	if err := os.Rename(executable, backup); err != nil {
		return nil, fmt.Errorf("failed to replace the app: %w", err)
	}
	restore = func() error {
		if err := os.Remove(executable); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		return os.Rename(backup, executable)
	}
	if err := os.Rename(staged, executable); err != nil {
		return nil, errors.Join(fmt.Errorf("failed to replace the app: %w", err), restore())
	}
	return restore, nil
}

func extractPortableExecutable(archivePath, destination string) error {
	reader, err := zip.OpenReader(archivePath)
	if err != nil {
		return err
	}
	defer reader.Close()
	for _, entry := range reader.File {
		if entry.Mode().IsRegular() && strings.EqualFold(entry.Name, "YT-GO.exe") {
			return extractFFmpegFile(entry, destination)
		}
	}
	return errors.New("the package does not contain YT-GO.exe")
}

// finishPreviousUpdate reports how the last update went and removes what it
// left behind.
func (s *Service) finishPreviousUpdate() {
	root := s.updatesDir()
	if root == "" {
		return
	}
	if data, err := os.ReadFile(s.PendingUpdatePath()); err == nil {
		_ = os.Remove(s.PendingUpdatePath())
		var pending PendingUpdate
		if json.Unmarshal(data, &pending) == nil && pending.Version != "" {
			state := UpdateState{Status: UpdateSucceeded, Version: pending.Version, PreviousVersion: pending.From}
			if compareVersion(s.appVersion, pending.Version) < 0 {
				state.Status = UpdateFailed
				state.Error = s.i18n.T("update.not_applied")
				if pending.ExitCode != 0 {
					state.Error += fmt.Sprintf(" (%d)", pending.ExitCode)
				}
			}
			s.changeUpdateState(func(current *UpdateState) { *current = state })
		}
	}
	if executable, err := os.Executable(); err == nil && runtime.GOOS == "windows" {
		_ = os.Remove(executable + replacedExecutableSuffix)
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		return
	}
	for _, entry := range entries {
		// Another window of the app may still need a recent download.
		info, err := entry.Info()
		if err == nil && entry.IsDir() && strings.HasPrefix(entry.Name(), updateDownloadPrefix) && time.Since(info.ModTime()) > updateKeepDownloads {
			_ = os.RemoveAll(filepath.Join(root, entry.Name()))
		}
	}
}
