// Altitude Casino desktop launcher.
// Serves the embedded game on 127.0.0.1, opens it in a chromeless app window
// (Microsoft Edge or Google Chrome), keeps the save file in the user's config
// folder, and exits when the window is closed.
package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

//go:embed casino.html
var page []byte

// The game's pictures (build.py): served at /pack/ so an update only has to download the page.
//
//go:embed pack
var pack embed.FS

//go:embed favicon.png
var favicon []byte

//go:embed launcher.html
var launcherPage []byte

const (
	appName     = "AltitudeCasino"
	defaultPort = 47321
	hello       = "altitude-casino"
)

var (
	mu         sync.Mutex
	lastPing   time.Time
	byeAt      time.Time
	dataDir    string
	logger     *log.Logger
	server     *http.Server
	restarting bool
)

func main() {
	noWindow := flag.Bool("no-window", false, "serve only, do not open a window (testing)")
	port := flag.Int("port", defaultPort, "local port")
	dir := flag.String("data", "", "save folder (default: user config dir)")
	upURL := flag.String("update-url", defaultManifestURL, "release manifest URL")
	noUpdate := flag.Bool("no-update", false, "never check for updates")
	flag.BoolVar(&allowLocal, "allow-local-updates", false, "tests: accept an update server on 127.0.0.1")
	flag.BoolVar(&exeSwap, "swap-exe", runtime.GOOS == "windows", "replace this program when a new launcher is released")
	showVer := flag.Bool("version", false, "print version and exit")
	flag.Parse()
	if *showVer {
		fmt.Printf("Altitude Casino %s (launcher %s)\n", version, launcherVersion)
		return
	}
	manifestURL = *upURL
	if self, err := os.Executable(); err == nil {
		if r, err := filepath.EvalSymlinks(self); err == nil {
			self = r
		}
		exePath = self
	}

	dataDir = *dir
	if dataDir == "" {
		base, err := os.UserConfigDir()
		if err != nil {
			base = os.TempDir()
		}
		dataDir = filepath.Join(base, appName)
	}
	_ = os.MkdirAll(dataDir, 0o755)
	loadSettings()
	lf, _ := os.OpenFile(filepath.Join(dataDir, "launcher.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if lf != nil {
		logger = log.New(lf, "", log.LstdFlags)
	} else {
		logger = log.New(io.Discard, "", 0)
	}

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		// Already running? Then just open another window onto it.
		if isOurs(*port) {
			logger.Printf("already running on %d; opening window", *port)
			if !*noWindow {
				openWindow(fmt.Sprintf("http://127.0.0.1:%d/launcher", *port))
			}
			return
		}
		ln, err = net.Listen("tcp", "127.0.0.1:0") // someone else owns the port: pick any free one
		if err != nil {
			logger.Fatalf("listen: %v", err)
		}
	}
	url := fmt.Sprintf("http://%s/", ln.Addr().String())
	_, servedVer = currentPage()
	logger.Printf("Altitude Casino %s, launcher %s; serving %s, saves in %s", servedVer, launcherVersion, url, dataDir)

	mux := http.NewServeMux()
	mux.HandleFunc("/", servePage)
	mux.HandleFunc("/launcher", serveLauncher)
	mux.HandleFunc("/pack/", func(w http.ResponseWriter, r *http.Request) { // names carry a fingerprint, so a copy never goes stale
		b, err := pack.ReadFile(strings.TrimPrefix(r.URL.Path, "/"))
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/webp")
		w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
		_, _ = w.Write(b)
	})
	mux.HandleFunc("/api/restart", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		w.WriteHeader(http.StatusAccepted)
		go restartSelf()
	})
	mux.HandleFunc("/api/openfolder", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		openFolder(dataDir)
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/favicon.ico", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "max-age=86400")
		w.Write(favicon)
	})
	mux.HandleFunc("/api/hello", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, hello) })
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		lastPing, byeAt = time.Now(), time.Time{}
		mu.Unlock()
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/api/save", saveHandler)
	registerUpdateAPI(mux)
	mux.HandleFunc("/api/bye", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		byeAt = time.Now()
		mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
		logger.Print("quit requested")
		go func() { time.Sleep(700 * time.Millisecond); os.Exit(0) }()
	})

	started := time.Now()
	go watchdog(started)
	if !*noUpdate {
		go updateLoop()
	} else {
		setState(func(s *updateState) { s.State = "off" })
	}
	if !*noWindow {
		go func() {
			time.Sleep(150 * time.Millisecond)
			openWindow(url + "launcher")
		}()
	}
	server = &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	logger.Print(server.Serve(ln))
	if restarting {
		select {} // restartSelf exits the process
	}
}

// The page pings every 4 s. A browser throttles a minimised window's timers to
// about once a minute, so allow a generous gap before deciding the window is gone.
func watchdog(started time.Time) {
	for range time.Tick(2 * time.Second) {
		mu.Lock()
		lp, bye := lastPing, byeAt
		mu.Unlock()
		switch {
		case !bye.IsZero() && time.Since(bye) > 4*time.Second:
			logger.Print("window closed; exiting")
			os.Exit(0)
		case lp.IsZero() && time.Since(started) > 3*time.Minute:
			logger.Print("no window ever connected; exiting")
			os.Exit(0)
		case !lp.IsZero() && time.Since(lp) > 150*time.Second:
			logger.Print("no heartbeat; exiting")
			os.Exit(0)
		}
	}
}

