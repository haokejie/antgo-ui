package antgo_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/tests/fixtures"
)

func newApp(t *testing.T) *antgo.App {
	t.Helper()
	a, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	return a
}
func html(t *testing.T, c templ.Component) string {
	t.Helper()
	var b bytes.Buffer
	if err := c.Render(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
	return b.String()
}

func TestSingleRenderCollectionAndPreparedLayout(t *testing.T) {
	a := newApp(t)
	headCalls, bodyCalls := 0, 0
	head := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { headCalls++; return antgo.Text("head").Render(ctx, w) })
	body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		bodyCalls++
		return button.New(button.Props{}, antgo.Text("hello <script> & ")).Render(ctx, w)
	})
	p, err := a.Prepare(context.Background(), antgo.PageProps{Title: "<title>", Head: head}, body)
	if err != nil {
		t.Fatal(err)
	}
	result := html(t, antgo.Group(p.Head(), p.Body(), p.Scripts()))
	if headCalls != 1 || bodyCalls != 1 {
		t.Fatalf("rendered head %d body %d times", headCalls, bodyCalls)
	}
	if !strings.Contains(result, "hello &lt;script&gt; &amp; ") || !strings.Contains(result, "&lt;title&gt;") {
		t.Fatal("text not escaped")
	}
	if strings.Index(result, "button-") > strings.Index(result, "<button") {
		t.Fatal("CSS must precede component HTML")
	}
	_ = html(t, p.Body())
	if bodyCalls != 1 {
		t.Fatal("prepared body re-executed business component")
	}
}

func TestTemplChildrenAreConsumedOnceInOrder(t *testing.T) {
	s := html(t, fixtures.Composed(newApp(t)))
	if strings.Count(s, "explicit ") != 1 || strings.Count(s, "templ child") != 1 {
		t.Fatalf("children repeated or lost: %s", s)
	}
	if strings.Index(s, "explicit ") > strings.Index(s, "templ child") {
		t.Fatal("explicit children must precede templ children")
	}
	if strings.Count(s, "<button") != 1 {
		t.Fatal("component repeated")
	}
}

func TestFailedRenderDoesNotWritePartialDocument(t *testing.T) {
	a := newApp(t)
	boom := errors.New("failed render")
	body := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		_, _ = io.WriteString(w, "partial business HTML")
		return boom
	})
	var out bytes.Buffer
	err := a.Document(antgo.PageProps{}, body).Render(context.Background(), &out)
	if !errors.Is(err, boom) || out.Len() != 0 {
		t.Fatalf("err=%v body=%q", err, out.String())
	}
	rr := httptest.NewRecorder()
	templ.Handler(a.Document(antgo.PageProps{}, body)).ServeHTTP(rr, httptest.NewRequest("GET", "/", nil))
	if rr.Code != 500 || strings.Contains(rr.Body.String(), "partial business HTML") {
		t.Fatal("failed response must not send successful partial HTML")
	}
}

func TestDuplicateIDsAndReservedAttributesFail(t *testing.T) {
	a := newApp(t)
	for name, c := range map[string]templ.Component{
		"duplicate": antgo.Group(button.New(button.Props{ID: "same"}), button.New(button.Props{ID: "same"})),
		"reserved":  button.New(button.Props{Attrs: templ.Attributes{"data-antgo-component": "fake"}}),
		"event":     button.New(button.Props{Attrs: templ.Attributes{"onclick": "alert(1)"}}),
		"invalid":   button.New(button.Props{Type: "typo"}),
		"unsafeURL": button.New(button.Props{Href: "javascript:alert(1)"}),
	} {
		t.Run(name, func(t *testing.T) {
			var b bytes.Buffer
			if err := a.Document(antgo.PageProps{}, c).Render(context.Background(), &b); err == nil || b.Len() != 0 {
				t.Fatalf("err=%v HTML=%s", err, b.String())
			}
		})
	}
}

func TestRequestIsolationAndNonceEscaping(t *testing.T) {
	a := newApp(t)
	var wg sync.WaitGroup
	for i := range 20 {
		wg.Go(func() {
			var b bytes.Buffer
			label := fmt.Sprintf("user-%d", i)
			err := a.Document(antgo.PageProps{Nonce: `a"<b`}, button.New(button.Props{ID: "same"}, antgo.Text(label))).Render(context.Background(), &b)
			if err != nil {
				t.Error(err)
				return
			}
			s := b.String()
			if !strings.Contains(s, label) || !strings.Contains(s, `nonce="a&#34;&lt;b"`) {
				t.Errorf("request output mismatch: %s", s)
			}
		})
	}
	wg.Wait()
}

func TestAssetPrefixesAndHTTPContract(t *testing.T) {
	for _, prefix := range []string{"https://cdn.invalid/", "//host/", "/missing-slash", "/a/../b/", "/a/%20/", "/a/?q=1", "/"} {
		if _, err := antgo.New(antgo.Options{AssetPrefix: prefix}); err == nil {
			t.Errorf("accepted invalid prefix %q", prefix)
		}
	}
	a, err := antgo.New(antgo.Options{AssetPrefix: "/subapp/assets/"})
	if err != nil {
		t.Fatal(err)
	}
	s := html(t, a.Document(antgo.PageProps{}, button.New(button.Props{})))
	links := regexp.MustCompile(`(?:href|src)="(/subapp/assets/[^" ]+)"`).FindAllStringSubmatch(s, -1)
	if len(links) < 3 {
		t.Fatalf("missing required assets in %s", s)
	}
	for _, match := range links {
		url := match[1]
		rr := httptest.NewRecorder()
		a.Assets().ServeHTTP(rr, httptest.NewRequest("GET", url, nil))
		if rr.Code != 200 || rr.Body.Len() == 0 || rr.Header().Get("ETag") == "" || !strings.Contains(rr.Header().Get("Cache-Control"), "immutable") {
			t.Fatalf("GET %s: %d %v", url, rr.Code, rr.Header())
		}
		head := httptest.NewRecorder()
		a.Assets().ServeHTTP(head, httptest.NewRequest("HEAD", url, nil))
		if head.Code != 200 || head.Body.Len() != 0 {
			t.Fatal("HEAD contract")
		}
		req := httptest.NewRequest("GET", url, nil)
		req.Header.Set("If-None-Match", rr.Header().Get("ETag"))
		cached := httptest.NewRecorder()
		a.Assets().ServeHTTP(cached, req)
		if cached.Code != http.StatusNotModified {
			t.Fatal("ETag contract")
		}
	}
	for _, url := range []string{"/subapp/assets/", "/subapp/assets/manifest.json", "/subapp/assets/../../go.mod", links[0][1] + "-missing"} {
		rr := httptest.NewRecorder()
		a.Assets().ServeHTTP(rr, httptest.NewRequest("GET", url, nil))
		if rr.Code != 404 {
			t.Errorf("unexpected asset exposed: %s", url)
		}
	}
	rr := httptest.NewRecorder()
	a.Assets().ServeHTTP(rr, httptest.NewRequest("POST", links[0][1], nil))
	if rr.Code != 405 || rr.Header().Get("Allow") != "GET, HEAD" {
		t.Fatal("method contract")
	}
}
