package desktop

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestWindowStoreKeepsLastState(t *testing.T) {
	path := filepath.Join(t.TempDir(), "YT-GO", "window.json")
	store := loadWindowStore(path)
	if got := store.State(); got != (WindowState{Width: defaultWindowWidth, Height: defaultWindowHeight}) {
		t.Fatalf("first run state = %+v", got)
	}

	store.remember(WindowState{Width: 1300, Height: 820})
	want := WindowState{Width: 1300, Height: 820, Maximised: true}
	store.remember(want)
	store.remember(WindowState{})
	store.Flush()

	if got := loadWindowStore(path).State(); got != want {
		t.Fatalf("restored state = %+v, want %+v", got, want)
	}
}

func TestWindowStoreKnowsAChosenSize(t *testing.T) {
	for content, want := range map[string]bool{
		"":                            false,
		`{"width":1100,"height":760}`: false,
		`{"width":1300,"height":820}`: true,
		`{"width":1100,"height":760,"maximised":true}`: true,
	} {
		path := filepath.Join(t.TempDir(), "window.json")
		if err := os.WriteFile(path, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
		if got := loadWindowStore(path).chosen; got != want {
			t.Errorf("content %q: chosen = %v, want %v", content, got, want)
		}
	}
}

func TestDefaultSizeFor(t *testing.T) {
	for _, test := range []struct{ screenWidth, screenHeight, width, height int }{
		{1366, 728, 1100, 691},
		{1536, 824, 1152, 760},
		{1920, 1040, 1440, 884},
		{2560, 1400, 1680, 1080},
		{3840, 2120, 1680, 1080},
		{1024, 560, 972, 532},
		{500, 400, MinWindowWidth, MinWindowHeight},
	} {
		width, height := defaultSizeFor(application.Rect{Width: test.screenWidth, Height: test.screenHeight})
		if width != test.width || height != test.height {
			t.Errorf("screen %dx%d: got %dx%d, want %dx%d", test.screenWidth, test.screenHeight, width, height, test.width, test.height)
		}
	}
}

func TestWindowStoreIgnoresUnusableFile(t *testing.T) {
	for _, content := range []string{"", "{", `{"width":10,"height":10}`, `{"width":99999,"height":700}`} {
		path := filepath.Join(t.TempDir(), "window.json")
		if err := os.WriteFile(path, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
		if got := loadWindowStore(path).State(); got.Width != defaultWindowWidth || got.Height != defaultWindowHeight {
			t.Errorf("content %q gave %+v", content, got)
		}
	}
}
