package desktop

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

const (
	// Used until the screen is known (see defaultSizeFor).
	defaultWindowWidth  = 1100
	defaultWindowHeight = 760
	MinWindowWidth      = 560
	MinWindowHeight     = 480
	maxWindowEdge       = 10000
)

// WindowState is the window's size while it is neither maximised nor minimised,
// and whether it was last maximised.
type WindowState struct {
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	Maximised bool `json:"maximised"`
}

// WindowStore remembers the window size between runs.
type WindowStore struct {
	path string
	// chosen is false until the user has a size of their own.
	chosen bool

	mu    sync.Mutex
	state WindowState
	saved WindowState
	timer *time.Timer
}

// NewWindowStore reads the saved size, or uses the default size when there is none.
func NewWindowStore() *WindowStore {
	path := ""
	if dir, err := os.UserConfigDir(); err == nil {
		path = filepath.Join(dir, "YT-GO", "window.json")
	}
	return loadWindowStore(path)
}

func loadWindowStore(path string) *WindowStore {
	state := WindowState{Width: defaultWindowWidth, Height: defaultWindowHeight}
	chosen := false
	if data, err := os.ReadFile(path); err == nil {
		var saved WindowState
		if json.Unmarshal(data, &saved) == nil && saved.valid() {
			// Earlier versions always started at this size, so it says nothing about the user.
			chosen = saved != state
			state = saved
		}
	}
	return &WindowStore{path: path, chosen: chosen, state: state, saved: state}
}

// defaultSizeFor leaves some desktop visible around the window and keeps it readable on
// very large screens. Sizes are in scaled pixels, so display scaling is already included.
func defaultSizeFor(workArea application.Rect) (width, height int) {
	width = min(max(workArea.Width*3/4, defaultWindowWidth), 1680, workArea.Width*19/20)
	height = min(max(workArea.Height*17/20, defaultWindowHeight), 1080, workArea.Height*19/20)
	return max(width, MinWindowWidth), max(height, MinWindowHeight)
}

func (s WindowState) valid() bool {
	return s.Width >= MinWindowWidth && s.Height >= MinWindowHeight && s.Width <= maxWindowEdge && s.Height <= maxWindowEdge
}

func (s *WindowStore) State() WindowState {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.state
}

// Attach follows the window. Call it before the application runs.
func (s *WindowStore) Attach(window *application.WebviewWindow) {
	ready := false // Used only on the UI thread.
	window.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		application.InvokeSync(func() {
			if !ready {
				s.fitToScreen(window)
				ready = true
			}
		})
	})
	window.OnWindowEvent(events.Common.WindowDidResize, func(*application.WindowEvent) {
		// Listeners run concurrently, so read and record the state in one step on the UI thread.
		application.InvokeSync(func() {
			if !ready || window.IsMinimised() || window.IsFullscreen() {
				return
			}
			next := s.State()
			next.Maximised = window.IsMaximised()
			if !next.Maximised {
				next.Width, next.Height = window.Size()
			}
			s.remember(next)
		})
	})
}

// fitToScreen picks the size for a first start, and shrinks a size saved on a larger display.
func (s *WindowStore) fitToScreen(window *application.WebviewWindow) {
	if window.IsMaximised() || window.IsMinimised() || window.IsFullscreen() {
		return
	}
	screen, err := window.GetScreen()
	if err != nil || screen == nil || screen.WorkArea.Width <= 0 || screen.WorkArea.Height <= 0 {
		return
	}
	width, height := window.Size()
	fitWidth := min(width, max(MinWindowWidth, screen.WorkArea.Width))
	fitHeight := min(height, max(MinWindowHeight, screen.WorkArea.Height))
	if !s.chosen {
		fitWidth, fitHeight = defaultSizeFor(screen.WorkArea)
	}
	if fitWidth != width || fitHeight != height {
		window.SetSize(fitWidth, fitHeight)
		window.Center()
	}
}

func (s *WindowStore) remember(state WindowState) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !state.valid() || state == s.state {
		return
	}
	s.state = state
	if s.timer != nil {
		s.timer.Stop()
	}
	// Dragging a border reports many sizes, so wait for the last one.
	s.timer = time.AfterFunc(300*time.Millisecond, s.Flush)
}

// Flush writes the last size now.
func (s *WindowStore) Flush() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.path == "" || s.state == s.saved {
		return
	}
	if err := writeWindowState(s.path, s.state); err != nil {
		log.Printf("save window size: %v", err)
		return
	}
	s.saved = s.state
}

func writeWindowState(path string, state WindowState) error {
	data, err := json.Marshal(state)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	// Rename a finished file so a crash cannot leave half of one.
	temp := path + ".tmp"
	if err := os.WriteFile(temp, data, 0600); err != nil {
		return err
	}
	return os.Rename(temp, path)
}
