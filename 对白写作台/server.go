package main

import (
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

//go:embed 对白写作台.html pwa/*
var assets embed.FS

const maxDraft = 1 << 20
const sessionTime = 30 * 24 * time.Hour
const passwordRounds = 600000

var encoding = base64.RawURLEncoding

type account struct {
	ID         string `json:"id"`
	Secret     []byte `json:"secret"`
	SetupHash  []byte `json:"setupHash,omitempty"`
	SetupUntil int64  `json:"setupUntil,omitempty"`
	Salt       []byte `json:"salt,omitempty"`
	Password   []byte `json:"password,omitempty"`
}

type manuscript struct {
	Revision int64           `json:"revision"`
	Draft    json.RawMessage `json:"draft"`
}

type site struct {
	folder     string
	origin     string
	secure     bool
	accountMu  sync.Mutex
	account    account
	draftMu    sync.Mutex
	draft      manuscript
	attemptMu  sync.Mutex
	attempts   map[string][]time.Time
	crypto     chan struct{}
	generation chan struct{}
}

func readJSON(path string, value any) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	return json.Unmarshal(data, value)
}

func writeJSON(path string, value any) error {
	data, err := json.Marshal(value)
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(filepath.Dir(path), ".writing-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	if _, err = file.Write(data); err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

func freshBytes(size int) []byte {
	data := make([]byte, size)
	if _, err := rand.Read(data); err != nil {
		log.Fatal(err)
	}
	return data
}

func initialize(folder string) error {
	if err := os.MkdirAll(folder, 0700); err != nil {
		return err
	}
	path := filepath.Join(folder, "account.json")
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		if err != nil {
			return err
		}
		return errors.New("account already exists")
	}
	code := encoding.EncodeToString(freshBytes(24))
	hash := sha256.Sum256([]byte(code))
	value := account{
		ID: encoding.EncodeToString(freshBytes(16)), Secret: freshBytes(32),
		SetupHash: hash[:], SetupUntil: time.Now().Add(24 * time.Hour).Unix(),
	}
	if err := writeJSON(path, value); err != nil {
		return err
	}
	fmt.Println(code)
	return nil
}

func newSite(folder, origin string) (*site, error) {
	app := &site{folder: folder, origin: origin, secure: strings.HasPrefix(origin, "https://"),
		attempts: make(map[string][]time.Time), crypto: make(chan struct{}, 2), generation: make(chan struct{}, 1)}
	if err := readJSON(filepath.Join(folder, "account.json"), &app.account); err != nil {
		return nil, err
	}
	if app.account.ID == "" || len(app.account.Secret) != 32 {
		return nil, errors.New("invalid account settings")
	}
	if err := readJSON(filepath.Join(folder, "draft.json"), &app.draft); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	return app, nil
}

func jsonResponse(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Print(err)
	}
}

func fail(w http.ResponseWriter, status int, code string) {
	jsonResponse(w, status, map[string]string{"error": code})
}

func decode(w http.ResponseWriter, r *http.Request, limit int64, value any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			fail(w, http.StatusRequestEntityTooLarge, "too_large")
		} else {
			fail(w, http.StatusBadRequest, "invalid_json")
		}
		return false
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		fail(w, http.StatusBadRequest, "invalid_json")
		return false
	}
	return true
}

func (a *site) currentAccount() account {
	a.accountMu.Lock()
	defer a.accountMu.Unlock()
	return a.account
}

func (a *site) cookie(w http.ResponseWriter, value string, age int) {
	name := "dialogue_session"
	if a.secure {
		name = "__Host-dialogue_session"
	}
	http.SetCookie(w, &http.Cookie{Name: name, Value: value, Path: "/", HttpOnly: true,
		SameSite: http.SameSiteStrictMode, Secure: a.secure, MaxAge: age})
}

func sign(secret []byte, payload string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(payload))
	return encoding.EncodeToString(mac.Sum(nil))
}

func (a *site) grant(w http.ResponseWriter, user account) {
	payload := strconv.FormatInt(time.Now().Add(sessionTime).Unix(), 10) + "." + encoding.EncodeToString(freshBytes(18))
	a.cookie(w, payload+"."+sign(user.Secret, payload), int(sessionTime.Seconds()))
	jsonResponse(w, http.StatusOK, map[string]string{"account": user.ID})
}

func (a *site) authenticated(r *http.Request, user account) bool {
	if len(user.Password) == 0 {
		return false
	}
	name := "dialogue_session"
	if a.secure {
		name = "__Host-dialogue_session"
	}
	cookie, err := r.Cookie(name)
	if err != nil {
		return false
	}
	parts := strings.Split(cookie.Value, ".")
	if len(parts) != 3 {
		return false
	}
	deadline, err := strconv.ParseInt(parts[0], 10, 64)
	return err == nil && deadline >= time.Now().Unix() &&
		hmac.Equal([]byte(parts[2]), []byte(sign(user.Secret, parts[0]+"."+parts[1])))
}

