package docsite

import (
	"net/http/httptest"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"golang.org/x/net/html"
)

func TestDevelopmentScriptUsesTheDocumentNonce(t *testing.T) {
	options, err := AppOptions()
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(options)
	if err != nil {
		t.Fatal(err)
	}
	const source = "/__antgo_dev.js"
	for _, dev := range []string{"", source} {
		handler, err := New(app, dev)
		if err != nil {
			t.Fatal(err)
		}
		for _, path := range []string{"/", "/conformance?csp=strict", "/configuration/style-precision?csp=1"} {
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
			if rec.Code != 200 {
				t.Fatalf("GET %s returned %d", path, rec.Code)
			}
			var nonce string
			if strings.Contains(path, "csp=") {
				_, policy, found := strings.Cut(rec.Header().Get("Content-Security-Policy"), "script-src 'nonce-")
				nonce, _, _ = strings.Cut(policy, "'")
				if !found || nonce == "" {
					t.Fatalf("%s is missing the script nonce", path)
				}
			}
			count := 0
			tokens := html.NewTokenizer(rec.Body)
			for kind := tokens.Next(); kind != html.ErrorToken; kind = tokens.Next() {
				if kind != html.StartTagToken {
					continue
				}
				token := tokens.Token()
				if token.Data != "script" {
					continue
				}
				attrs := make(map[string]string)
				for _, attr := range token.Attr {
					attrs[attr.Key] = attr.Val
				}
				if attrs["src"] == source {
					count++
					if attrs["type"] != "module" || attrs["nonce"] != nonce {
						t.Fatalf("incorrect refresh script on %s", path)
					}
				}
			}
			if dev == "" && count != 0 || dev != "" && count != 1 {
				t.Fatalf("dev script %q on %s occurred %d times", dev, path, count)
			}
		}
	}
}
