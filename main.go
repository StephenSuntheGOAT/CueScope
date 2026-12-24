// CueScope serves embedded UI files from a random loopback-only port.
package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"time"
)

//go:embed worker/*.js worker/*.html worker/*.css worker/*.svg worker/fonts/*
var files embed.FS

type session struct {
	host, token string
	client      *http.Client
	mu          sync.Mutex
	key, model  string
	expiry      time.Time
	headless    bool
}

func (s *session) touch(expireIn time.Duration) {
	s.mu.Lock()
	s.expiry = time.Now().Add(expireIn)
	s.mu.Unlock()
}

func (s *session) active() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return time.Now().Before(s.expiry)
}

func jsonReply(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}
func fail(w http.ResponseWriter, status int, message string) {
	jsonReply(w, status, map[string]string{"error": message})
}

func (s *session) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
	if r.Host != s.host {
		fail(w, 403, "Invalid host.")
		return
	}
	path := r.URL.Path
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		name := strings.TrimPrefix(path, "/")
		if name == "" {
			name = "index.html"
		}
		if !fs.ValidPath(name) {
			http.NotFound(w, r)
			return
		}
		types := map[string]string{".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml"}
		mime := ""
		for ext, t := range types {
			if strings.HasSuffix(name, ext) {
				mime = t
				break
			}
		}
		data, err := files.ReadFile("worker/" + name)
		if err != nil || mime == "" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", mime)
		if r.Method == http.MethodGet {
			w.Write(data)
		}
		return
	}
	if r.Method != "POST" || r.Header.Get("Origin") != "http://"+s.host || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-CueScope")), []byte(s.token)) != 1 {
		fail(w, 403, "Launch CueScope from its application icon to start a local session.")
		return
	}
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		fail(w, 415, "Expected a JSON request.")
		return
	}
	sizeLimit := int64(1800000)
	if path == "/session" || path == "/key" || path == "/leave" || path == "/quit" {
		sizeLimit = 2048
	}
	r.Body = http.MaxBytesReader(w, r.Body, sizeLimit)
	switch path {
	case "/leave", "/quit":
		delay := 15 * time.Second
		if path == "/quit" {
			delay = 0
		}
		s.touch(delay)
		jsonReply(w, 200, true)
	case "/session", "/key":
		s.touch(10 * time.Minute)
		s.mu.Lock()
		defer s.mu.Unlock()
		if path == "/key" {
			var in struct{ Key *string }
			if json.NewDecoder(r.Body).Decode(&in) != nil || in.Key == nil {
				fail(w, 400, "Enter a session key.")
				return
			}
			key := strings.TrimSpace(*in.Key)
			if len(key) > 512 || strings.IndexFunc(key, func(r rune) bool { return r <= 32 || r >= 127 }) >= 0 {
				fail(w, 400, "Invalid key format.")
				return
			}
			s.key = key
		}
		jsonReply(w, 200, map[string]any{"ready": s.key != "", "model": s.model, "headless": s.headless})
	case "/score", "/analyze", "/review":
		s.remote(w, r)
	default:
		http.NotFound(w, r)
	}
}

func main() {
	headless := flag.Bool("headless", false, "print the local session URL and wait for Ctrl+C")
	flag.Parse()
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		log.Fatal(err)
	}
	model := strings.TrimSpace(os.Getenv("DEEPSEEK_MODEL"))
	if model == "" {
		model = "deepseek-flash"
	}
	key := strings.TrimSpace(os.Getenv("DEEPSEEK_API_KEY"))
	// An external viewer must never inherit credentials from the launcher.
	os.Unsetenv("DEEPSEEK_API_KEY")
	s := &session{host: listener.Addr().String(), token: hex.EncodeToString(secret[:]), headless: *headless, key: key, model: model,
		client: &http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
	s.touch(120 * time.Second)
	url := "http://" + s.host + "/#" + s.token
	srv := &http.Server{Handler: s, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 45 * time.Second, IdleTimeout: 60 * time.Second}
	stop, interrupt := signal.NotifyContext(context.Background(), os.Interrupt)
	defer interrupt()
	go func() {
		if e := srv.Serve(listener); e != http.ErrServerClosed {
			log.Fatal(e)
		}
	}()
	if *headless {
		fmt.Println(url)
	} else if !openDesktop(url) {
		fmt.Println("Open this local link in a browser within two minutes.")
		fmt.Println(url)
	}
	timer := time.NewTicker(time.Second)
	defer timer.Stop()
	for *headless || s.active() {
		select {
		case <-stop.Done():
			srv.Close()
			return
		case <-timer.C:
		}
	}
	srv.Close()
}
