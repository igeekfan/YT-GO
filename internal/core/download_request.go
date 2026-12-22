package core

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"
)

const defaultDownloadFilenameTemplate = "%(title)s.%(ext)s"

type downloadMediaOptions struct {
	FilenameTemplate       string                 `json:"filenameTemplate"`
	MergeOutputFormat      string                 `json:"mergeOutputFormat"`
	VideoContainer         string                 `json:"videoContainer,omitempty"`
	SingleItem             bool                   `json:"singleItem,omitempty"`
	AudioFormat            string                 `json:"audioFormat"`
	RateLimit              string                 `json:"rateLimit"`
	SaveDescription        bool                   `json:"saveDescription"`
	SaveThumbnail          bool                   `json:"saveThumbnail"`
	EmbedChapters          bool                   `json:"embedChapters"`
	SponsorBlock           bool                   `json:"sponsorBlock"`
	Subtitles              subtitleDownloadConfig `json:"subtitles"`
	NeedsSourceCredentials bool                   `json:"needsSourceCredentials,omitempty"`
}

func downloadFilenameTemplate(settings Settings, options *DownloadOptions) string {
	if options != nil && strings.TrimSpace(options.FilenameTemplate) != "" {
		return options.FilenameTemplate
	}
	if settings.FilenameTemplate != "" {
		return settings.FilenameTemplate
	}
	return defaultDownloadFilenameTemplate
}

func resolveDownloadMediaOptions(settings Settings, req DownloadRequest) downloadMediaOptions {
	template := downloadFilenameTemplate(settings, req.Options)
	if isWechatChannelsURL(req.URL) || (req.Options != nil && strings.TrimSpace(req.Options.FilenameTemplate) != "") {
		template = strings.TrimSpace(template)
		if template == "" {
			template = defaultDownloadFilenameTemplate
		}
	}
	resolved := downloadMediaOptions{
		FilenameTemplate:       template,
		RateLimit:              settings.RateLimit,
		SaveDescription:        settings.SaveDescription,
		SaveThumbnail:          settings.SaveThumbnail,
		EmbedChapters:          settings.EmbedChapters,
		SponsorBlock:           settings.SponsorBlock,
		Subtitles:              resolveSubtitleDownloadConfig(settings, req.Options),
		NeedsSourceCredentials: downloadHistoryURL(req.URL) != req.URL,
	}
	var container, audioFormat string
	if req.Options != nil {
		container = req.Options.VideoContainer
		audioFormat = req.Options.AudioFormat
		resolved.SingleItem = req.Options.SingleItem
	}
	if requiresAudioExtraction(req.Quality) {
		resolved.AudioFormat = settings.AudioFormat
		if audioFormat != "" {
			resolved.AudioFormat = audioFormat
			if audioFormat == "default" {
				resolved.AudioFormat = ""
			}
		}
		if resolved.AudioFormat == "" && req.Quality == "audio" {
			resolved.AudioFormat = "mp3"
		}
	} else if container == "" && shouldApplyMergeOutputFormat(req.Quality) {
		resolved.MergeOutputFormat = settings.MergeOutputFormat
	} else if container != "auto" {
		resolved.VideoContainer = container
	}
	if req.Options != nil {
		if req.Options.SaveDescription != nil {
			resolved.SaveDescription = *req.Options.SaveDescription
		}
		if req.Options.SaveThumbnail != nil {
			resolved.SaveThumbnail = *req.Options.SaveThumbnail
		}
		if req.Options.EmbedChapters != nil {
			resolved.EmbedChapters = *req.Options.EmbedChapters
		}
		if req.Options.SponsorBlock != nil {
			resolved.SponsorBlock = *req.Options.SponsorBlock
		}
	}
	return resolved
}

func parseDownloadURL(rawURL string) (*url.URL, bool) {
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Hostname() == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return nil, false
	}
	return parsed, true
}

// DownloadValidator applies runtime-specific URL and destination rules to a download.
type DownloadValidator func(rawURL, outputDir, filenameTemplate string) (validatedURL, validatedDir string, err error)

// StartDownload queues a download with the effective media options resolved at submission.
func (s *Service) StartDownload(req DownloadRequest) (string, error) {
	return s.StartDownloadValidated(req, nil)
}

// StartDownloadValidated applies the same queueing rules with runtime-specific validation.
func (s *Service) StartDownloadValidated(req DownloadRequest, validate DownloadValidator) (string, error) {
	if req.Options != nil {
		if req.Options.SingleItem {
			if err := s.ValidateSingleDownloadURL(req.URL); err != nil {
				return "", err
			}
		}
		if err := validateDownloadFormats(s.i18n, req.Options.VideoContainer, req.Options.AudioFormat); err != nil {
			return "", err
		}
	}
	req.URL = extractURLFromText(req.URL)
	if req.URL == "" {
		return "", errors.New(s.i18n.T("download.url_required"))
	}
	if _, ok := parseDownloadURL(req.URL); !ok {
		return "", errors.New(s.i18n.T("download.url_invalid"))
	}
	if s.downloadDir != "" {
		req.OutputDir = s.downloadDir
	}
	if req.Quality == "" {
		req.Quality = "best"
	}

	settings := s.GetSettings()
	template := downloadFilenameTemplate(settings, req.Options)
	if req.mediaOptions != nil {
		template = req.mediaOptions.FilenameTemplate
	}
	if validate != nil {
		validatedURL, validatedDir, err := validate(req.URL, req.OutputDir, template)
		if err != nil {
			return "", err
		}
		req.URL = validatedURL
		req.OutputDir = validatedDir
	}
	if err := s.checkOutputDir(req.OutputDir); err != nil {
		return "", err
	}
	if req.mediaOptions == nil {
		opts := resolveDownloadMediaOptions(settings, req)
		req.mediaOptions = &opts
	}
	return s.enqueueDownload(req, "")
}

