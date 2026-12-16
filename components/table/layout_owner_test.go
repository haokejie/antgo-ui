package table

import (
	"bytes"
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"regexp"
	"strings"
	"testing"
)

func TestNestedTableGeometrySurfacesRetainTheirOwnOwner(t *testing.T) {
	type row struct {
		Key string `json:"key"`
	}
	for _, fixedHeader := range []bool{false, true} {
		name := "content"
		if fixedHeader {
			name = "fixed-header"
		}
		t.Run(name, func(t *testing.T) {
			scope := render.NewScope()
			ctx := render.WithScope(t.Context(), scope)
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			innerScroll, outerScroll := &ScrollConfig{X: 300}, &ScrollConfig{X: 900}
			if fixedHeader {
				innerScroll.Y = 80
				outerScroll.Y = 240
			}
			inner := Props[row]{ID: "nested-inner", DataSource: []row{{Key: "inner"}}, Columns: []Column[row]{{Key: "key", DataIndex: "key"}}, Pagination: false, Scroll: innerScroll}
			outer := Props[row]{ID: "nested-outer", DataSource: []row{{Key: "outer"}}, Columns: []Column[row]{{Key: "key", DataIndex: "key"}}, Pagination: false, Scroll: outerScroll, Expandable: Expandable[row, string]{DefaultExpandedRowKeys: option.Some([]string{"outer"}), ExpandedRowRender: func(context.Context, row, int, int, bool) (content.Node, error) { return content.View(New(inner)), nil }}}
			var output bytes.Buffer
			if err = New(outer).Render(ctx, &output); err != nil {
				t.Fatal(err)
			}
			surfaces := []string{"body-table", "content"}
			if fixedHeader {
				surfaces = []string{"body-table", "header-table", "header-holder", "scroll-body"}
			}
			markup, css := output.String(), string(scope.StyleElements("test-nonce"))
			for _, part := range surfaces {
				tags := regexp.MustCompile(`<[^>]+\bdata-antgo-table-`+part+`(?:\s|>)[^>]*>`).FindAllString(markup, -1)
				seen := map[string]bool{}
				for _, tag := range tags {
					for _, owner := range []string{"nested-inner", "nested-outer"} {
						if strings.Contains(tag, `data-antgo-table-geometry-owner="`+owner+`"`) {
							seen[owner] = true
						}
					}
				}
				if !seen["nested-inner"] || !seen["nested-outer"] {
					t.Fatalf("%s surfaces lack their physical Table owner: %v", part, tags)
				}
				for _, owner := range []string{"nested-inner", "nested-outer"} {
					selector := `[id="` + owner + `"] [data-antgo-table-` + part + `][data-antgo-table-geometry-owner="` + owner + `"]{`
					if !strings.Contains(css, selector) {
						t.Fatalf("missing owner-scoped layout rule %s", selector)
					}
					if strings.Contains(css, `[id="`+owner+`"] [data-antgo-table-`+part+`]{`) {
						t.Fatalf("%s layout rule reaches nested Table surfaces", owner)
					}
				}
			}
		})
	}
}
