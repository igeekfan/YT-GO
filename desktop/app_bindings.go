package desktop

import (
	"encoding/json"
	"time"

	"YT-GO/internal/core"
)

func toCoreSettings(in Settings) core.Settings {
	return core.Settings(in)
}

func fromCoreSettings(in core.Settings) Settings {
	return Settings(in)
}

func fromCoreYtDlpStatus(in core.YtDlpStatus) YtDlpStatus {
	return YtDlpStatus(in)
}

func toCoreSubtitleLangs(in []SubtitleLang) []core.SubtitleLang {
	out := make([]core.SubtitleLang, 0, len(in))
	for _, item := range in {
		out = append(out, core.SubtitleLang(item))
	}
	return out
}

func fromCoreSubtitleLangs(in []core.SubtitleLang) []SubtitleLang {
	out := make([]SubtitleLang, 0, len(in))
	for _, item := range in {
		out = append(out, SubtitleLang(item))
	}
	return out
}

func toCoreVideoInfo(in *VideoInfo) *core.VideoInfo {
	if in == nil {
		return nil
	}
	return &core.VideoInfo{URL: in.URL, ID: in.ID, Title: in.Title, Thumbnail: in.Thumbnail, Duration: in.Duration, Uploader: in.Uploader, Platform: in.Platform, Subtitles: toCoreSubtitleLangs(in.Subtitles)}
}

func fromCoreVideoInfo(in core.VideoInfo) VideoInfo {
	return VideoInfo{URL: in.URL, ID: in.ID, Title: in.Title, Thumbnail: in.Thumbnail, Duration: in.Duration, Uploader: in.Uploader, Platform: in.Platform, Subtitles: fromCoreSubtitleLangs(in.Subtitles)}
}

func fromCorePlaylistInfo(in core.PlaylistInfo) PlaylistInfo {
	videos := make([]VideoInfo, 0, len(in.Videos))
	for _, item := range in.Videos {
		videos = append(videos, fromCoreVideoInfo(item))
	}
	return PlaylistInfo{URL: in.URL, Kind: in.Kind, Title: in.Title, Uploader: in.Uploader, Count: in.Count, Videos: videos, DownloadedIDs: in.DownloadedIDs}
}

func fromCoreFormatInfo(in core.FormatInfo) FormatInfo {
	formats := make([]Format, 0, len(in.Formats))
	for _, item := range in.Formats {
		formats = append(formats, Format(item))
	}
	return FormatInfo{URL: in.URL, Title: in.Title, Formats: formats}
}

func toCoreDownloadOptions(in *DownloadOptions) *core.DownloadOptions {
	if in == nil {
		return nil
	}
	options := core.DownloadOptions(*in)
	return &options
}

func toCoreDownloadRequest(in DownloadRequest) core.DownloadRequest {
	return core.DownloadRequest{URL: in.URL, OutputDir: in.OutputDir, Quality: in.Quality, VideoInfo: toCoreVideoInfo(in.VideoInfo), Options: toCoreDownloadOptions(in.Options)}
}

func fromCoreDownloadTask(in core.DownloadTask) DownloadTask {
	return DownloadTask{
		ID: in.ID, URL: in.URL, Title: in.Title, Thumbnail: in.Thumbnail, Quality: in.Quality,
		Status: in.Status, Progress: in.Progress, Speed: in.Speed, ETA: in.ETA, Size: in.Size,
		OutputPath: in.OutputPath, OutputDir: in.OutputDir, Error: in.Error, CreatedAt: in.CreatedAt,
	}
}

func fromCoreDownloadTasks(in []*core.DownloadTask) []*DownloadTask {
	out := make([]*DownloadTask, 0, len(in))
	for _, item := range in {
		if item == nil {
			out = append(out, nil)
			continue
		}
		copy := fromCoreDownloadTask(*item)
		out = append(out, &copy)
	}
	return out
}

