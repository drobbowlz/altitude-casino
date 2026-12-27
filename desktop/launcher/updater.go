package main

// Auto-updater.
//
// Every release on GitHub carries a manifest.json:
//   {"version":"1.2.0","launcher_version":"1.1.0","min_launcher":"1.1.0","notes":"…",
//    "content":{"url":"…/casino.html","sha256":"…","size":123},
//    "launcher":{"url":"…/AltitudeCasino.exe","sha256":"…","size":456}}
//
// "content" is the game itself (one HTML file). It is downloaded into the save folder and
// served instead of the copy built into the .exe, so most updates need no new .exe at all.
// "launcher" is the .exe. When it changes, the new one is downloaded next to the running one,
// checked, and swapped in by renaming (Windows allows renaming a running .exe). It takes
// over the next time the casino is opened.

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Set at build time with -ldflags "-X main.version=… -X main.launcherVersion=…".
var (
	version         = "0.0.0-dev" // version of the game content built into this .exe
	launcherVersion = "0.0.0-dev" // version of this launcher program
)

const defaultManifestURL = "https://github.com/drobbowlz/altitude-casino/releases/latest/download/manifest.json"

type asset struct {
	URL    string `json:"url"`
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
}
type manifest struct {
	Version         string `json:"version"`
	LauncherVersion string `json:"launcher_version"`
	MinLauncher     string `json:"min_launcher"`
	Notes           string `json:"notes"`
	Content         asset  `json:"content"`
	Launcher        asset  `json:"launcher"`
}
type installed struct {
	Version     string `json:"version"`
	SHA256      string `json:"sha256"`
	MinLauncher string `json:"min_launcher"`
}

type updateState struct {
	State         string `json:"state"` // idle | checking | available | downloading | ready | current | error
	Running       string `json:"running"`
	Launcher      string `json:"launcher"`
	Available     string `json:"available,omitempty"`
	Notes         string `json:"notes,omitempty"`
	ContentReady  bool   `json:"content_ready"`
	LauncherReady bool   `json:"launcher_ready"`
	Error         string `json:"error,omitempty"`
	Checked       string `json:"checked,omitempty"`
	Pending       bool   `json:"pending"`                 // a newer release exists and hasn't been downloaded
	NeedLauncher  bool   `json:"need_launcher,omitempty"` // that release includes a new launcher
	Size          int64  `json:"size,omitempty"`          // bytes it will download
	Phase         string `json:"phase,omitempty"`         // what is downloading: "launcher" or "game"
	Done          int64  `json:"done"`
	Total         int64  `json:"total"`
	Auto          bool   `json:"auto"`
	Installed     string `json:"installed"` // the game version the next launch will open
}

// Launcher settings, kept in launcher.json next to the save.
type launcherSettings struct {
	AutoUpdate bool `json:"auto_update"`
}

var (
	setMu sync.Mutex
	lset  launcherSettings
)

func settingsPath() string { return filepath.Join(dataDir, "launcher.json") }
func loadSettings() {
	setMu.Lock()
	defer setMu.Unlock()
	if b, err := os.ReadFile(settingsPath()); err == nil {
		_ = json.Unmarshal(b, &lset)
	}
}
func getSettings() launcherSettings { setMu.Lock(); defer setMu.Unlock(); return lset }
func putSettings(n launcherSettings) {
	setMu.Lock()
	lset = n
	b, _ := json.MarshalIndent(lset, "", "  ")
	setMu.Unlock()
	_ = writeAtomic(settingsPath(), b)
}

// Installed updates, newest first, for the launcher's Downloads page.
type historyEntry struct {
	Version string `json:"version"`
	Notes   string `json:"notes"`
	At      string `json:"at"`
	Kind    string `json:"kind"` // "game" or "launcher"
}

func historyPath() string { return filepath.Join(dataDir, "history.json") }
func readHistory() []historyEntry {
	var h []historyEntry
	if b, err := os.ReadFile(historyPath()); err == nil {
		_ = json.Unmarshal(b, &h)
	}
	return h
}
func addHistory(e historyEntry) {
	h := append([]historyEntry{e}, readHistory()...)
	if len(h) > 40 {
		h = h[:40]
	}
	b, _ := json.MarshalIndent(h, "", "  ")
	_ = writeAtomic(historyPath(), b)
}

