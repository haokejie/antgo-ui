package grid_test

import (
	"bytes"
	"context"
	"encoding/json"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func prepare(t *testing.T, settings config.Props, node templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: settings}, node)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err == nil {
		err = page.Head().Render(context.Background(), &head)
	}
	return body.String(), head.String(), err
}
func configs(t *testing.T, body string) map[string]protocol.GridConfig {
	t.Helper()
	result := map[string]protocol.GridConfig{}
	for _, match := range regexp.MustCompile(`<(?:div|template) id="([^"]+)"[^>]*data-antgo-component="grid"[^>]*data-antgo-props="([^"]+)"`).FindAllStringSubmatch(body, -1) {
		c, err := protocol.Decode[protocol.GridConfig]("GridConfig", []byte(html.UnescapeString(match[2])))
		if err != nil {
			t.Fatal(err)
		}
		result[match[1]] = c
	}
	return result
}
func properties(t *testing.T, c protocol.GridConfig, key string) semantic.Style {
	t.Helper()
	for _, s := range c.Semantics {
		if s.Key == key {
			return s.Styles[0].Properties
		}
	}
	t.Fatal("missing state", key)
	return nil
}
func TestRowSSRHighestGutterAndResponsiveStateFallback(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "r", Gutter: [2]any{grid.Responsive[any]{grid.XS: 8, grid.MD: 24, grid.XXXL: 48}, 12}, Align: grid.Responsive[string]{grid.XS: "top", grid.MD: "bottom"}}, grid.Col(grid.ColProps{ID: "c", Span: 12})))
	if err != nil {
		t.Fatal(err)
	}
	cs := configs(t, body)
	if cs["r"].Semantics[0].ClassNames["root"] != "" || properties(t, cs["r"], "ssr")["margin-inline"] != "-24px" || properties(t, cs["c"], "ssr")["padding-inline"] != "24px" {
		t.Fatal(cs)
	}
	if properties(t, cs["r"], "xs")["margin-inline"] != "-4px" || properties(t, cs["r"], "sm")["margin-inline"] != "" || properties(t, cs["r"], "sm-xs")["margin-inline"] != "-4px" || properties(t, cs["r"], "md")["margin-inline"] != "-12px" {
		t.Fatal(cs["r"])
	}
	if properties(t, cs["r"], "none")["row-gap"] != "12px" {
		t.Fatal(cs["r"])
	}
}
func TestColumnClassPresenceCascadeAndResponsivePrimitiveStrings(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, antgo.Group(grid.Col(grid.ColProps{ID: "number", Span: 0, Push: 0, XS: grid.ColSize{Span: 6, Push: 6, Order: 0}, SM: "12"}), grid.Col(grid.ColProps{ID: "string", Span: "0", Push: "0", XS: grid.ColSize{Span: "6", Push: 6}})))
	if err != nil {
		t.Fatal(err)
	}
	cs := configs(t, body)
	if strings.Contains(cs["number"].BaseClass, "ant-col-push-0") || !strings.Contains(cs["number"].BaseClass, "ant-col-xs-order-0") || strings.Contains(cs["number"].BaseClass, "ant-col-sm-12") {
		t.Fatal(cs["number"])
	}
	if cs["number"].Rules[1].Properties["inset-inline-start"] != "25%" || cs["string"].Rules[1].Properties["inset-inline-start"] != "auto" {
		t.Fatal(cs)
	}
}
func TestFlexAndNativeDeclarationOrder(t *testing.T) {
	body, head, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "r", Gutter: 16, Wrap: option.Some(false), Style: semantic.Style{"margin": "3px", "margin-inline": "7px"}}, grid.Col(grid.ColProps{ID: "c", Flex: 0, SM: grid.ColSize{Flex: 2}, Style: semantic.Style{"padding": "3px", "padding-inline-start": "9px", "--ant-col-sm-flex": "9 9 auto"}})))
	if err != nil {
		t.Fatal(err)
	}
	cs := configs(t, body)
	if properties(t, cs["c"], "ssr")["flex"] != "0 0 auto" || properties(t, cs["c"], "ssr")["min-width"] != "0px" || cs["c"].Variables["sm"] != "2 2 auto" {
		t.Fatal(cs["c"])
	}
	if !strings.Contains(head, "margin-inline:7px;margin:3px;") || !strings.Contains(head, "padding-inline:8px;flex:0 0 auto;min-width:0px;--ant-col-sm-flex:9 9 auto;padding:3px;padding-inline-start:9px;") {
		t.Fatal(head)
	}
	if strings.LastIndex(head, "--ant-col-sm-flex:2 2 auto") < strings.LastIndex(head, "--ant-col-sm-flex:9 9 auto") {
		t.Fatal(head)
	}
}
func TestNestedRowClearsGutterAndPreservesBothLayoutCapsules(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		row := gridcontext.Current(ctx)
		if row == nil || row.Owner != "inner" {
			t.Fatal(row)
		}
		return antgo.Region("target", grid.Col(grid.ColProps{ID: "leaf", Span: 12})).Render(ctx, w)
	})
	body, _, err := prepare(t, config.Props{}, space.Compact(space.CompactProps{Size: config.Small}, grid.Row(grid.RowProps{ID: "outer", Gutter: 24}, grid.Row(grid.RowProps{ID: "inner"}, child))))
	if err != nil || calls != 1 {
		t.Fatal(err, calls)
	}
	cs := configs(t, body)
	if properties(t, cs["leaf"], "ssr")["padding-inline"] != "" {
		t.Fatal(cs["leaf"])
	}
	match := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal(body)
	}
	var layout protocol.LayoutContext
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &layout); err != nil {
		t.Fatal(err)
	}
	if layout.Grid == nil || layout.Grid.Owner != "inner" || layout.Compact == nil || layout.Compact.Size != "small" {
		t.Fatal(layout)
	}
}
func TestObserverModelAndOnePassChildren(t *testing.T) {
	screens := state.New("screens", grid.Screens{})
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	body, _, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "r"}, child, grid.Observe(grid.ObserveProps{ID: "observe", Bind: state.Bind(screens)}), grid.Col(grid.ColProps{}, child)))
	if err != nil || calls != 2 {
		t.Fatal(err, calls)
	}
	c := configs(t, body)["observe"]
	if c.Binding == nil || c.Binding.Model != "screens" || len(c.Queries) != 7 || !strings.Contains(body, "<template") {
		t.Fatal(body)
	}
}
func TestFirstNumericMediaProfileAndGridOverridesUseGlobalBreakpoints(t *testing.T) {
	custom := &theme.Config{Token: theme.Token{"screenXSMax": 499, "screenSMMin": 500, "screenSM": 600}}
	body, _, err := prepare(t, config.Props{}, antgo.Group(grid.Col(grid.ColProps{ID: "first", SM: 12}), config.Provider(config.Props{ID: "custom", Theme: custom}, grid.Col(grid.ColProps{ID: "cached", SM: 12}), grid.Col(grid.ColProps{ID: "fresh", PrefixCls: "fresh-col", SM: 12}))))
	if err != nil {
		t.Fatal(err)
	}
	cs := configs(t, body)
	if cs["first"].Media["sm"] != 576 || cs["cached"].Media["sm"] != 576 || cs["fresh"].Media["sm"] != 500 {
		t.Fatal(cs)
	}
	body, _, err = prepare(t, config.Props{Theme: &theme.Config{Components: map[string]theme.Component{"Grid": {Token: theme.Token{"screenSMMin": 500}}}}}, grid.Col(grid.ColProps{ID: "component", SM: 12}))
	if err != nil || configs(t, body)["component"].Media["sm"] != 576 {
		t.Fatal(err, body)
	}
}
func TestBreakpointValidationOnlyWhenObserving(t *testing.T) {
	settings := config.Props{Theme: &theme.Config{Token: theme.Token{"screenSMMin": 577}}}
	if _, _, err := prepare(t, settings, grid.Col(grid.ColProps{Span: 12})); err != nil {
		t.Fatal(err)
	}
	for _, node := range []templ.Component{grid.Row(grid.RowProps{}), grid.Observe(grid.ObserveProps{})} {
		if _, _, err := prepare(t, settings, node); err == nil {
			t.Fatal("unordered observer tokens accepted")
		}
	}
}
func TestInvalidBeforeSelectedChildrenAndNoMutation(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	for _, node := range []templ.Component{grid.Row(grid.RowProps{Gutter: []any{1}}, child), grid.Row(grid.RowProps{Gutter: grid.Responsive[any]{"bad": 8}}, child), grid.Row(grid.RowProps{Gutter: "1px);display:none"}, child), grid.Row(grid.RowProps{Align: "unknown"}, child), grid.Row(grid.RowProps{Wrap: option.Null[bool]()}, child), grid.Col(grid.ColProps{Span: true}, child)} {
		if _, _, err := prepare(t, config.Props{}, node); err == nil {
			t.Fatal("invalid Grid accepted")
		}
	}
	if calls != 0 {
		t.Fatal(calls)
	}
}

