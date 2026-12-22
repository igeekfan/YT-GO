package desktop

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"YT-GO/internal/core"

	"golang.org/x/sys/windows"
)

const (
	shellExecuteNoCloseProcess = 0x00000040
	shellExecuteNoAsync        = 0x00000100
	shellExecuteNoUI           = 0x00000400
)

var shellExecuteEx = windows.NewLazySystemDLL("shell32.dll").NewProc("ShellExecuteExW")

type shellExecuteInfo struct {
	size       uint32
	mask       uint32
	window     windows.Handle
	verb       *uint16
	file       *uint16
	parameters *uint16
	directory  *uint16
	show       int32
	instance   windows.Handle
	idList     unsafe.Pointer
	class      *uint16
	classKey   windows.Handle
	hotKey     uint32
	icon       windows.Handle
	process    windows.Handle
}

const (
	updateHelperFlag = "--update-helper"

	// ServiceShutdown may take 20 seconds.
	appExitTimeout   = time.Minute
	installerTimeout = 10 * time.Minute
)

// applyUpdate puts the new version in place and starts a helper that opens it
// once this process has closed. The installer waits for this process as well.
func (a *App) applyUpdate(update core.DownloadedUpdate) error {
	executable, err := os.Executable()
	if err != nil {
		return a.updateError("update.open_failed", err)
	}
	helper, err := prepareUpdateHelper(executable, update)
	if err != nil {
		return a.updateError("update.open_failed", err)
	}
	pendingPath := a.service.PendingUpdatePath()
	if err := core.WritePendingUpdate(pendingPath, core.PendingUpdate{Version: update.Version, From: a.service.GetCurrentVersion()}); err != nil {
		return a.updateError("update.open_failed", err)
	}

	if strings.EqualFold(filepath.Ext(update.Path), ".zip") {
		restore, err := core.ReplaceExecutable(update.Path, executable)
		if err == nil {
			if err = startUpdateHelper(helper, updateHelperPlan{Executable: executable, Pending: pendingPath, Version: update.Version}); err != nil {
				err = errors.Join(err, restore())
			}
		}
		if err != nil {
			_ = os.Remove(pendingPath)
			return a.updateError("update.replace_failed", err)
		}
		return nil
	}

	if !strings.EqualFold(filepath.Base(executable), "YT-GO.exe") {
		_ = os.Remove(pendingPath)
		return errors.New(a.updateText("update.windows_executable_name"))
	}
	// Ask for administrator approval while this window is still open, so the
	// prompt appears in front and a refusal leaves the app running.
	window := windows.Handle(uintptr(a.window.NativeWindow()))
	installer, err := runUpdateInstaller(window, update.Path, filepath.Dir(executable), os.Getpid())
	if err != nil {
		_ = os.Remove(pendingPath)
		if errors.Is(err, windows.ERROR_CANCELLED) {
			return errors.New(a.updateText("update.elevation_cancelled"))
		}
		return a.updateError("update.open_failed", err)
	}
	defer windows.CloseHandle(installer)
	plan := updateHelperPlan{Installer: installer, Executable: executable, Pending: pendingPath, Version: update.Version}
	if err := startUpdateHelper(helper, plan); err != nil {
		// The installer is already waiting for this process, so close anyway.
		// The user then has to open the new version by hand.
		log.Printf("start update helper: %v", err)
	}
	return nil
}

func (a *App) updateError(key string, err error) error {
	return fmt.Errorf("%s: %w", a.updateText(key), err)
}

// updateHelperPlan tells the helper what to wait for and what to start. The
// handles are inherited, so they stay valid after this process has closed.
type updateHelperPlan struct {
	Parent     windows.Handle `json:"parent"`
	Installer  windows.Handle `json:"installer"`
	Executable string         `json:"executable"`
	Pending    string         `json:"pending"`
	Version    string         `json:"version"`
}

// prepareUpdateHelper copies this program next to the download. The helper runs
// from the copy because a program file that is running cannot be overwritten.
func prepareUpdateHelper(executable string, update core.DownloadedUpdate) (string, error) {
	helper := filepath.Join(filepath.Dir(update.Path), "YT-GO-update-helper.exe")
	return helper, copyExecutable(executable, helper)
}

