package core

import "golang.org/x/sys/windows"

// systemDownloadsDir follows a Downloads folder that was moved to another drive.
func systemDownloadsDir() string {
	dir, err := windows.KnownFolderPath(windows.FOLDERID_Downloads, windows.KF_FLAG_DEFAULT)
	if err != nil {
		return ""
	}
	return dir
}