func isOurs(port int) bool {
	c := http.Client{Timeout: 800 * time.Millisecond}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/api/hello", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 64))
	return string(b) == hello
}

func savePath() string { return filepath.Join(dataDir, "save.json") }

func loadSave() []byte {
	for _, p := range []string{savePath(), savePath() + ".bak"} {
		b, err := os.ReadFile(p)
		if err == nil && json.Valid(b) && len(b) > 0 && b[0] == '{' {
			return b
		}
	}
	return []byte("{}")
}

func servePage(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" && r.URL.Path != "/index.html" {
		http.NotFound(w, r)
		return
	}
	mu.Lock()
	lastPing, byeAt = time.Now(), time.Time{}
	mu.Unlock()
	body, ver := currentPage()
	upMu.Lock()
	servedVer = ver
	if !newer(up.Available, ver) { // this page load already shows the newest content
		up.ContentReady = false
	}
	upMu.Unlock()
	save := loadSave()
	// JSON is valid JS; escape "</" so the save can never close the script tag.
	save = bytes.ReplaceAll(save, []byte("</"), []byte(`<\/`))
	app, _ := json.Marshal(map[string]string{"version": ver, "launcher": launcherVersion})
	inject := append(append([]byte("<head>\n<script>window.__SAVE="), save...), []byte(";window.__APP="+string(app)+";</script>")...)
	out := bytes.Replace(body, []byte("<head>"), inject, 1)
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("Content-Security-Policy", "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' ws: wss:")
	w.Write(out)
}

// The launcher window: library, downloads and settings. It starts the game by opening "/".
func serveLauncher(w http.ResponseWriter, r *http.Request) {
	mu.Lock()
	lastPing, byeAt = time.Now(), time.Time{}
	mu.Unlock()
	app, _ := json.Marshal(map[string]string{"version": installedVersion(), "launcher": launcherVersion})
	out := bytes.Replace(launcherPage, []byte("<head>"), []byte("<head>\n<script>window.__APP="+string(app)+";</script>"), 1)
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("Content-Security-Policy", "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self'")
	w.Write(out)
}

// restartSelf starts this program again (a freshly swapped-in launcher) and exits.
func restartSelf() {
	time.Sleep(400 * time.Millisecond)
	logger.Print("restarting launcher")
	restarting = true
	if server != nil {
		server.Close() // free the port for the new copy
	}
	cmd := exec.Command(exePath, os.Args[1:]...)
	if err := cmd.Start(); err != nil {
		logger.Printf("restart failed: %v", err)
	}
	time.Sleep(200 * time.Millisecond)
	os.Exit(0)
}

func openFolder(dir string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("explorer", dir)
	case "darwin":
		cmd = exec.Command("open", dir)
	default:
		cmd = exec.Command("xdg-open", dir)
	}
	_ = cmd.Start()
}

func saveHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet { // the launcher reads it to show your profile
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		mu.Lock()
		b := loadSave()
		mu.Unlock()
		w.Write(b)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 4<<20))
	if err != nil || !json.Valid(b) || len(b) == 0 || b[0] != '{' {
		http.Error(w, "bad save", http.StatusBadRequest)
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if old, err := os.ReadFile(savePath()); err == nil && json.Valid(old) {
		_ = os.WriteFile(savePath()+".bak", old, 0o644)
	}
	tmp := savePath() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err == nil {
		_ = os.Rename(tmp, savePath())
	}
	w.WriteHeader(http.StatusNoContent)
}

// openWindow starts Edge or Chrome in "app" mode: its own window with no tabs,
// address bar or menus, using a private profile so it never mixes with your browsing.
func openWindow(url string) {
	profile := filepath.Join(dataDir, "window")
	args := []string{
		"--app=" + url,
		"--user-data-dir=" + profile,
		"--start-maximized",
		"--window-size=1440,900",
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-features=Translate,msEdgeSidebarV2,msUndersideButton",
		"--autoplay-policy=no-user-gesture-required",
		"--disable-pinch",
		"--overscroll-history-navigation=0",
	}
	for _, b := range browsers() {
		if _, err := os.Stat(b); err == nil {
			cmd := exec.Command(b, args...)
			if err := cmd.Start(); err == nil {
				logger.Printf("window: %s", b)
				go func() {
					t := time.Now()
					cmd.Wait()
					// If the browser process itself ran for a while, its exit means the window closed.
					if time.Since(t) > 5*time.Second {
						logger.Print("window process ended; exiting")
						time.Sleep(1500 * time.Millisecond) // let a final save land
						os.Exit(0)
					}
				}()
				return
			}
		}
	}
	logger.Print("no Edge/Chrome found; using default browser")
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func browsers() []string {
	env := func(k string) string { return os.Getenv(k) }
	switch runtime.GOOS {
	case "windows":
		var out []string
		for _, base := range []string{env("ProgramFiles(x86)"), env("ProgramFiles"), env("LocalAppData")} {
			if base == "" {
				continue
			}
			out = append(out,
				filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`),
				filepath.Join(base, `Google\Chrome\Application\chrome.exe`),
				filepath.Join(base, `BraveSoftware\Brave-Browser\Application\brave.exe`))
		}
		return out
	case "darwin":
		return []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
		}
	default:
		return []string{"/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"}
	}
}
