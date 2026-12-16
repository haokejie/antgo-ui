package input_test

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestSearchUsesOnlyDeclaredRootSize(t *testing.T) {
	for _, tc := range []struct {
		provider, compact config.Size
		local, want       string
	}{
		{"", "", "", ""},
		{config.Middle, "", "", "middle"},
		{config.Medium, "", "", "medium"},
		{config.Large, config.Small, "", "small"},
		{config.Large, config.Small, "middle", "middle"},
	} {
		body := input.Search(input.SearchProps{Props: input.Props{ID: "query", Size: tc.local}})
		if tc.compact != "" {
			body = space.Compact(space.CompactProps{Size: tc.compact}, body)
		}
		s, _, err := searchBody(t, config.Props{ComponentSize: tc.provider}, body)
		if err != nil {
			t.Fatal(tc, err)
		}
		root := regexp.MustCompile(`<div[^>]*id="query-search"[^>]*>`).FindString(s)
		cls := regexp.MustCompile(`\sclass="([^"]*)"`).FindStringSubmatch(root)
		if len(cls) != 2 {
			t.Fatal(tc, root)
		}
		for _, size := range []string{"middle", "medium", "large", "small"} {
			if strings.Contains(cls[1], "ant-input-search-"+size) != (tc.want == size) {
				t.Fatalf("size %+v yielded %q", tc, cls[1])
			}
		}
	}
}

func TestSearchAddonAfterIsIndependentCompactSibling(t *testing.T) {
	for _, tc := range []struct {
		kind  string
		enter any
	}{
		{"standard", content.Text("Go")},
		{"antd", button.New(button.Props{Attrs: templ.Attributes{"aria-label": "Find"}}, antgo.Text("Go"))},
		{"native", element.HTML("button")(templ.Attributes{"aria-label": "Find"}, antgo.Text("Go"))},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			s, cfg, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{
				Props:       input.Props{ID: "query", Variant: config.Filled, Attrs: templ.Attributes{"aria-label": "Query", "data-qa": "outer"}},
				EnterButton: tc.enter,
				AddonAfter:  button.New(button.Props{ID: "more", Attrs: templ.Attributes{"aria-label": "More"}}, antgo.Text("More")),
			}))
			if err != nil {
				t.Fatal(err)
			}
			tags := regexp.MustCompile(`<button[^>]*>`).FindAllString(s, -1)
			if len(tags) != 2 || cfg.Search.Kind != tc.kind || cfg.Search.ButtonID != "query-search-button" {
				t.Fatalf("%s %v", cfg.Search.Kind, tags)
			}
			if !strings.Contains(tags[0], `data-antgo-search-control="`+tc.kind+`"`) || strings.Contains(tags[0], "ant-btn-compact-last-item") || tc.kind != "standard" && !strings.Contains(tags[0], `aria-label="Find"`) {
				t.Fatal(tags[0])
			}
			if tc.kind != "native" {
				cls := regexp.MustCompile(`\sclass="([^"]*)"`).FindStringSubmatch(tags[0])
				if len(cls) != 2 || !slices.Contains(strings.Fields(cls[1]), "ant-input-search-btn") || strings.Count(cls[1], "ant-input-search-btn") != 2 || strings.Count(cls[1], "ant-input-search-btn-filled") != 1 {
					t.Fatal(tags[0])
				}
			}
			if !strings.Contains(tags[1], `id="more"`) || !strings.Contains(tags[1], `aria-label="More"`) || !strings.Contains(tags[1], "ant-btn-compact-last-item") || strings.Contains(tags[1], "data-antgo-search-control") {
				t.Fatal(tags[1])
			}
			if strings.Count(s, `aria-label="Query"`) != 1 || strings.Count(s, `data-qa="outer"`) != 1 {
				t.Fatal(s)
			}
		})
	}
}

func TestSearchEmptyLabelsHaveNoContentWrapper(t *testing.T) {
	for _, label := range []any{false, content.Null(), content.Text("")} {
		for _, loading := range []bool{false, true} {
			s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{EnterButton: label, Loading: loading, AddonAfter: content.Number(0)}))
			if err != nil {
				t.Fatal(err)
			}
			tag := regexp.MustCompile(`<button[^>]*>`).FindString(s)
			if strings.Contains(s, `data-antgo-button-part="content"`) || strings.Contains(tag, "ant-btn-icon-only") != (loading || label == false) || !strings.Contains(tag, "ant-btn-compact-last-item") {
				t.Fatal(label, loading, tag)
			}
		}
	}
}
func TestSearchScalarLabelsDoNotAddContentSpan(t *testing.T) {
	for _, label := range []any{true, content.Number(0), content.Number(17)} {
		s, _, err := searchBody(t, config.Props{}, input.Search(input.SearchProps{Props: input.Props{ID: "scalar"}, EnterButton: label}))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(s, `data-antgo-button-scalar="true"`) || strings.Contains(s, `data-antgo-button-part="content"`) {
			t.Fatal("unexpected span", s)
		}
		if n, ok := label.(content.Node); ok && n.NumberValue() == 0 && !strings.Contains(s, "</template>0</button>") {
			t.Fatal("zero must be a direct text node", s)
		}
	}
}