func (a *site) canAttempt(r *http.Request) bool {
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		ip = r.RemoteAddr
	}
	if remote := net.ParseIP(r.Header.Get("X-Real-IP")); remote != nil && net.ParseIP(ip).IsLoopback() {
		ip = remote.String()
	}
	cutoff := time.Now().Add(-5 * time.Minute)
	a.attemptMu.Lock()
	defer a.attemptMu.Unlock()
	for key, attempts := range a.attempts {
		for len(attempts) > 0 && attempts[0].Before(cutoff) {
			attempts = attempts[1:]
		}
		if len(attempts) == 0 {
			delete(a.attempts, key)
		} else {
			a.attempts[key] = attempts
		}
	}
	if len(a.attempts[ip]) >= 8 || len(a.attempts) >= 1024 {
		return false
	}
	a.attempts[ip] = append(a.attempts[ip], time.Now())
	return true
}

func derive(password string, salt []byte) ([]byte, error) {
	return pbkdf2.Key(sha256.New, password, salt, passwordRounds, 32)
}

func (a *site) authenticate(w http.ResponseWriter, r *http.Request) {
	if !a.canAttempt(r) {
		w.Header().Set("Retry-After", "300")
		fail(w, http.StatusTooManyRequests, "try_later")
		return
	}
	var body struct {
		Code     string `json:"code"`
		Password string `json:"password"`
	}
	if !decode(w, r, 4096, &body) {
		return
	}
	if utf8.RuneCountInString(body.Password) < 12 || len(body.Password) > 512 {
		fail(w, http.StatusBadRequest, "password_length")
		return
	}
	select {
	case a.crypto <- struct{}{}:
		defer func() { <-a.crypto }()
	default:
		fail(w, http.StatusTooManyRequests, "try_later")
		return
	}
	user := a.currentAccount()
	if r.URL.Path == "/api/setup" {
		code := sha256.Sum256([]byte(body.Code))
		if len(user.Password) != 0 || user.SetupUntil < time.Now().Unix() || subtle.ConstantTimeCompare(code[:], user.SetupHash) != 1 {
			fail(w, http.StatusUnauthorized, "invalid_setup")
			return
		}
		user.Salt = freshBytes(24)
		password, err := derive(body.Password, user.Salt)
		if err != nil {
			fail(w, http.StatusInternalServerError, "server_error")
			return
		}
		user.Password, user.SetupHash, user.SetupUntil = password, nil, 0
		a.accountMu.Lock()
		defer a.accountMu.Unlock()
		if len(a.account.Password) != 0 {
			fail(w, http.StatusConflict, "already_set_up")
			return
		}
		if err := writeJSON(filepath.Join(a.folder, "account.json"), user); err != nil {
			log.Print(err)
			fail(w, http.StatusInternalServerError, "save_failed")
			return
		}
		a.account = user
		a.grant(w, user)
		return
	}
	if len(user.Password) == 0 {
		fail(w, http.StatusUnauthorized, "invalid_login")
		return
	}
	password, err := derive(body.Password, user.Salt)
	if err != nil || subtle.ConstantTimeCompare(password, user.Password) != 1 {
		fail(w, http.StatusUnauthorized, "invalid_login")
		return
	}
	a.grant(w, user)
}

func validDraft(raw json.RawMessage) bool {
	var data struct {
		Version  int      `json:"version"`
		Speakers []string `json:"speakers,omitempty"`
		Scenes   []struct {
			ID       string `json:"id"`
			Title    string `json:"title"`
			Location string `json:"location"`
			Blocks   []struct {
				Kind    string   `json:"kind"`
				Value   *string  `json:"value"`
				Note    *string  `json:"note"`
				Options []string `json:"options"`
				Correct *int     `json:"correct"`
				Success *string  `json:"success"`
				Error   *string  `json:"error"`
			} `json:"blocks"`
		} `json:"scenes"`
	}
	if json.Unmarshal(raw, &data) != nil || data.Version != 1 || len(data.Scenes) == 0 {
		return false
	}
	for _, speaker := range data.Speakers {
		if speaker == "" || speaker == "@add-speaker" || strings.TrimSpace(speaker) != speaker || strings.ContainsAny(speaker, ":：\r\n") || len(speaker) > 96 {
			return false
		}
	}
	ids := map[string]bool{}
	for _, scene := range data.Scenes {
		if scene.ID == "" || ids[scene.ID] || len(scene.Blocks) == 0 {
			return false
		}
		ids[scene.ID] = true
		for _, block := range scene.Blocks {
			switch block.Kind {
			case "text":
				if block.Value == nil {
					return false
				}
			case "animation":
				if block.Note == nil {
					return false
				}
			case "choice":
				if len(block.Options) != 3 || block.Correct == nil || *block.Correct < 0 || *block.Correct > 2 || block.Success == nil || block.Error == nil {
					return false
				}
			default:
				return false
			}
		}
	}
	return true
}

