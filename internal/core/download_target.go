package core

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// maxDuplicateNames bounds the search for a free file name.
const maxDuplicateNames = 100

// lockDownloadTarget keeps two downloads of the same link into the same folder
// from writing the same files at once.
func (s *Service) lockDownloadTarget(ctx context.Context, req DownloadRequest) (func(), error) {
	key := filepath.Clean(req.OutputDir) + "\x00" + req.URL
	for {
		s.targetMu.Lock()
		held, busy := s.targets[key]
		if !busy {
			released := make(chan struct{})
			s.targets[key] = released
			s.targetMu.Unlock()
			return func() {
				s.targetMu.Lock()
				delete(s.targets, key)
				s.targetMu.Unlock()
				close(released)
			}, nil
		}
		s.targetMu.Unlock()
		select {
		case <-held:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
}

// isSameDownload reports whether a file that was already there is what the task
// asked for. yt-dlp compares only names, so the file can be another quality or
// another video with the same title.
func (s *Service) isSameDownload(taskID string, req DownloadRequest, plan downloadPlan, path string) bool {
	info, err := os.Stat(path)
	if err != nil {
		return true
	}
	if size := plan.exactSize(); size > 0 && !requiresAudioExtraction(req.Quality) {
		difference := max(info.Size()-size, size-info.Size())
		return difference <= max(size/20, 64<<10)
	}
	sourceURL := downloadHistoryURL(req.URL)
	otherOwner := false
	s.mu.RLock()
	defer s.mu.RUnlock()
	for id, task := range s.downloads {
		if id == taskID || task.Status != "completed" || task.OutputPath == "" {
			continue
		}
		other, err := os.Stat(task.OutputPath)
		if err != nil || !os.SameFile(info, other) {
			continue
		}
		if task.URL == sourceURL && task.Quality == req.Quality {
			return true
		}
		otherOwner = true
	}
	// Without a record of the file, keep it as yt-dlp would.
	return !otherOwner
}

// nextFilenameTemplate adds " (2)", " (3)" and so on to the file name, using the
// first number that is free or already holds this same download.
func (s *Service) nextFilenameTemplate(taskID string, req DownloadRequest, plan downloadPlan, template, path string) string {
	const extension = ".%(ext)s"
	stem, hasExtension := strings.CutSuffix(template, extension)
	pathExtension := ""
	if hasExtension {
		pathExtension = filepath.Ext(path)
	}
	pathStem := strings.TrimSuffix(path, pathExtension)
	number := 2
	for ; number < maxDuplicateNames; number++ {
		candidate := fmt.Sprintf("%s (%d)%s", pathStem, number, pathExtension)
		if _, err := os.Stat(candidate); err != nil || s.isSameDownload(taskID, req, plan, candidate) {
			break
		}
	}
	name := fmt.Sprintf("%s (%d)", stem, number)
	if hasExtension {
		name += extension
	}
	return name
}
