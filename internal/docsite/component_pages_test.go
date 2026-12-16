package docsite

import (
	antgo "github.com/haokejie/antgo-ui"
	"html"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestComponentPagesHaveNavigationAndRealDemos(t *testing.T) {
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
	get := func(path string) string {
		t.Helper()
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, httptest.NewRequest("GET", path, nil))
		if rr.Code != 200 {
			t.Fatalf("%s returned %d\n%.500s", path, rr.Code, rr.Body.String())
		}
		return rr.Body.String()
	}
	section := func(body, start, end string) string {
		t.Helper()
		_, tail, found := strings.Cut(body, start)
		if !found {
			t.Fatalf("missing section %q", start)
		}
		part, _, found := strings.Cut(tail, end)
		if !found {
			t.Fatalf("missing section end %q", end)
		}
		return part
	}
	home := get("/")
	sidebar := section(home, `aria-label="文档目录"`, "</aside>")
	cards := section(home, `class="component-links"`, "</div>")
	seen := map[string]bool{}
	heading := regexp.MustCompile(`(?s)<h1[^>]*>(.*?)</h1>`)
	for _, page := range componentPages {
		if seen[page.Path] {
			t.Fatalf("duplicate component route %s", page.Path)
		}
		seen[page.Path] = true
		link := `href="` + page.Path + `">` + html.EscapeString(page.Label) + "</a>"
		if !strings.Contains(sidebar, link) || !strings.Contains(cards, link) {
			t.Fatalf("%s missing from sidebar or homepage", page.Label)
		}
		body := get(page.Path)
		main := section(body, `id="main"`, "</main>")
		h1 := heading.FindStringSubmatch(main)
		name := strings.Fields(page.Label)[0]
		if len(h1) != 2 || !strings.Contains(h1[1], name) {
			t.Fatalf("%s did not render its own heading", page.Path)
		}
		active := section(body, `aria-label="文档目录"`, "</aside>")
		if strings.Count(active, `class="active"`) != 1 || !strings.Contains(active, `class="active" href="`+page.Path+`"`) {
			t.Fatalf("%s did not select its sidebar entry", page.Path)
		}
	}
}