func TestResponsiveEmptyStringsOnlyRetainSpanClass(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, grid.Col(grid.ColProps{ID: "c", SM: grid.ColSize{Span: "", Order: "", Offset: "", Push: "", Pull: ""}, MD: grid.ColSize{Order: 0, Offset: 0, Push: 0, Pull: 0}}))
	if err != nil {
		t.Fatal(err)
	}
	classes := configs(t, body)["c"].BaseClass
	if !strings.Contains(classes, "ant-col-sm- ") || strings.Contains(classes, "ant-col-sm-order-") || strings.Contains(classes, "ant-col-sm-offset-") || strings.Contains(classes, "ant-col-sm-push-") || strings.Contains(classes, "ant-col-sm-pull-") || !strings.Contains(classes, "ant-col-md-order-0") {
		t.Fatal(classes)
	}
}

func TestDeclarationSlotsDependOnActualComputedPresence(t *testing.T) {
	_, head, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "r", Style: semantic.Style{"margin": "3px", "margin-inline": "7px", "gap": "3px", "row-gap": "7px"}}, grid.Col(grid.ColProps{ID: "c", Span: 12, Style: semantic.Style{"padding": "3px", "padding-inline": "7px"}})))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(head, "row-gap:7px;gap:3px;margin:3px;margin-inline:7px;") || !strings.Contains(head, "padding:3px;padding-inline:7px;") {
		t.Fatal(head)
	}
}

