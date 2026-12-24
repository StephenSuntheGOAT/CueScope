package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type mockTransport func(*http.Request) (*http.Response, error)

func (fn mockTransport) RoundTrip(r *http.Request) (*http.Response, error) { return fn(r) }

func mockSession() *session {
	return &session{host: "127.0.0.1:61234", token: "temporary-session-nonce", model: "sample-model", client: &http.Client{Timeout: time.Second}}
}
func local(s *session, method, path, body string, modify func(*http.Request)) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://"+s.host+path, strings.NewReader(body))
	r.Header.Set("Origin", "http://"+s.host)
	r.Header.Set("X-CueScope", s.token)
	r.Header.Set("Content-Type", "application/json")
	if modify != nil {
		modify(r)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	return w
}

func TestLoopback(t *testing.T) {
	s := mockSession()
	for _, path := range []string{"/", "/app.js", "/desktop.js", "/icon.svg", "/vision.js", "/reconstruction.js", "/forecast.js", "/review.js", "/replay.js", "/fonts/dmsans.ttf", "/fonts/barlowcondensed.ttf", "/fonts/dmsans_OFL.txt", "/fonts/barlowcondensed_OFL.txt"} {
		w := local(s, "GET", path, "", nil)
		if w.Code != 200 || w.Body.Len() == 0 || !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
			t.Errorf("bad asset %s", path)
		}
	}
	for _, path := range []string{"/../main.go", "/stills/0.webp", "/sample.webp", "/key", "/session"} {
		if local(s, "GET", path, "", nil).Code != 404 {
			t.Errorf("unexpected asset %s", path)
		}
	}
	for _, modify := range []func(*http.Request){
		func(r *http.Request) { r.Host = "other.invalid" },
		func(r *http.Request) { r.Header.Set("Origin", "https://other.invalid") },
		func(r *http.Request) { r.Header.Del("Origin") },
		func(r *http.Request) { r.Header.Del("X-CueScope") },
	} {
		if local(s, "POST", "/session", "", modify).Code != 403 {
			t.Error("invalid origin or session accepted")
		}
	}
	if local(s, "POST", "/score", "{}", nil).Code != 503 {
		t.Error("unconfigured API did not fail locally")
	}
	w := local(s, "POST", "/key", `{"key":"temporary-test-value"}`, nil)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"ready":true`) || strings.Contains(w.Body.String(), "temporary-test-value") {
		t.Error("problem updating session key")
	}
	if local(s, "POST", "/key", `{"key":""}`, nil).Code != 200 || s.key != "" {
		t.Error("key not cleared")
	}
	if local(s, "POST", "/quit", "", nil).Code != 200 || s.active() {
		t.Error("could not terminate session")
	}
}

func TestRemote(t *testing.T) {
	s := mockSession()
	s.key = "mock"
	sent := 0
	s.client.Transport = mockTransport(func(r *http.Request) (*http.Response, error) {
		sent++
		if r.URL.String() != endpoint || r.Header.Get("Authorization") != "Bearer mock" {
			t.Fatal("wrong destination or credentials")
		}
		var payload struct {
			Model          string
			Messages       []struct{ Content []object }
			ResponseFormat object `json:"response_format"`
		}
		if json.NewDecoder(r.Body).Decode(&payload) != nil || payload.Model != "sample-model" || len(payload.Messages) != 1 {
			t.Fatal("bad payload")
		}
		parts := payload.Messages[0].Content
		if sent <= 2 && len(parts) != 4 || sent > 2 && len(parts) != 2 {
			t.Fatal("expected prompt plus one or three images")
		}
		if sent == 1 {
			if payload.ResponseFormat["type"] != "json_object" {
				t.Fatal("live extraction should request JSON")
			}
			return &http.Response{StatusCode: 422, Body: io.NopCloser(strings.NewReader(""))}, nil
		}
		if payload.ResponseFormat != nil {
			t.Fatal("unexpected format option on fallback")
		}
		result := `{"left":"<Left>","right":"Right","l":33,"r":800,"colors":["blue","invalid","red"],"side":"left","intent":"attack","likely":"red","target":"invalid"}`
		if sent == 4 {
			result = "Seven reds visible."
		}
		b, _ := json.Marshal(object{"choices": []object{{"message": object{"content": result}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(b)))}, nil
	})
	jpg := "data:image/jpeg;base64,/9j/"
	one, _ := json.Marshal(object{"image": jpg})
	three, _ := json.Marshal(object{"image": jpg, "band": jpg, "grid": jpg, "count": 3, "prev": object{"l": 32, "r": 12, "side": "left", "on": "red", "reds": 8}})
	if local(s, "POST", "/analyze", string(one), nil).Code != 400 || sent > 0 {
		t.Error("incomplete crop set accepted")
	}
	if local(s, "POST", "/score", strings.Repeat(" ", 1800001), nil).Code != 400 || sent > 0 {
		t.Error("oversized body accepted")
	}
	w := local(s, "POST", "/analyze", string(three), nil)
	if w.Code != 200 || sent != 2 {
		t.Fatalf("failed fallback %s", w.Body)
	}
	for _, part := range []string{`"colors":["blue","unknown","red"]`, `"left":"Left"`, `"r":null`, `"target":null`, `"likely":"red"`} {
		if !strings.Contains(w.Body.String(), part) {
			t.Errorf("missing %s in %s", part, w.Body)
		}
	}
	if local(s, "POST", "/score", string(one), nil).Code != 200 {
		t.Error("score endpoint unavailable")
	}
	w = local(s, "POST", "/review", string(one), nil)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "Seven reds") || sent != 4 {
		t.Error("review endpoint unavailable")
	}
}