// RetryDownload queues a fresh attempt using the original task's saved media options.
func (s *Service) RetryDownload(taskID string, validate DownloadValidator) (string, error) {
	task, rawURL, err := s.finishedTask(taskID)
	if err != nil {
		return "", err
	}
	req := DownloadRequest{
		URL: rawURL, OutputDir: task.OutputDir, Quality: task.Quality,
		VideoInfo:    &VideoInfo{Title: task.Title, Thumbnail: task.Thumbnail},
		mediaOptions: task.mediaOptions,
	}
	return s.StartDownloadValidated(req, validate)
}

// RetryDownloadWith queues a fresh attempt with the folder, quality and options of changed.
// The link always comes from the task.
func (s *Service) RetryDownloadWith(taskID string, changed DownloadRequest, validate DownloadValidator) (string, error) {
	task, rawURL, err := s.finishedTask(taskID)
	if err != nil {
		return "", err
	}
	return s.StartDownloadValidated(DownloadRequest{
		URL: rawURL, OutputDir: changed.OutputDir, Quality: changed.Quality, Options: changed.Options,
		VideoInfo: &VideoInfo{Title: task.Title, Thumbnail: task.Thumbnail},
	}, validate)
}

// GetDownloadRequest returns the settings a task was queued with, ready to edit.
func (s *Service) GetDownloadRequest(taskID string) (DownloadRequest, error) {
	task, err := s.GetDownload(taskID)
	if err != nil {
		return DownloadRequest{}, err
	}
	req := DownloadRequest{URL: task.URL, OutputDir: task.OutputDir, Quality: task.Quality}
	if req.Quality == "" {
		req.Quality = "best"
	}
	saved := task.mediaOptions
	if saved == nil {
		resolved := resolveDownloadMediaOptions(s.GetSettings(), req)
		saved = &resolved
	}
	req.Options = saved.requestOptions(req.Quality)
	return req, nil
}

// requestOptions reverses resolveDownloadMediaOptions. A format that does not apply
// to the quality stays empty, which means the app setting.
func (o downloadMediaOptions) requestOptions(quality string) *DownloadOptions {
	options := &DownloadOptions{
		FilenameTemplate:  o.FilenameTemplate,
		SingleItem:        o.SingleItem,
		SaveDescription:   &o.SaveDescription,
		SaveThumbnail:     &o.SaveThumbnail,
		EmbedChapters:     &o.EmbedChapters,
		SponsorBlock:      &o.SponsorBlock,
		WriteSubtitles:    &o.Subtitles.WriteSubtitles,
		WriteManualSubs:   &o.Subtitles.WriteManualSubs,
		WriteAutoSubs:     &o.Subtitles.WriteAutoSubs,
		SubtitleLangs:     o.Subtitles.SubtitleLangs,
		AutoSubtitleLangs: o.Subtitles.AutoSubtitleLangs,
		EmbedSubtitles:    &o.Subtitles.EmbedSubtitles,
	}
	if requiresAudioExtraction(quality) {
		options.AudioFormat = o.AudioFormat
		if options.AudioFormat == "" {
			options.AudioFormat = "default"
		}
	} else if o.VideoContainer != "" {
		options.VideoContainer = o.VideoContainer
	} else if o.MergeOutputFormat == "" {
		options.VideoContainer = "auto"
	}
	return options
}

// finishedTask returns a task that is no longer running, and the link to download it from.
func (s *Service) finishedTask(taskID string) (*DownloadTask, string, error) {
	task, err := s.GetDownload(taskID)
	if err != nil {
		return nil, "", err
	}
	if task.Status == "pending" || task.Status == "downloading" {
		return nil, "", errors.New(s.i18n.T("download.retry_active"))
	}
	if task.sourceURL != "" {
		return task, task.sourceURL, nil
	}
	if task.mediaOptions != nil && task.mediaOptions.NeedsSourceCredentials {
		return nil, "", errors.New(s.i18n.T("download.retry_credentials"))
	}
	return task, task.URL, nil
}

// checkOutputDir creates the folder when needed and makes sure a file can be written there,
// so a download does not fail only after its data has arrived.
func (s *Service) checkOutputDir(dir string) error {
	if dir == "" {
		return nil
	}
	err := os.MkdirAll(dir, 0o755)
	if err == nil {
		var probe *os.File
		if probe, err = os.CreateTemp(dir, ".ytgo-*.tmp"); err == nil {
			_ = probe.Close()
			err = os.Remove(probe.Name())
		}
	}
	if err == nil {
		return nil
	}
	key := "hint.output.unavailable"
	if errors.Is(err, os.ErrPermission) {
		key = "hint.output.permission"
	}
	return fmt.Errorf(s.i18n.T(key), dir, err)
}