func fromCoreLogHistory(in core.LogHistory) LogHistory {
	convert := func(lines []core.LogLine) []LogLine {
		out := make([]LogLine, len(lines))
		for i, line := range lines {
			out[i] = LogLine{TaskID: line.TaskID, Time: line.Time.Format(time.RFC3339), Line: line.Line}
		}
		return out
	}
	history := LogHistory{Console: convert(in.Console), Tasks: make(map[string][]LogLine, len(in.Tasks))}
	for id, lines := range in.Tasks {
		history.Tasks[id] = convert(lines)
	}
	return history
}

func fromCoreDiagnosticInfo(in core.DiagnosticInfo) DiagnosticInfo { return DiagnosticInfo(in) }

func fromCoreAboutInfo(in core.AboutInfo) AboutInfo { return AboutInfo(in) }

func fromCoreUpdateInfo(in core.UpdateInfo) UpdateInfo { return UpdateInfo(in) }

func fromCoreDepItem(in core.DepItem) DepItem { return DepItem(in) }

func fromCoreDepStatus(in core.DepStatus) DepStatus {
	return DepStatus{
		YtDlp:         fromCoreDepItem(in.YtDlp),
		FFmpeg:        fromCoreDepItem(in.FFmpeg),
		JSRuntime:     fromCoreDepItem(in.JSRuntime),
		JSRuntimeName: in.JSRuntimeName,
	}
}

func (a *App) GetSettings() Settings         { return fromCoreSettings(a.service.GetSettings()) }
func (a *App) IsFirstRun() bool              { return a.service.IsFirstRun() }
func (a *App) NeedsCookieConfig() bool       { return a.service.NeedsCookieConfig() }
func (a *App) SaveSettings(s Settings) error { return a.service.SaveSettings(toCoreSettings(s)) }
func (a *App) ApplySettingsPatch(patch map[string]any) (Settings, error) {
	rawPatch := make(core.SettingsPatch, len(patch))
	for key, value := range patch {
		raw, err := json.Marshal(value)
		if err != nil {
			return Settings{}, err
		}
		rawPatch[key] = raw
	}
	settings, err := a.service.ApplySettingsPatch(rawPatch)
	return fromCoreSettings(settings), err
}
func (a *App) ResetSettings() error          { return a.service.ResetSettings() }
func (a *App) GetDefaultDownloadDir() string { return a.service.GetDefaultDownloadDir() }
func (a *App) SetLang(lang string)           { a.service.SetLang(lang) }
func (a *App) GetLang() string               { return a.service.GetLang() }
func (a *App) CheckYtDlp() YtDlpStatus       { return fromCoreYtDlpStatus(a.service.CheckYtDlp()) }
func (a *App) UpdateYtDlp() (string, error)  { return a.service.UpdateYtDlp() }
func (a *App) CheckYtDlpVersion() (YtDlpVersionCheck, error) {
	result, err := a.service.CheckYtDlpVersion()
	return YtDlpVersionCheck(result), err
}
func (a *App) UpdateDeno() (string, error) { return a.service.UpdateDeno() }
func (a *App) CheckFFmpegVersion() (FFmpegVersionCheck, error) {
	result, err := a.service.CheckFFmpegVersion()
	return FFmpegVersionCheck(result), err
}
func (a *App) InstallFFmpeg() error { return a.service.InstallFFmpeg() }
func (a *App) GetFFmpegInstallState() FFmpegInstallState {
	return FFmpegInstallState(a.service.GetFFmpegInstallState())
}
func (a *App) GetVideoInfo(url string) (VideoInfo, error) {
	info, err := a.service.GetVideoInfo(url)
	return fromCoreVideoInfo(info), err
}
func (a *App) GetPlaylistInfo(url string) (PlaylistInfo, error) {
	info, err := a.service.GetPlaylistInfo(url)
	return fromCorePlaylistInfo(info), err
}
func (a *App) ScanYouTubeCollection(url string) (IncrementalPlaylistScan, error) {
	scan, err := a.service.ScanYouTubeCollection(url)
	if err != nil {
		return IncrementalPlaylistScan{}, err
	}
	videos := make([]YouTubePlaylistVideo, 0, len(scan.NewVideos))
	for _, video := range scan.NewVideos {
		videos = append(videos, YouTubePlaylistVideo(video))
	}
	return IncrementalPlaylistScan{NewVideos: videos, NewCount: scan.NewCount, Skipped: scan.Skipped, Unavailable: scan.Unavailable}, nil
}
func (a *App) QueueNewYouTubeVideos(req IncrementalDownloadRequest) (IncrementalDownloadResult, error) {
	videos := make([]core.YouTubePlaylistVideo, 0, len(req.Videos))
	for _, video := range req.Videos {
		videos = append(videos, core.YouTubePlaylistVideo(video))
	}
	result, err := a.service.QueueNewYouTubeVideos(core.IncrementalDownloadRequest{
		Videos: videos, OutputDir: req.OutputDir, Quality: req.Quality, Options: toCoreDownloadOptions(req.Options),
	})
	return IncrementalDownloadResult(result), err
}
func (a *App) GetFormats(url string) (FormatInfo, error) {
	info, err := a.service.GetFormats(url)
	return fromCoreFormatInfo(info), err
}
func (a *App) StartDownload(req DownloadRequest) (string, error) {
	return a.service.StartDownload(toCoreDownloadRequest(req))
}