func (a *site) drafts(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet {
		a.draftMu.Lock()
		value := a.draft
		a.draftMu.Unlock()
		jsonResponse(w, http.StatusOK, value)
		return
	}
	var body manuscript
	if !decode(w, r, maxDraft, &body) {
		return
	}
	if !validDraft(body.Draft) {
		fail(w, http.StatusBadRequest, "invalid_draft")
		return
	}
	a.draftMu.Lock()
	defer a.draftMu.Unlock()
	if a.draft.Revision != body.Revision {
		jsonResponse(w, http.StatusConflict, a.draft)
		return
	}
	if a.draft.Revision > 0 {
		if err := writeJSON(filepath.Join(a.folder, "previous-draft.json"), a.draft); err != nil {
			log.Print(err)
			fail(w, http.StatusInternalServerError, "save_failed")
			return
		}
	}
	body.Revision++
	if err := writeJSON(filepath.Join(a.folder, "draft.json"), body); err != nil {
		log.Print(err)
		fail(w, http.StatusInternalServerError, "save_failed")
		return
	}
	a.draft = body
	jsonResponse(w, http.StatusOK, body)
}

func (a *site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' blob:; worker-src 'self'")
	if a.secure {
		w.Header().Set("Strict-Transport-Security", "max-age=31536000")
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		a.api(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	files := map[string]string{
		"/": "对白写作台.html", "/sync.js": "pwa/sync.js", "/ai.js": "pwa/ai.js", "/sw.js": "pwa/sw.js", "/manifest.webmanifest": "pwa/manifest.webmanifest",
		"/icon.svg": "pwa/icon.svg",
	}
	name := files[r.URL.Path]
	if name == "" {
		http.NotFound(w, r)
		return
	}
	data, err := assets.ReadFile(name)
	if err != nil {
		http.Error(w, "file unavailable", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	switch r.URL.Path {
	case "/":
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		data = []byte(strings.Replace(string(data), "</head>", `<meta name="theme-color" content="#f8f7f3"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.svg"><script src="/sync.js" defer></script><script src="/ai.js" defer></script></head>`, 1))
	case "/sync.js", "/ai.js", "/sw.js":
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	case "/manifest.webmanifest":
		w.Header().Set("Content-Type", "application/manifest+json; charset=utf-8")
	default:
		w.Header().Set("Content-Type", "image/svg+xml")
	}
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	if r.Method != http.MethodHead {
		_, _ = w.Write(data)
	}
}

func (a *site) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet && (r.Header.Get("Origin") != a.origin || r.Header.Get("Sec-Fetch-Site") == "cross-site") {
		fail(w, http.StatusForbidden, "origin")
		return
	}
	user := a.currentAccount()
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/api/session":
		id := ""
		if a.authenticated(r, user) {
			id = user.ID
		}
		jsonResponse(w, http.StatusOK, map[string]any{"account": id, "needsSetup": len(user.Password) == 0})
	case r.Method == http.MethodPost && (r.URL.Path == "/api/setup" || r.URL.Path == "/api/login"):
		a.authenticate(w, r)
	case r.Method == http.MethodPost && r.URL.Path == "/api/logout":
		a.cookie(w, "", -1)
		jsonResponse(w, http.StatusOK, map[string]bool{"ok": true})
	case r.URL.Path == "/api/draft" && (r.Method == http.MethodGet || r.Method == http.MethodPut):
		if !a.authenticated(r, user) {
			fail(w, http.StatusUnauthorized, "sign_in")
			return
		}
		a.drafts(w, r)
	case r.URL.Path == "/api/ai/config" || r.URL.Path == "/api/ai/scene":
		if !a.authenticated(r, user) {
			fail(w, http.StatusUnauthorized, "sign_in")
			return
		}
		a.ai(w, r)
	default:
		fail(w, http.StatusNotFound, "not_found")
	}
}

func main() {
	address := flag.String("listen", "127.0.0.1:18089", "loopback address")
	origin := flag.String("origin", "http://localhost:18089", "public site origin")
	folder := flag.String("data", "draft-data", "private data folder")
	init := flag.Bool("init", false, "initialize a new account and print a setup code")
	flag.Parse()
	if *init {
		if err := initialize(*folder); err != nil {
			log.Fatal(err)
		}
		return
	}
	u, err := url.Parse(*origin)
	if err != nil || u.Host == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" ||
		(u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		log.Fatal("origin must be HTTPS, or HTTP on localhost for testing")
	}
	host, _, err := net.SplitHostPort(*address)
	if err != nil || !net.ParseIP(host).IsLoopback() {
		log.Fatal("listen must use a loopback address")
	}
	app, err := newSite(*folder, *origin)
	if err != nil {
		log.Fatal(err)
	}
	server := &http.Server{Addr: *address, Handler: app, ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 15 * time.Second, WriteTimeout: 25 * time.Second, IdleTimeout: 60 * time.Second}
	log.Printf("writing desk listening on %s", *address)
	log.Fatal(server.ListenAndServe())
}