func TestSSRRetainsClearOperationsAndSeparateLayoutOwnership(t *testing.T) {
	body, head, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "clear-row", Gutter: 16, Style: semantic.Style{"margin-inline-start": ""}}, grid.Col(grid.ColProps{ID: "clear-col", Flex: 2, SM: grid.ColSize{Flex: 3}, Style: semantic.Style{"padding-inline-start": "", "flex-grow": ""}})))
	if err != nil {
		t.Fatal(err)
	}
	cs := configs(t, body)
	for id, clear := range map[string][]string{"clear-row": {"margin-inline-start"}, "clear-col": {"padding-inline-start", "flex-grow"}} {
		styles := cs[id].Semantics[0].Styles[0]
		for _, name := range clear {
			value, present := styles.Properties[name]
			if !present || value != "" || !slices.Contains(styles.Order, name) {
				t.Fatalf("missing ordered clear %s/%s: %+v", id, name, styles)
			}
		}
		semanticID := `id="` + semanticstyles.ID(id) + `" data-antgo-component-style="` + id + `"`
		layoutID := `id="` + semanticstyles.ID(id) + `-layout" data-antgo-component-style="` + id + `:layout"`
		if strings.Count(head, semanticID) != 1 || strings.Count(head, layoutID) != 1 || strings.Index(head, semanticID) > strings.Index(head, layoutID) {
			t.Fatalf("invalid semantic/layout ownership for %s", id)
		}
	}
	// React SSR omits empty declarations; its ready CSSOM later applies the
	// retained clear operations instead of parsing the raw SSR string back.
	if !strings.Contains(head, "margin-inline:-8px;") || !strings.Contains(head, "padding-inline:8px;flex:2 2 auto;") || strings.Contains(head, "margin-inline-start:;") {
		t.Fatal("SSR shorthand source changed", head)
	}
}

