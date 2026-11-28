// Altitude Dev: Danny's developer console for Altitude Casino.
// It serves the console page (dev.html, built in from src/dev.html by build.py) on this computer only, and opens it
// in Edge or Chrome as its own app window. The page signs in to the casino server with the developer key.
package main

import (
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

//go:embed dev.html
var page []byte

func main() {
	// A fixed address, so the window remembers the key between runs (browsers keep saved data per address).
	ln, err := net.Listen("tcp", "127.0.0.1:47811")
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			fmt.Println("could not start:", err)
			os.Exit(1)
		}
	}
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(page)
	})
	go http.Serve(ln, nil)
	url := "http://" + ln.Addr().String() + "/"
	if !openWindow(url) {
		// no Edge or Chrome: use the default browser and keep serving until this program is closed
		openDefault(url)
		select {}
	}
}

func dataDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base, _ = os.UserConfigDir()
	}
	d := filepath.Join(base, "AltitudeDev")
	os.MkdirAll(d, 0o755)
	return d
}

// openWindow starts Edge or Chrome in "app" mode with a private profile. When the window closes, the program ends.
func openWindow(url string) bool {
	args := []string{"--app=" + url, "--user-data-dir=" + filepath.Join(dataDir(), "window"), "--window-size=1440,900",
		"--no-first-run", "--no-default-browser-check", "--disable-features=Translate,msEdgeSidebarV2"}
	for _, b := range browsers() {
		if _, err := os.Stat(b); err != nil {
			continue
		}
		cmd := exec.Command(b, args...)
		if err := cmd.Start(); err != nil {
			continue
		}
		t := time.Now()
		cmd.Wait()
		if time.Since(t) < 5*time.Second { // the browser handed the window to one already running: stay up a while
			time.Sleep(12 * time.Hour)
		}
		return true
	}
	return false
}

func openDefault(url string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
}

func browsers() []string {
	switch runtime.GOOS {
	case "windows":
		var out []string
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")} {
			if base == "" {
				continue
			}
			out = append(out, filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(base, `Google\Chrome\Application\chrome.exe`))
		}
		return out
	case "darwin":
		return []string{"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"}
	default:
		return []string{"/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"}
	}
}