var (
	upMu        sync.Mutex
	up          = updateState{State: "idle"}
	manifestURL = defaultManifestURL
	allowLocal  bool // tests only: allow 127.0.0.1 update servers
	exeSwap     bool // swap the .exe (on by default on Windows)
	servedVer   string
	swappedTo   string // launcher version already downloaded and swapped in, waiting for a restart
	exePath     string // where this program lives (recorded before any swap)
)

func contentDir() string { return filepath.Join(dataDir, "content") }

// ---- version helpers ----
func parseVer(v string) [3]int {
	var out [3]int
	v = strings.TrimPrefix(strings.SplitN(v, "-", 2)[0], "v")
	for i, p := range strings.SplitN(v, ".", 3) {
		n, _ := strconv.Atoi(p)
		out[i] = n
	}
	return out
}
func newer(a, b string) bool { // a > b
	x, y := parseVer(a), parseVer(b)
	for i := 0; i < 3; i++ {
		if x[i] != y[i] {
			return x[i] > y[i]
		}
	}
	return false
}
func atLeast(a, b string) bool { return !newer(b, a) }

func sha(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }

// ---- which game content to serve ----
// The downloaded copy wins only if it is newer than the built-in one, intact, and this launcher is new enough for it.
func currentPage() ([]byte, string) {
	meta, err := os.ReadFile(filepath.Join(contentDir(), "content.json"))
	if err == nil {
		var in installed
		if json.Unmarshal(meta, &in) == nil && newer(in.Version, version) && (in.MinLauncher == "" || atLeast(launcherVersion, in.MinLauncher)) {
			if b, err := os.ReadFile(filepath.Join(contentDir(), "casino.html")); err == nil && sha(b) == in.SHA256 {
				return b, in.Version
			}
			logger.Print("downloaded content failed its check; using built-in copy")
		}
	}
	return page, version
}

// ---- network ----
func allowedHost(u *url.URL) bool {
	h := u.Hostname()
	if allowLocal && (h == "127.0.0.1" || h == "localhost") {
		return true
	}
	return u.Scheme == "https" && (h == "github.com" || strings.HasSuffix(h, ".githubusercontent.com"))
}

var client = &http.Client{
	Timeout: 10 * time.Minute,
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 5 || !allowedHost(req.URL) {
			return errors.New("redirect to an unexpected host")
		}
		return nil
	},
}

func fetch(raw string, max int64) ([]byte, error) { return fetchProgress(raw, max, nil) }

func fetchProgress(raw string, max int64, progress func(int64)) ([]byte, error) {
	u, err := url.Parse(raw)
	if err != nil || !allowedHost(u) {
		return nil, fmt.Errorf("refusing update URL %q", raw)
	}
	req, _ := http.NewRequest("GET", raw, nil)
	req.Header.Set("User-Agent", "AltitudeCasino/"+launcherVersion)
	req.Header.Set("Cache-Control", "no-cache")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("%s: HTTP %d", u.Path, resp.StatusCode)
	}
	var b []byte
	if progress == nil {
		b, err = io.ReadAll(io.LimitReader(resp.Body, max+1))
	} else {
		buf, r := make([]byte, 32<<10), io.LimitReader(resp.Body, max+1)
		for {
			n, e := r.Read(buf)
			b = append(b, buf[:n]...)
			progress(int64(len(b)))
			if e == io.EOF {
				break
			}
			if e != nil {
				return nil, e
			}
		}
	}
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > max {
		return nil, errors.New("download larger than expected")
	}
	return b, nil
}

func fetchAsset(a asset, max int64, phase string) ([]byte, error) {
	if a.Size <= 0 || a.Size > max || len(a.SHA256) != 64 {
		return nil, errors.New("manifest entry is malformed")
	}
	setState(func(s *updateState) { s.Phase, s.Done, s.Total = phase, 0, a.Size })
	b, err := fetchProgress(a.URL, a.Size, func(n int64) { setState(func(s *updateState) { s.Done = n }) })
	if err != nil {
		return nil, err
	}
	if int64(len(b)) != a.Size || sha(b) != strings.ToLower(a.SHA256) {
		return nil, errors.New("download failed its integrity check")
	}
	return b, nil
}

