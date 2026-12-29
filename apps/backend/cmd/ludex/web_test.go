package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestWebExportAndAPIRouting(t *testing.T) {
	site := fstest.MapFS{
		"browse/index.html":    {Data: []byte("browse")},
		"_next/static/main.js": {Data: []byte("script")},
		"api/health":           {Data: []byte("wrong")},
	}
	router := withWeb(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusAccepted)
	}), site)
	for _, tc := range []struct {
		method, path string
		status       int
		body         string
	}{
		{"GET", "/browse/", 200, "browse"},
		{"GET", "/_next/static/main.js", 200, "script"},
		{"GET", "/api/health", 202, ""},
		{"POST", "/api/v1/progress", 202, ""},
		{"POST", "/browse/", 405, "Method not allowed\n"},
		{"GET", "/.env", 404, "404 page not found\n"},
	} {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(tc.method, tc.path, nil))
		if w.Code != tc.status || w.Body.String() != tc.body {
			t.Errorf("%s %s: %d %q", tc.method, tc.path, w.Code, w.Body.String())
		}
	}
}