func TestGridPreservesExplicitIdentityAndLeavesAutomaticInstancesFresh(t *testing.T) {
	identity := key.String("row-session")
	body, _, err := prepare(t, config.Props{}, antgo.Group(
		grid.Row(grid.RowProps{ID: "stable-row"}),
		grid.Col(grid.ColProps{Ref: grid.NewRef("stable-col")}),
		grid.Observe(grid.ObserveProps{ID: "stable-observer"}),
		grid.Row(grid.RowProps{ID: "keyed-row", Key: identity}),
		grid.Row(grid.RowProps{}),
	))
	if err != nil {
		t.Fatal(err)
	}
	for _, value := range []string{"id-stable-row", "id-stable-col", "id-stable-observer", render.StateKey("keyed-row", identity)} {
		if strings.Count(body, `data-antgo-state-key="`+value+`"`) != 1 {
			t.Fatalf("missing or duplicate Grid identity %q", value)
		}
	}
	if strings.Count(body, `data-antgo-state-key=""`) != 1 {
		t.Fatal("automatic Grid instance acquired a persistent identity")
	}
}

func TestComputedNumberSourcesSurviveCSSStringNormalization(t *testing.T) {
	for _, override := range []bool{false, true} {
		rowStyle := semantic.Style{"gap": "3px"}
		colStyle := semantic.Style{}
		if override {
			rowStyle["row-gap"] = "12px"
			colStyle["min-width"] = "0px"
		}
		body, _, err := prepare(t, config.Props{}, grid.Row(grid.RowProps{ID: "row-number", Gutter: [2]any{0, 12}, Wrap: option.Some(false), Style: rowStyle}, grid.Col(grid.ColProps{ID: "col-number", Flex: 2, Style: colStyle})))
		if err != nil {
			t.Fatal(err)
		}
		cs := configs(t, body)
		for _, item := range []struct{ id, name, value string }{{"row-number", "row-gap", "12px"}, {"col-number", "min-width", "0px"}} {
			style := cs[item.id].Semantics[0].Styles[0]
			if style.Properties[item.name] != item.value || slices.Contains(style.NumberProperties, item.name) == override {
				t.Fatalf("lost numeric/string distinction override=%v: %+v", override, style)
			}
		}
	}
}

func TestRowAndColEmitNativeThemeHashForStaticAndRuntimeStyles(t *testing.T) {
	// Production class tokens captured from the pinned 6.6.7 Row and Col hooks.
	for _, tc := range []struct {
		prefix string
		hashed bool
		want   string
	}{
		{"ant", true, "css-eofgey"},
		{"GridBrand", true, "css-1hn7g1i"},
		{"GridBrand", false, ""},
	} {
		for _, zero := range []bool{false, true} {
			cfg := config.Props{Theme: &theme.Config{Hashed: option.Some(tc.hashed), ZeroRuntime: option.Some(zero), CSSVar: &theme.CSSVar{Prefix: option.Some(tc.prefix), Key: "grid-vars"}}}
			body, _, err := prepare(t, cfg, grid.Row(grid.RowProps{ID: "row", Class: "extra-row"}, grid.Col(grid.ColProps{ID: "col", Class: "extra-col", Span: 12})))
			if err != nil {
				t.Fatal(err)
			}
			for _, id := range []string{"row", "col"} {
				match := regexp.MustCompile(`<div id="` + id + `" class="([^"]+)"`).FindStringSubmatch(body)
				if len(match) != 2 {
					t.Fatal("missing " + id)
				}
				tokens := strings.Fields(match[1])
				for _, name := range []string{"ant-" + id, "extra-" + id, "grid-vars"} {
					if !slices.Contains(tokens, name) {
						t.Fatal(tokens)
					}
				}
				var hashes []string
				for _, name := range tokens {
					if strings.HasPrefix(name, "css-") {
						hashes = append(hashes, name)
					}
				}
				if strings.Join(hashes, " ") != tc.want {
					t.Errorf("%s prefix %q zeroRuntime %v, hashes %q want %q", id, tc.prefix, zero, hashes, tc.want)
				}
			}
		}
	}
}
