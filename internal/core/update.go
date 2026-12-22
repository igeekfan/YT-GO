package core

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	githubOwner = "igeekfan"
	githubRepo  = "YT-GO"

	githubLatestReleaseURL = "https://api.github.com/repos/igeekfan/YT-GO/releases/latest"
	githubReleasesURL      = "https://api.github.com/repos/igeekfan/YT-GO/releases"
	releaseNotesPageSize   = 5
	maxUpdateDownloadSize  = int64(2 * 1024 * 1024 * 1024)
)

type githubRelease struct {
	TagName     string               `json:"tag_name"`
	Name        string               `json:"name"`
	Body        string               `json:"body"`
	HTMLURL     string               `json:"html_url"`
	PublishedAt string               `json:"published_at"`
	Draft       bool                 `json:"draft"`
	Prerelease  bool                 `json:"prerelease"`
	Assets      []githubReleaseAsset `json:"assets"`
}

type githubReleaseAsset struct {
	Name               string `json:"name"`
	BrowserDownloadURL string `json:"browser_download_url"`
	Size               int64  `json:"size"`
	Digest             string `json:"digest"`
}

func (s *Service) GetCurrentVersion() string { return s.appVersion }

func (s *Service) updateHTTPClient(timeout time.Duration) (*http.Client, error) {
	settings := s.GetSettings()
	proxyValue := strings.TrimSpace(settings.UpdateProxy)
	if proxyValue == "" {
		proxyValue = strings.TrimSpace(settings.Proxy)
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if strings.EqualFold(proxyValue, "direct") {
		transport.Proxy = nil
	} else if proxyValue != "" {
		proxyURL, err := url.Parse(proxyValue)
		if err != nil {
			return nil, fmt.Errorf("invalid update proxy URL: %w", err)
		}
		transport.Proxy = http.ProxyURL(proxyURL)
	}
	return &http.Client{Transport: transport, Timeout: timeout}, nil
}

func compareVersion(v1, v2 string) int {
	parts1 := strings.Split(v1, ".")
	parts2 := strings.Split(v2, ".")
	for i := 0; i < max(len(parts1), len(parts2)); i++ {
		n1, n2 := 0, 0
		if i < len(parts1) {
			n1, _ = strconv.Atoi(parts1[i])
		}
		if i < len(parts2) {
			n2, _ = strconv.Atoi(parts2[i])
		}
		if n1 > n2 {
			return 1
		}
		if n1 < n2 {
			return -1
		}
	}
	return 0
}

func (s *Service) CheckForUpdate() (UpdateInfo, error) {
	return s.checkForUpdate(context.Background())
}

func (s *Service) checkForUpdate(ctx context.Context) (UpdateInfo, error) {
	var release githubRelease
	if err := s.fetchReleases(ctx, githubLatestReleaseURL, 15*time.Second, &release); err != nil {
		return UpdateInfo{}, err
	}

	latestVersion := release.version()
	info := UpdateInfo{
		HasUpdate:      compareVersion(latestVersion, s.appVersion) > 0,
		CurrentVersion: s.appVersion,
		LatestVersion:  latestVersion,
		ReleaseName:    release.Name,
		ReleaseBody:    release.Body,
		HTMLURL:        release.HTMLURL,
		PublishedAt:    release.PublishedAt,
	}
	if !info.HasUpdate {
		return info, nil
	}

	asset, ok := selectUpdateAsset(runtime.GOOS, runtime.GOARCH, usesPortableUpdate(), release.Assets)
	if !ok {
		return info, nil
	}
	info.AssetName = asset.Name
	info.AssetURL = asset.BrowserDownloadURL
	info.AssetSize = asset.Size
	info.AssetDigest = asset.Digest
	_, hasDigest := updateDigest(asset.Digest)
	info.CanInstall = hasDigest && isAllowedUpdateURL(asset.BrowserDownloadURL)
	info.RestartsApp = runtime.GOOS == "windows"
	return info, nil
}

func (r githubRelease) version() string {
	return strings.TrimPrefix(strings.TrimSpace(r.TagName), "v")
}

func (s *Service) fetchReleases(ctx context.Context, url string, timeout time.Duration, out any) error {
	client, err := s.updateHTTPClient(timeout)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return fmt.Errorf("failed to create update request: %w", err)
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "YT-GO-update-check")

	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("failed to fetch release info: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("unexpected status code: %d", resp.StatusCode)
	}
	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		return fmt.Errorf("failed to parse response: %w", err)
	}
	return nil
}

