package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

// A normal user profile preserves the system's screen-share permission UI.
// Reuse an installed browser instead of distributing its engine.
func launch(program string, args ...string) bool {
	cmd := exec.Command(program, args...)
	if cmd.Start() != nil {
		return false
	}
	go cmd.Wait()
	return true
}

func openDesktop(url string) bool {
	var candidates []string
	switch runtime.GOOS {
	case "darwin":
		home, _ := os.UserHomeDir()
		for _, apps := range []string{"/Applications", filepath.Join(home, "Applications")} {
			for _, name := range []string{"Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"} {
				candidates = append(candidates, filepath.Join(apps, name+".app", "Contents", "MacOS", name))
			}
		}
	case "windows":
		for _, key := range []string{"ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"} {
			dir := os.Getenv(key)
			if !filepath.IsAbs(dir) {
				continue
			}
			candidates = append(candidates, filepath.Join(dir, "Microsoft", "Edge", "Application", "msedge.exe"), filepath.Join(dir, "Google", "Chrome", "Application", "chrome.exe"))
		}
	default:
		candidates = []string{"google-chrome-stable", "google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"}
	}
	for _, browser := range candidates {
		if launch(browser, "--app="+url, "--window-size=1470,922") {
			return true
		}
	}
	switch runtime.GOOS {
	case "darwin":
		return launch("/usr/bin/open", url)
	case "windows":
		return launch("rundll32.exe", "url.dll,FileProtocolHandler", url)
	default:
		return launch("xdg-open", url)
	}
}
