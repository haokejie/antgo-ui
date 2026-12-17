package main

import (
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestDocumentNonce(t *testing.T) {
	handler, err := newHandler()
	if err != nil {
		t.Fatal(err)
	}
	scriptNonce := regexp.MustCompile("script-src 'nonce-([^']+)' 'strict-dynamic'")
	elements := regexp.MustCompile(`<(?:script|style|link)\b[^>]*>`)
	var previous string
	for range 2 {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
		if rec.Code != 200 || !strings.Contains(rec.Body.String(), "获取服务器时间") {
			t.Fatalf("page returned %d: %.240s", rec.Code, rec.Body.String())
		}
		policy := rec.Header().Get("Content-Security-Policy")
		match := scriptNonce.FindStringSubmatch(policy)
		if match == nil || match[1] == previous {
			t.Fatal("expected a fresh script nonce on every HTML response")
		}
		previous = match[1]
		for _, directive := range []string{"default-src 'none'", "style-src 'self' 'nonce-" + previous + "'", "style-src-attr 'none'", "connect-src 'self'"} {
			if !strings.Contains(policy, directive) {
				t.Errorf("missing %s", directive)
			}
		}
		if strings.Contains(policy, "unsafe-") || rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("unexpected unsafe source or cacheable page")
		}
		tags := elements.FindAllString(rec.Body.String(), -1)
		if len(tags) == 0 || !strings.Contains(tags[0], "csp-diagnostics-") {
			t.Fatal("the development script must precede stylesheets")
		}
		for _, tag := range tags {
			if !strings.Contains(tag, ` nonce="`+previous+`"`) {
				t.Errorf("missing or mismatched nonce on %s", tag)
			}
		}
	}
}