func writeAtomic(path string, b []byte) error {
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func setState(f func(*updateState)) { upMu.Lock(); f(&up); upMu.Unlock() }
func getState() updateState {
	upMu.Lock()
	defer upMu.Unlock()
	s := up
	s.Running, s.Launcher = servedVer, launcherVersion
	s.Auto = getSettings().AutoUpdate
	s.Installed = installedVersion()
	return s
}

// The game version the next page load will serve.
func installedVersion() string {
	have := version
	if in, err := os.ReadFile(filepath.Join(contentDir(), "content.json")); err == nil {
		var x installed
		if json.Unmarshal(in, &x) == nil && newer(x.Version, have) && (x.MinLauncher == "" || atLeast(launcherVersion, x.MinLauncher)) {
			have = x.Version
		}
	}
	return have
}

var checking sync.Mutex

// checkForUpdates looks for a newer release. With install (or automatic updates on) it also downloads
// and installs it; otherwise it only reports what is available so the launcher can offer an Update button.
func checkForUpdates(install bool) {
	if !checking.TryLock() {
		return
	}
	defer checking.Unlock()
	setState(func(s *updateState) { s.State, s.Error = "checking", "" })
	err := doCheck(install || getSettings().AutoUpdate)
	setState(func(s *updateState) {
		s.Checked = time.Now().Format(time.RFC3339)
		s.Phase = ""
		switch {
		case err != nil:
			s.State, s.Error = "error", err.Error()
			if s.ContentReady || s.LauncherReady {
				s.State = "ready"
			}
		case s.Pending:
			s.State = "available"
		case s.ContentReady || s.LauncherReady:
			s.State = "ready"
		default:
			s.State = "current"
		}
	})
	if err != nil {
		logger.Printf("update check: %v", err)
	}
}

func doCheck(install bool) error {
	b, err := fetch(manifestURL, 64<<10)
	if err != nil {
		return err
	}
	var m manifest
	if err := json.Unmarshal(b, &m); err != nil || m.Version == "" {
		return errors.New("update manifest is unreadable")
	}
	logger.Printf("latest release %s (launcher %s); running %s (launcher %s)", m.Version, m.LauncherVersion, servedVer, launcherVersion)

	have := version
	if in, err := os.ReadFile(filepath.Join(contentDir(), "content.json")); err == nil {
		var x installed
		if json.Unmarshal(in, &x) == nil && newer(x.Version, have) {
			have = x.Version
		}
	}
	needLauncher := exeSwap && m.LauncherVersion != "" && newer(m.LauncherVersion, launcherVersion) && swappedTo != m.LauncherVersion
	needContent := newer(m.Version, have)

	if !install {
		var size int64
		if needLauncher {
			size += m.Launcher.Size
		}
		if needContent {
			size += m.Content.Size
		}
		setState(func(s *updateState) {
			s.Pending, s.NeedLauncher, s.Size = needLauncher || needContent, needLauncher, size
			if s.Pending {
				s.Available, s.Notes = m.Version, m.Notes
			}
		})
	} else {
		setState(func(s *updateState) { s.Pending, s.Available, s.Notes = false, m.Version, m.Notes })
		// 1. A new launcher (.exe)?
		if needLauncher {
			setState(func(s *updateState) { s.State = "downloading" })
			if err := swapExe(m.Launcher); err != nil {
				setState(func(s *updateState) { s.Pending = true })
				return fmt.Errorf("launcher update: %w", err)
			}
			swappedTo = m.LauncherVersion
			addHistory(historyEntry{Version: m.LauncherVersion, Notes: "New launcher", At: time.Now().Format(time.RFC3339), Kind: "launcher"})
			setState(func(s *updateState) { s.LauncherReady = true })
		}
		// 2. New game content?
		if needContent {
			if m.MinLauncher != "" && !atLeast(launcherVersion, m.MinLauncher) && swappedTo == "" {
				return errors.New("this update needs a newer launcher, which is not available yet")
			}
			setState(func(s *updateState) { s.State = "downloading" })
			body, err := fetchAsset(m.Content, 200<<20, "game")
			if err != nil {
				setState(func(s *updateState) { s.Pending = true })
				return fmt.Errorf("game update: %w", err)
			}
			_ = os.MkdirAll(contentDir(), 0o755)
			if err := writeAtomic(filepath.Join(contentDir(), "casino.html"), body); err != nil {
				return err
			}
			meta, _ := json.Marshal(installed{Version: m.Version, SHA256: sha(body), MinLauncher: m.MinLauncher})
			if err := writeAtomic(filepath.Join(contentDir(), "content.json"), meta); err != nil {
				return err
			}
			addHistory(historyEntry{Version: m.Version, Notes: m.Notes, At: time.Now().Format(time.RFC3339), Kind: "game"})
			logger.Printf("installed game content %s", m.Version)
		}
	}
	if newer(m.Version, servedVer) && !needContent {
		// Already downloaded: the page can switch to it with a reload, unless it needs the new launcher first.
		canReload := m.MinLauncher == "" || atLeast(launcherVersion, m.MinLauncher)
		setState(func(s *updateState) { s.Available, s.Notes, s.ContentReady = m.Version, m.Notes, canReload })
	} else if install && needContent && newer(m.Version, servedVer) {
		canReload := m.MinLauncher == "" || atLeast(launcherVersion, m.MinLauncher)
		setState(func(s *updateState) { s.ContentReady = canReload })
	}
	return nil
}

// swapExe replaces the running .exe: download → AltitudeCasino.new.exe, check it,
// rename running → AltitudeCasino.old.exe, rename new → AltitudeCasino.exe.
func swapExe(a asset) error {
	self := exePath
	if self == "" {
		return errors.New("can't find the launcher program")
	}
	dir, base := filepath.Dir(self), filepath.Base(self)
	ext := filepath.Ext(base)
	stem := strings.TrimSuffix(base, ext)
	newPath, oldPath := filepath.Join(dir, stem+".new"+ext), filepath.Join(dir, stem+".old"+ext)
	body, err := fetchAsset(a, 200<<20, "launcher")
	if err != nil {
		return err
	}
	if err := os.WriteFile(newPath, body, 0o755); err != nil {
		return fmt.Errorf("can't write next to the app (%v); move AltitudeCasino.exe to a folder you own, such as Desktop or Documents", err)
	}
	_ = os.Remove(oldPath)
	if err := os.Rename(self, oldPath); err != nil {
		os.Remove(newPath)
		return err
	}
	if err := os.Rename(newPath, self); err != nil {
		_ = os.Rename(oldPath, self) // put the original back
		os.Remove(newPath)
		return err
	}
	logger.Printf("launcher replaced; takes effect next launch")
	return nil
}

// cleanupOldExe removes the previous .exe left behind by a swap (it was still running at the time).
func cleanupOldExe() {
	self, err := os.Executable()
	if err != nil {
		return
	}
	ext := filepath.Ext(self)
	old := strings.TrimSuffix(self, ext) + ".old" + ext
	for i := 0; i < 10; i++ {
		if err := os.Remove(old); err == nil || os.IsNotExist(err) {
			return
		}
		time.Sleep(3 * time.Second) // the old process may still be closing
	}
}

func updateLoop() {
	go cleanupOldExe()
	time.Sleep(1500 * time.Millisecond)
	for {
		checkForUpdates(false)
		time.Sleep(2 * time.Hour)
	}
}

func registerUpdateAPI(mux *http.ServeMux) {
	mux.HandleFunc("/api/update", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(getState())
	})
	mux.HandleFunc("/api/update/check", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		go checkForUpdates(false)
		w.WriteHeader(http.StatusAccepted)
	})
	mux.HandleFunc("/api/update/install", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		go checkForUpdates(true)
		w.WriteHeader(http.StatusAccepted)
	})
	mux.HandleFunc("/api/history", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		h := readHistory()
		if h == nil {
			h = []historyEntry{}
		}
		json.NewEncoder(w).Encode(h)
	})
	mux.HandleFunc("/api/settings", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			var n launcherSettings
			if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&n); err != nil {
				http.Error(w, "bad settings", http.StatusBadRequest)
				return
			}
			putSettings(n)
			if n.AutoUpdate {
				go checkForUpdates(true)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(getSettings())
	})
}