// GetReleaseNotes returns one page of what changed in the published versions, newest first. Pages start at 1.
func (s *Service) GetReleaseNotes(page int) (ReleaseNotesPage, error) {
	var releases []githubRelease
	pageURL := fmt.Sprintf("%s?per_page=%d&page=%d", githubReleasesURL, releaseNotesPageSize, max(page, 1))
	if err := s.fetchReleases(context.Background(), pageURL, 15*time.Second, &releases); err != nil {
		return ReleaseNotesPage{}, err
	}
	notes := make([]ReleaseNote, 0, len(releases))
	for _, release := range releases {
		if !release.Draft && !release.Prerelease {
			notes = append(notes, ReleaseNote{Version: release.version(), PublishedAt: release.PublishedAt, Notes: release.Body})
		}
	}
	slices.SortStableFunc(notes, func(a, b ReleaseNote) int { return compareVersion(b.Version, a.Version) })
	return ReleaseNotesPage{Items: notes, HasMore: len(releases) == releaseNotesPageSize}, nil
}

func selectUpdateAsset(goos, goarch string, portable bool, assets []githubReleaseAsset) (githubReleaseAsset, bool) {
	suffixes := updateAssetSuffixes(goos, goarch, portable)
	for _, suffix := range suffixes {
		for _, asset := range assets {
			if strings.HasSuffix(asset.Name, suffix) && asset.BrowserDownloadURL != "" {
				return asset, true
			}
		}
	}
	return githubReleaseAsset{}, false
}

func updateAssetSuffixes(goos, goarch string, portable bool) []string {
	switch goos {
	case "windows":
		arch := map[string]string{"amd64": "x64", "arm64": "arm64", "386": "x86"}[goarch]
		if arch == "" {
			return nil
		}
		installer := "_windows_" + arch + ".exe"
		if portable {
			return []string{"_windows_" + arch + ".zip", installer}
		}
		return []string{installer}
	case "darwin":
		arch := map[string]string{"amd64": "intel", "arm64": "arm64"}[goarch]
		if arch == "" {
			return nil
		}
		return []string{"_mac_" + arch + ".dmg"}
	case "linux":
		appImageArch := map[string]string{"amd64": "x86_64", "arm64": "aarch64", "386": "i386"}[goarch]
		debArch := map[string]string{"amd64": "amd64", "arm64": "arm64", "386": "i386"}[goarch]
		if appImageArch == "" || debArch == "" {
			return nil
		}
		return []string{"_" + appImageArch + ".AppImage", "_linux_" + debArch + ".deb"}
	default:
		return nil
	}
}

func isAllowedUpdateURL(rawURL string) bool {
	u, err := url.Parse(rawURL)
	if err != nil || u.Scheme != "https" {
		return false
	}
	switch strings.ToLower(u.Hostname()) {
	case "api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com":
		return true
	default:
		return false
	}
}

func updateDigest(digest string) (string, bool) {
	algorithm, value, ok := strings.Cut(strings.TrimSpace(digest), ":")
	if !ok || !strings.EqualFold(algorithm, "sha256") || len(value) != sha256.Size*2 {
		return "", false
	}
	if _, err := hex.DecodeString(value); err != nil {
		return "", false
	}
	return value, true
}
