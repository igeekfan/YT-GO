package desktop

import "YT-GO/internal/core"

const AppVersion = "1.0.0"

type YtDlpStatus struct {
	Available bool   `json:"available"`
	Version   string `json:"version"`
	Path      string `json:"path"`
}

type YtDlpVersionCheck struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	IsLatest       bool   `json:"isLatest"`
}

type FFmpegVersionCheck struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	IsLatest       bool   `json:"isLatest"`
	IsDevelopment  bool   `json:"isDevelopment"`
}

type FFmpegInstallState struct {
	Status   string `json:"status"`
	Stage    string `json:"stage"`
	Version  string `json:"version"`
	Percent  int    `json:"percent"`
	UpToDate bool   `json:"upToDate"`
	Error    string `json:"error"`
}

type VideoInfo struct {
	URL       string         `json:"url"`
	ID        string         `json:"id"`
	Title     string         `json:"title"`
	Thumbnail string         `json:"thumbnail"`
	Duration  float64        `json:"duration"`
	Uploader  string         `json:"uploader"`
	Platform  string         `json:"platform"`
	Subtitles []SubtitleLang `json:"subtitles"`
}

type SubtitleLang struct {
	Code     string `json:"code"`
	Name     string `json:"name"`
	Auto     bool   `json:"auto"`
	Selector string `json:"selector"`
}

type DownloadRequest struct {
	URL       string           `json:"url"`
	OutputDir string           `json:"outputDir"`
	Quality   string           `json:"quality"`
	VideoInfo *VideoInfo       `json:"videoInfo"`
	Options   *DownloadOptions `json:"options"`
}

type DownloadOptions struct {
	SaveDescription   *bool  `json:"saveDescription,omitempty"`
	SaveThumbnail     *bool  `json:"saveThumbnail,omitempty"`
	EmbedChapters     *bool  `json:"embedChapters,omitempty"`
	WriteSubtitles    *bool  `json:"writeSubtitles,omitempty"`
	WriteManualSubs   *bool  `json:"writeManualSubs,omitempty"`
	WriteAutoSubs     *bool  `json:"writeAutoSubs,omitempty"`
	SubtitleLangs     string `json:"subtitleLangs,omitempty"`
	AutoSubtitleLangs string `json:"autoSubtitleLangs,omitempty"`
	EmbedSubtitles    *bool  `json:"embedSubtitles,omitempty"`
	SponsorBlock      *bool  `json:"sponsorBlock,omitempty"`
	FilenameTemplate  string `json:"filenameTemplate,omitempty"`
	VideoContainer    string `json:"videoContainer,omitempty"`
	AudioFormat       string `json:"audioFormat,omitempty"`
	SingleItem        bool   `json:"singleItem,omitempty"`
}

type DownloadTask struct {
	ID         string  `json:"id"`
	URL        string  `json:"url"`
	Title      string  `json:"title"`
	Thumbnail  string  `json:"thumbnail"`
	Quality    string  `json:"quality"`
	Status     string  `json:"status"`
	Progress   float64 `json:"progress"`
	Speed      string  `json:"speed"`
	ETA        string  `json:"eta"`
	Size       string  `json:"size"`
	OutputPath string  `json:"outputPath"`
	OutputDir  string  `json:"outputDir"`
	Error      string  `json:"error"`
	CreatedAt  string  `json:"createdAt"`
}

type DownloadURLReview core.DownloadURLReview

type LogLine struct {
	TaskID string `json:"taskId"`
	Time   string `json:"time"`
	Line   string `json:"line"`
}

type LogHistory struct {
	Console []LogLine            `json:"console"`
	Tasks   map[string][]LogLine `json:"tasks"`
}

type PlaylistInfo struct {
	URL      string      `json:"url"`
	Kind     string      `json:"kind"`
	Title    string      `json:"title"`
	Uploader string      `json:"uploader"`
	Count    int         `json:"count"`
	Videos   []VideoInfo `json:"videos"`

	DownloadedIDs []string `json:"downloadedIds"`
}

type YouTubePlaylistVideo struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Thumbnail string `json:"thumbnail"`
}

type IncrementalPlaylistScan struct {
	NewVideos   []YouTubePlaylistVideo `json:"newVideos"`
	NewCount    int                    `json:"newCount"`
	Skipped     int                    `json:"skipped"`
	Unavailable int                    `json:"unavailable"`
}

type IncrementalDownloadRequest struct {
	Videos    []YouTubePlaylistVideo `json:"videos"`
	OutputDir string                 `json:"outputDir"`
	Quality   string                 `json:"quality"`
	Options   *DownloadOptions       `json:"options"`
}

