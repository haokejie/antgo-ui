package assets

import (
	"net/http"
	"net/http/httptest"
	"path"
	"testing"
)

func TestAssetContentTypes(t *testing.T) {
	b, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	const prefix = "/assets/"
	handler := b.Handler(prefix)
	want := map[string]string{
		".js":  "text/javascript; charset=utf-8",
		".css": "text/css; charset=utf-8",
		".md":  "text/markdown; charset=utf-8",
	}
	for name := range b.manifest.Files {
		for _, method := range []string{http.MethodGet, http.MethodHead} {
			req := httptest.NewRequest(method, b.URL(prefix, name), nil)
			rr := httptest.NewRecorder()
			handler.ServeHTTP(rr, req)
			typ := rr.Header().Get("Content-Type")
			if rr.Code != http.StatusOK || typ == "" || typ != want[path.Ext(name)] || rr.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Errorf("%s %s returned %d, Content-Type %q, X-Content-Type-Options %q", method, name, rr.Code, typ, rr.Header().Get("X-Content-Type-Options"))
			}
		}
	}
}
