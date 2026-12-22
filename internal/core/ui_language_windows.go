//go:build windows

package core

import "golang.org/x/sys/windows"

// preferredUILanguages returns the user's Windows display languages, such as
// "zh-CN", with the preferred one first.
func preferredUILanguages() []string {
	languages, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME)
	if err != nil {
		return nil
	}
	return languages
}
