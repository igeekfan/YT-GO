package core

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const (
	downloadPlanPrefix = "[YT-GO-PLAN]"
	// Printed once per video before its files are fetched. The two JSON values
	// are the video and the formats that will be merged into it.
	downloadPlanTemplate = "before_dl:" + downloadPlanPrefix +
		"%(.{title,thumbnail,playlist_title,n_entries,filesize})j|%(requested_formats.:.{filesize,filesize_approx})j"
)

type plannedFormat struct {
	Filesize       float64 `json:"filesize"`
	FilesizeApprox float64 `json:"filesize_approx"`
}

// downloadPlan describes the video that yt-dlp is about to fetch.
type downloadPlan struct {
	Title         string          `json:"title"`
	Thumbnail     string          `json:"thumbnail"`
	PlaylistTitle string          `json:"playlist_title"`
	Entries       int             `json:"n_entries"`
	Filesize      float64         `json:"filesize"`
	Formats       []plannedFormat `json:"-"`
}

func parseDownloadPlan(line string) (downloadPlan, bool) {
	payload, ok := strings.CutPrefix(line, downloadPlanPrefix)
	if !ok {
		return downloadPlan{}, false
	}
	var plan downloadPlan
	decoder := json.NewDecoder(strings.NewReader(payload))
	if err := decoder.Decode(&plan); err != nil {
		return downloadPlan{}, false
	}
	rest := payload[decoder.InputOffset():]
	// A video in a single file has no list of formats.
	_ = json.Unmarshal([]byte(strings.TrimPrefix(rest, "|")), &plan.Formats)
	return plan, true
}

// taskTitle names the whole playlist when the task downloads more than one video.
func (p downloadPlan) taskTitle() string {
	if p.Entries > 1 && p.PlaylistTitle != "" {
		return p.PlaylistTitle
	}
	return p.Title
}

// exactSize returns the sum of the planned files, or 0 when a size is unknown or estimated.
func (p downloadPlan) exactSize() int64 {
	if len(p.Formats) == 0 {
		return int64(p.Filesize)
	}
	total := 0.0
	for _, format := range p.Formats {
		if format.Filesize <= 0 {
			return 0
		}
		total += format.Filesize
	}
	return int64(total)
}

type streamProgress struct {
	downloaded int64
	total      int64
	finished   bool
}

// downloadProgress adds up the files that make up one video, because yt-dlp
// reports the video and audio streams one after the other.
type downloadProgress struct {
	expected []int64
	order    []string
	streams  map[string]*streamProgress
	percent  float64
	// yt-dlp also reports a file that it finds complete, without this.
	transferred bool

	startedAt  time.Time
	startBytes int64
	speed      float64
}

type downloadProgressTotals struct {
	percent    float64
	downloaded int64
	total      int64 // 0 while the size of a file is unknown.
	speed      float64
	eta        time.Duration
}

// begin starts counting for the next video.
func (p *downloadProgress) begin(plan downloadPlan) {
	*p = downloadProgress{}
	for _, format := range plan.Formats {
		size := format.Filesize
		if size <= 0 {
			size = format.FilesizeApprox
		}
		p.expected = append(p.expected, int64(size))
	}
}

// foundExisting reports whether path was complete before yt-dlp started. Streams
// left by an interrupted download do not count, because those still get merged.
func (p *downloadProgress) foundExisting(path string) bool {
	return !p.transferred && (len(p.order) == 0 || filepath.Clean(p.order[0]) == filepath.Clean(path))
}

func (p *downloadProgress) update(progress structuredProgressUpdate, now time.Time) downloadProgressTotals {
	stream := p.streams[progress.Filename]
	if stream == nil {
		stream = &streamProgress{}
		if p.streams == nil {
			p.streams = make(map[string]*streamProgress)
		}
		p.streams[progress.Filename] = stream
		p.order = append(p.order, progress.Filename)
	}
	stream.downloaded = max(stream.downloaded, progress.DownloadedBytes)
	stream.total = progress.TotalBytes
	p.transferred = p.transferred || progress.Status != "finished"
	if progress.Status == "finished" {
		stream.finished = true
		stream.total = max(stream.total, stream.downloaded)
	}

	totals := downloadProgressTotals{}
	count := max(len(p.expected), len(p.order))
	known, fractions := true, 0.0
	for index := range count {
		size := int64(0)
		if index < len(p.expected) {
			size = p.expected[index]
		}
		if index < len(p.order) {
			current := p.streams[p.order[index]]
			totals.downloaded += current.downloaded
			if current.total > 0 {
				size = current.total
			}
			switch {
			case current.finished:
				fractions++
			case size > 0:
				fractions += min(1, float64(current.downloaded)/float64(size))
			}
		}
		known = known && size > 0
		totals.total += size
	}
	percent := fractions / float64(count) * 100
	if known {
		percent = min(100, float64(totals.downloaded)/float64(totals.total)*100)
	} else {
		totals.total = 0
	}
	// An estimate that is replaced by the real size must not move the bar back.
	p.percent = max(p.percent, percent)
	totals.percent = p.percent

	if p.startedAt.IsZero() {
		p.startedAt, p.startBytes = now, totals.downloaded
	}
	if progress.Speed > 0 {
		p.speed = progress.Speed
	} else if elapsed := now.Sub(p.startedAt).Seconds(); p.speed == 0 && elapsed > 0 {
		p.speed = float64(totals.downloaded-p.startBytes) / elapsed
	}
	totals.speed = p.speed
	if p.speed > 0 && totals.total > totals.downloaded {
		totals.eta = time.Duration(float64(totals.total-totals.downloaded) / p.speed * float64(time.Second))
	}
	return totals
}

var separateStreamRe = regexp.MustCompile(`^(.+)\.f[^.]+\.[^.]+$`)

// removePartialFiles deletes what a cancelled download left behind. It touches
// only the names that yt-dlp reported for this download.
func (p *downloadProgress) removePartialFiles(outputDir string) error {
	var firstErr error
	remove := func(path string) {
		if err := os.Remove(path); err != nil && !os.IsNotExist(err) && firstErr == nil {
			firstErr = err
		}
	}
	for _, name := range p.order {
		if name == "" {
			continue
		}
		if !filepath.IsAbs(name) {
			name = filepath.Join(outputDir, name)
		}
		remove(name + ".part")
		remove(name + ".ytdl")
		base := filepath.Base(name)
		leftovers := []string{base + ".part-Frag"}
		if match := separateStreamRe.FindStringSubmatch(base); len(p.expected) > 1 && match != nil {
			remove(name)
			// FFmpeg writes the merged video to this name first.
			leftovers = append(leftovers, match[1]+".temp.")
		}
		entries, err := os.ReadDir(filepath.Dir(name))
		if err != nil {
			continue
		}
		for _, entry := range entries {
			for _, prefix := range leftovers {
				if entry.Type().IsRegular() && strings.HasPrefix(entry.Name(), prefix) {
					remove(filepath.Join(filepath.Dir(name), entry.Name()))
				}
			}
		}
	}
	return firstErr
}