type IncrementalDownloadResult struct {
	Queued    int `json:"queued"`
	Skipped   int `json:"skipped"`
	Remaining int `json:"remaining"`
}

type Settings struct {
	OutputDir         string                `json:"outputDir"`
	Quality           string                `json:"quality"`
	Language          string                `json:"language"`
	Theme             string                `json:"theme"`
	Proxy             string                `json:"proxy"`
	UpdateProxy       string                `json:"updateProxy"`
	RateLimit         string                `json:"rateLimit"`
	MaxConcurrent     int                   `json:"maxConcurrent"`
	Notifications     bool                  `json:"notifications"`
	SaveDescription   bool                  `json:"saveDescription"`
	SaveThumbnail     bool                  `json:"saveThumbnail"`
	WriteSubtitles    bool                  `json:"writeSubtitles"`
	SubtitleLangs     string                `json:"subtitleLangs"`
	EmbedSubtitles    bool                  `json:"embedSubtitles"`
	EmbedChapters     bool                  `json:"embedChapters"`
	SponsorBlock      bool                  `json:"sponsorBlock"`
	FilenameTemplate  string                `json:"filenameTemplate"`
	MergeOutputFormat string                `json:"mergeOutputFormat"`
	AudioFormat       string                `json:"audioFormat"`
	CookiesFrom       string                `json:"cookiesFrom"`
	CookiesFile       string                `json:"cookiesFile"`
	DownloadProfiles  core.DownloadProfiles `json:"downloadProfiles"`
}

type Format struct {
	FormatID   string  `json:"formatId"`
	Ext        string  `json:"ext"`
	Resolution string  `json:"resolution"`
	FPS        float64 `json:"fps"`
	VCodec     string  `json:"vcodec"`
	ACodec     string  `json:"acodec"`
	Filesize   int64   `json:"filesize"`
	TBR        float64 `json:"tbr"`
	Note       string  `json:"note"`
	HasVideo   bool    `json:"hasVideo"`
	HasAudio   bool    `json:"hasAudio"`
}

type FormatInfo struct {
	URL     string   `json:"url"`
	Title   string   `json:"title"`
	Formats []Format `json:"formats"`
}

type DiagnosticInfo struct {
	YtDlpPath     string `json:"ytdlpPath"`
	YtDlpVersion  string `json:"ytdlpVersion"`
	YtDlpFound    bool   `json:"ytdlpFound"`
	FFmpegPath    string `json:"ffmpegPath"`
	FFmpegVersion string `json:"ffmpegVersion"`
	FFmpegFound   bool   `json:"ffmpegFound"`
	NodeVersion   string `json:"nodeVersion"`
	AppVersion    string `json:"appVersion"`
	TestOutput    string `json:"testOutput"`
	Error         string `json:"error"`
}

type AboutInfo struct {
	AppVersion    string `json:"appVersion"`
	SystemVersion string `json:"systemVersion"`
	GithubRepo    string `json:"githubRepo"`
	GithubURL     string `json:"githubUrl"`
	AuthorEmail   string `json:"authorEmail"`
}

type ReleaseNote struct {
	Version     string `json:"version"`
	PublishedAt string `json:"publishedAt"`
	Notes       string `json:"notes"`
}

type ReleaseNotesPage struct {
	Items   []ReleaseNote `json:"items"`
	HasMore bool          `json:"hasMore"`
}

type UpdateInfo struct {
	HasUpdate      bool   `json:"hasUpdate"`
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	ReleaseName    string `json:"releaseName"`
	ReleaseBody    string `json:"releaseBody"`
	HTMLURL        string `json:"htmlUrl"`
	PublishedAt    string `json:"publishedAt"`
	AssetName      string `json:"assetName"`
	AssetURL       string `json:"assetUrl"`
	AssetSize      int64  `json:"assetSize"`
	AssetDigest    string `json:"assetDigest"`
	CanInstall     bool   `json:"canInstall"`
	RestartsApp    bool   `json:"restartsApp"`
}

type UpdateState struct {
	Status          string `json:"status"`
	Version         string `json:"version"`
	PreviousVersion string `json:"previousVersion"`
	Downloaded      int64  `json:"downloaded"`
	Total           int64  `json:"total"`
	BytesPerSecond  int64  `json:"bytesPerSecond"`
	Error           string `json:"error"`
}

type DepItem struct {
	Found   bool   `json:"found"`
	Version string `json:"version"`
	Path    string `json:"path"`
}

type DepStatus struct {
	YtDlp         DepItem `json:"ytdlp"`
	FFmpeg        DepItem `json:"ffmpeg"`
	JSRuntime     DepItem `json:"jsRuntime"`
	JSRuntimeName string  `json:"jsRuntimeName"`
}
