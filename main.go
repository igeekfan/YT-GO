//go:build !web

package main

import (
	"embed"
	"log"
	"runtime"

	"YT-GO/desktop"
	"YT-GO/internal/platform"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/appicon.png
var icon []byte

func main() {
	if desktop.RunUpdateHelper() {
		return
	}
	platform.EnableUTF8Console()
	app := application.New(application.Options{
		Name: "YT-GO",
		Icon: icon,
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		Linux: application.LinuxOptions{ProgramName: "YT-GO"},
	})

	windowStore := desktop.NewWindowStore()
	size := windowStore.State()
	startState := application.WindowStateNormal
	if size.Maximised {
		startState = application.WindowStateMaximised
	}
	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:      "YT-GO",
		Width:      size.Width,
		Height:     size.Height,
		MinWidth:   desktop.MinWindowWidth,
		MinHeight:  desktop.MinWindowHeight,
		StartState: startState,
		// The page draws the title bar on Windows (WindowControls.tsx). Other systems keep their own.
		Frameless: runtime.GOOS == "windows",
		Windows: application.WindowsWindow{
			// Needed for the Windows 11 snap layouts on a maximise button drawn by the page.
			WebView2CompositionHosting: true,
		},
		BackgroundColour: application.NewRGB(27, 38, 54),
		URL:              "/",
	})
	windowStore.Attach(window)
	app.RegisterService(application.NewService(desktop.NewApp(app, window, windowStore, currentAppVersion())))

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
