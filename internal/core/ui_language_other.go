//go:build !windows

package core

// preferredUILanguages returns nothing here, so the locale environment
// variables decide the language.
func preferredUILanguages() []string {
	return nil
}