func startUpdateHelper(helper string, plan updateHelperPlan) error {
	parent, err := windows.OpenProcess(windows.SYNCHRONIZE, true, uint32(os.Getpid()))
	if err != nil {
		return err
	}
	defer windows.CloseHandle(parent)
	plan.Parent = parent
	inherited := []syscall.Handle{syscall.Handle(parent)}
	if plan.Installer != 0 {
		if err := windows.SetHandleInformation(plan.Installer, windows.HANDLE_FLAG_INHERIT, windows.HANDLE_FLAG_INHERIT); err != nil {
			return err
		}
		inherited = append(inherited, syscall.Handle(plan.Installer))
	}
	data, err := json.Marshal(plan)
	if err != nil {
		return err
	}
	cmd := exec.Command(helper, updateHelperFlag, string(data))
	cmd.Dir = filepath.Dir(helper)
	cmd.SysProcAttr = &syscall.SysProcAttr{
		HideWindow:                 true,
		CreationFlags:              windows.CREATE_NEW_PROCESS_GROUP | windows.DETACHED_PROCESS,
		AdditionalInheritedHandles: inherited,
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	return cmd.Process.Release()
}

func copyExecutable(source, destination string) error {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(destination)
	if err != nil {
		return err
	}
	defer out.Close()
	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Close()
}

// RunUpdateHelper does the helper's work when this process was started as one,
// and reports whether it was. Call it before creating the application.
func RunUpdateHelper() bool {
	if len(os.Args) != 3 || os.Args[1] != updateHelperFlag {
		return false
	}
	var plan updateHelperPlan
	if err := json.Unmarshal([]byte(os.Args[2]), &plan); err != nil {
		log.Printf("read update plan: %v", err)
		return true
	}
	if err := plan.run(); err != nil {
		log.Printf("update helper: %v", err)
	}
	return true
}

func (p updateHelperPlan) run() error {
	if err := waitForProcess(p.Parent, appExitTimeout); err != nil {
		return fmt.Errorf("wait for YT-GO to close: %w", err)
	}
	if p.Installer != 0 {
		if err := waitForProcess(p.Installer, installerTimeout); err != nil {
			return fmt.Errorf("wait for the installer: %w", err)
		}
		var exitCode uint32
		if err := windows.GetExitCodeProcess(p.Installer, &exitCode); err != nil {
			log.Printf("read installer result: %v", err)
		} else if exitCode != 0 {
			_ = core.WritePendingUpdate(p.Pending, core.PendingUpdate{Version: p.Version, ExitCode: exitCode})
		}
	}
	// This process is not elevated, so the new version is not either.
	cmd := exec.Command(p.Executable)
	cmd.Dir = filepath.Dir(p.Executable)
	return cmd.Start()
}

func waitForProcess(process windows.Handle, timeout time.Duration) error {
	event, err := windows.WaitForSingleObject(process, uint32(timeout.Milliseconds()))
	if err != nil {
		return err
	}
	if event != windows.WAIT_OBJECT_0 {
		return errors.New("timed out")
	}
	return nil
}

// runUpdateInstaller starts the installer silently as administrator and returns
// its process.
func runUpdateInstaller(window windows.Handle, updatePath, installDir string, pid int) (windows.Handle, error) {
	file, err := windows.UTF16PtrFromString(updatePath)
	if err != nil {
		return 0, err
	}
	parameters, err := windows.UTF16PtrFromString(fmt.Sprintf("/S /UPDATEPID=%d /D=%s", pid, installDir))
	if err != nil {
		return 0, err
	}
	verb, _ := windows.UTF16PtrFromString("runas")

	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil && err != syscall.Errno(windows.S_FALSE) {
		return 0, err
	}
	defer windows.CoUninitialize()

	info := shellExecuteInfo{
		mask:       shellExecuteNoCloseProcess | shellExecuteNoAsync | shellExecuteNoUI,
		window:     window,
		verb:       verb,
		file:       file,
		parameters: parameters,
		show:       windows.SW_SHOWNORMAL,
	}
	info.size = uint32(unsafe.Sizeof(info))
	if started, _, err := shellExecuteEx.Call(uintptr(unsafe.Pointer(&info))); started == 0 {
		return 0, err
	}
	return info.process, nil
}
