package docsite

import (
	"net/http/httptest"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
)

func TestSiteThemeSSR(t *testing.T) {
	options, err := AppOptions()
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(options)
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(app, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		cookie, hint string
		dark         bool
	}{
		{"", "", false},
		{"", "dark", true},
		{"antgo_theme=light", "dark", false},
		{"antgo_theme=dark", "light", true},
		{"antgo_theme=invalid", `"dark"`, true},
		{"antgo_system_theme=dark", "", true},
		{"antgo_system_theme=dark", "light", false},
	} {
		req := httptest.NewRequest("GET", "/", nil)
		req.Header.Set("Cookie", tc.cookie)
		req.Header.Set(colorSchemeHint, tc.hint)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		body := rec.Body.String()
		if rec.Code != 200 || !strings.Contains(body, `<div class="docs-home`) ||
			strings.Contains(body, `class="docs-home docs-dark"`) != tc.dark ||
			strings.Contains(body, `--ant-color-bg-container:#141414;`) != tc.dark ||
			strings.Contains(body, "?theme=") {
			t.Errorf("unexpected SSR theme for cookie %q and hint %q", tc.cookie, tc.hint)
		}
		if vary := rec.Header().Get("Vary"); !strings.Contains(vary, "Cookie") || !strings.Contains(vary, colorSchemeHint) {
			t.Errorf("missing theme cache variation: %q", vary)
		}
	}
}
