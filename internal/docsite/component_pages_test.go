package docsite

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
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
	for _, ref := range regexp.MustCompile(`<use href="#(site-icon-[a-z-]+)"`).FindAllStringSubmatch(home, -1) {
		if !strings.Contains(home, `<symbol id="`+ref[1]+`"`) {
			t.Fatalf("missing navigation icon %s", ref[1])
		}
	}
	for _, path := range []string{"/themes", "/themes/region", "/themes/go", "/themes/css-vars"} {
		page := get(path)
		nav := section(page, `aria-label="文档目录"`, "</aside>")
		if strings.Count(nav, `class="active"`) != 1 || !strings.Contains(nav, `class="active" href="`+path+`"`) {
			t.Fatalf("%s did not select its theme guide", path)
		}
		if !strings.Contains(section(page, `id="main"`, "</main>"), `href="/themes/css-vars"`) {
			t.Fatalf("%s is missing the CSS variable guide", path)
		}
	}
	overview := get(overviewRoute)
	sidebar := section(overview, `aria-label="文档目录"`, "</aside>")
	gallery := section(overview, `id="main"`, "</main>")
	cards := section(home, `class="component-links"`, "</div>")
	for path, id := range map[string]string{
		"/components/button?example=types":                           "button-types",
		"/components/float-button?example=buttons":                   "float-buttons",
		"/components/float-button?example=float-buttons":             "float-buttons",
		"/components/spin/defaults?example=default-priority":         "spin-default-priority",
		"/components/switch?example=wave-demo":                       "wave-demo",
		"/components/carousel?example=workflow-display-demo":         "workflow-display-demo",
		"/components/table?example=capability-query-edit&csp=strict": "capability-query-edit",
	} {
		body := get(path)
		if strings.Count(body, `class="demo-stage"`) != 1 || !strings.Contains(body, `id="`+id+`"`) {
			t.Fatalf("%s did not isolate %s", path, id)
		}
	}
	seen := map[string]bool{}
	heading := regexp.MustCompile(`(?s)<h1[^>]*>(.*?)</h1>`)
	for _, page := range componentPages {
		if seen[page.Path] {
			t.Fatalf("duplicate component route %s", page.Path)
		}
		seen[page.Path] = true
		link := `href="` + page.Path + `">` + html.EscapeString(page.Label) + "</a>"
		sideLink := `href="` + page.Path + `">` + page.Name() + ` <span>` + page.Subtitle() + `</span></a>`
		if !strings.Contains(sidebar, sideLink) || !strings.Contains(cards, link) || !strings.Contains(gallery, `href="`+page.Path+`"`) {
			t.Fatalf("%s missing from sidebar, catalog or homepage", page.Label)
		}
		if !strings.Contains(gallery, `src="`+page.Cover()+`"`) || !strings.Contains(get(page.Cover()), "<svg") {
			t.Fatalf("%s missing its catalog illustration", page.Label)
		}
		body := get(page.Path)
		if !strings.Contains(body, "<pre") || !strings.Contains(body, "<code>") {
			t.Fatalf("%s is missing its Go example", page.Path)
		}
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

func TestComponentExampleKeepsExistingSuffixBeforeLiteralID(t *testing.T) {
	scenes := []demos.Scenario{{ID: "button-large"}, {ID: "button-button-large"}, {ID: "first-name"}, {ID: "second-name"}}
	for _, tc := range []struct{ name, want string }{
		{"large", "button-large"},
		{"button-large", "button-button-large"},
		{"first-name", "first-name"},
		{"name", ""},
		{"missing", ""},
	} {
		match, found := componentExample("/components/button", tc.name, scenes)
		if match.ID != tc.want || found != (tc.want != "") {
			t.Errorf("example %q: got %q (%t), want %q", tc.name, match.ID, found, tc.want)
		}
	}
}
