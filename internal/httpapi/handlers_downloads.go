package httpapi

import (
	"context"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"path/filepath"
	"strings"

	"YT-GO/internal/core"
)

func (s *Server) handleDownloads(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, s.service.GetDownloads())
	case http.MethodPost:
		var req core.DownloadRequest
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, err)
			return
		}
		id, err := s.service.StartDownloadValidated(req, s.downloadValidator(r.Context()))
		if err != nil {
			writeError(w, http.StatusBadRequest, err)
			return
		}
		writeJSON(w, http.StatusAccepted, map[string]string{"id": id})
	case http.MethodDelete:
		s.service.ClearCompleted()
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	default:
		writeMethodNotAllowed(w, http.MethodGet, http.MethodPost, http.MethodDelete)
	}
}

func (s *Server) handleDownloadReview(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeMethodNotAllowed(w, http.MethodPost)
		return
	}
	var req struct {
		Input string `json:"input"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	results := core.ReviewDownloadURLs(req.Input, func(rawURL string) (string, error) {
		return s.validateURL(r.Context(), rawURL)
	})
	writeJSON(w, http.StatusOK, results)
}

func (s *Server) downloadValidator(ctx context.Context) core.DownloadValidator {
	return func(rawURL, outputDir, filenameTemplate string) (string, string, error) {
		if _, err := s.validateStoredWebSettings(ctx); err != nil {
			return "", "", err
		}
		validatedURL, err := s.validateURL(ctx, rawURL)
		if err != nil {
			return "", "", err
		}
		outputDir, err = s.validateDownloadDestination(outputDir, filenameTemplate)
		if err != nil {
			return "", "", err
		}
		return validatedURL, outputDir, nil
	}
}

func (s *Server) validateURL(ctx context.Context, rawURL string) (string, error) {
	validatedURL, err := s.urls.validate(ctx, rawURL)
	if err != nil {
		return "", s.service.LocalizeErrorWithCause("web.url_blocked", err)
	}
	return validatedURL, nil
}

func (s *Server) validateDownloadDestination(outputDir, filenameTemplate string) (string, error) {
	if err := validateFilenameTemplate(filenameTemplate); err != nil {
		return "", err
	}
	if s.fixedDir != "" {
		outputDir = s.fixedDir
	}
	validatedDir, err := s.downloads.ensureDir(outputDir)
	if err != nil {
		return "", s.service.LocalizeErrorWithCause("web.output_dir_blocked", err)
	}
	return validatedDir, nil
}

func (s *Server) handleDownloadAction(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/downloads/")
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) == 1 {
		if r.Method != http.MethodDelete {
			writeMethodNotAllowed(w, http.MethodDelete)
			return
		}
		if err := s.service.RemoveDownload(parts[0]); err != nil {
			writeError(w, http.StatusBadRequest, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
		return
	}
	if len(parts) != 2 {
		http.NotFound(w, r)
		return
	}
	taskID := parts[0]
	action := parts[1]
	switch action {
	case "retry":
		if r.Method != http.MethodPost {
			writeMethodNotAllowed(w, http.MethodPost)
			return
		}
		id, err := s.service.RetryDownload(taskID, s.downloadValidator(r.Context()))
		if err != nil {
			writeError(w, http.StatusBadRequest, err)
			return
		}
		writeJSON(w, http.StatusAccepted, map[string]string{"id": id})
	case "request":
		// The settings of a finished task: GET reads them, POST downloads again with changed ones.
		switch r.Method {
		case http.MethodGet:
			req, err := s.service.GetDownloadRequest(taskID)
			if err != nil {
				writeError(w, http.StatusNotFound, err)
				return
			}
			writeJSON(w, http.StatusOK, req)
		case http.MethodPost:
			var req core.DownloadRequest
			if err := decodeJSON(r, &req); err != nil {
				writeError(w, http.StatusBadRequest, err)
				return
			}
			id, err := s.service.RetryDownloadWith(taskID, req, s.downloadValidator(r.Context()))
			if err != nil {
				writeError(w, http.StatusBadRequest, err)
				return
			}
			writeJSON(w, http.StatusAccepted, map[string]string{"id": id})
		default:
			writeMethodNotAllowed(w, http.MethodGet, http.MethodPost)
		}
	case "cancel":
		if r.Method != http.MethodPost {
			writeMethodNotAllowed(w, http.MethodPost)
			return
		}
		if err := s.service.CancelDownload(taskID); err != nil {
			writeError(w, http.StatusBadRequest, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "cancelled"})
	case "file":
		// Web mode: download the completed file
		if r.Method != http.MethodGet {
			writeMethodNotAllowed(w, http.MethodGet)
			return
		}
		s.serveDownloadFile(w, r, taskID)
	default:
		http.NotFound(w, r)
	}
}

// serveDownloadFile serves a completed download file for web mode.
// Validates that the file resides within the configured download directory
// to prevent path traversal attacks.
func (s *Server) serveDownloadFile(w http.ResponseWriter, r *http.Request, taskID string) {
	task, err := s.service.GetDownload(taskID)
	if err != nil {
		writeError(w, http.StatusNotFound, err)
		return
	}
	if task.OutputPath == "" {
		writeError(w, http.StatusNotFound, errors.New(s.service.Text("web.file_unavailable")))
		return
	}
	if task.Status != "completed" {
		writeError(w, http.StatusConflict, errors.New(s.service.Text("web.not_completed")))
		return
	}

	f, info, err := s.downloads.openFile(task.OutputPath)
	if err != nil {
		writeError(w, http.StatusForbidden, err)
		return
	}
	defer f.Close()

	fileName := filepath.Base(task.OutputPath)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": fileName}))
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Length", fmt.Sprintf("%d", info.Size()))
	http.ServeContent(w, r, fileName, info.ModTime(), f)
}