func (a *App) ReviewDownloadURLs(input string) []DownloadURLReview {
	review := core.ReviewDownloadURLs(input, nil)
	result := make([]DownloadURLReview, 0, len(review))
	for _, entry := range review {
		result = append(result, DownloadURLReview(entry))
	}
	return result
}

func (a *App) RetryDownload(taskID string) (string, error) {
	return a.service.RetryDownload(taskID, nil)
}

func (a *App) GetDownloadRequest(taskID string) (DownloadRequest, error) {
	req, err := a.service.GetDownloadRequest(taskID)
	if err != nil {
		return DownloadRequest{}, err
	}
	options := DownloadOptions(*req.Options)
	return DownloadRequest{URL: req.URL, OutputDir: req.OutputDir, Quality: req.Quality, Options: &options}, nil
}

func (a *App) RetryDownloadWith(taskID string, req DownloadRequest) (string, error) {
	return a.service.RetryDownloadWith(taskID, toCoreDownloadRequest(req), nil)
}

func (a *App) CancelDownload(taskID string) error { return a.service.CancelDownload(taskID) }
func (a *App) RemoveDownload(taskID string) error { return a.service.RemoveDownload(taskID) }
func (a *App) GetDownloads() []*DownloadTask      { return fromCoreDownloadTasks(a.service.GetDownloads()) }
func (a *App) GetLogs() LogHistory                { return fromCoreLogHistory(a.service.GetLogs()) }
func (a *App) ClearLogs() error                   { return a.service.ClearLogs() }

func (a *App) ClearCompleted() { a.service.ClearCompleted() }
func (a *App) GetDiagnosticInfo() DiagnosticInfo {
	return fromCoreDiagnosticInfo(a.service.GetDiagnosticInfo())
}
func (a *App) GetAboutInfo() AboutInfo   { return fromCoreAboutInfo(a.service.GetAboutInfo()) }
func (a *App) GetCurrentVersion() string { return a.service.GetCurrentVersion() }
func (a *App) CheckForUpdate() (UpdateInfo, error) {
	info, err := a.service.CheckForUpdate()
	return fromCoreUpdateInfo(info), err
}
func (a *App) GetReleaseNotes(page int) (ReleaseNotesPage, error) {
	result, err := a.service.GetReleaseNotes(page)
	items := make([]ReleaseNote, len(result.Items))
	for i, note := range result.Items {
		items[i] = ReleaseNote(note)
	}
	return ReleaseNotesPage{Items: items, HasMore: result.HasMore}, err
}
func (a *App) StartUpdateDownload() error    { return a.service.StartUpdateDownload() }
func (a *App) CancelUpdateDownload()         { a.service.CancelUpdateDownload() }
func (a *App) GetUpdateState() UpdateState   { return UpdateState(a.service.GetUpdateState()) }
func (a *App) InstallUpdate() error          { return a.installUpdate() }
func (a *App) GetDepStatus() DepStatus       { return fromCoreDepStatus(a.service.GetDepStatus()) }
func (a *App) InstallYtDlp() (string, error) { return a.service.InstallYtDlp() }
