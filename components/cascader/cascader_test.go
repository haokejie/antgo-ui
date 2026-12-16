package cascader

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func testRender(t *testing.T, component templ.Component) (string, *render.Scope, error) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var body bytes.Buffer
	e = component.Render(ctx, &body)
	return body.String(), scope, e
}
func testConfig(t *testing.T, body, component string) map[string]json.RawMessage {
	t.Helper()
	pattern := `<(?:template|div)[^>]*data-antgo-component="` + component + `"[^>]*data-antgo-props="([^"]*)"`
	match := regexp.MustCompile(pattern).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatalf("missing %s configuration: %s", component, body)
	}
	var out map[string]json.RawMessage
	if e := json.Unmarshal([]byte(html.UnescapeString(match[1])), &out); e != nil {
		t.Fatal(e)
	}
	return out
}
func testOptions() []Option {
	return []Option{{Value: "root", Label: content.Text("Root"), Children: []Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Beta")}}}}
}
func TestSSRSingleMultipleAndPanelUseOnePathOwner(t *testing.T) {
	for _, tc := range []struct {
		name      string
		component templ.Component
		panel     bool
	}{
		{"single", New(Props[string]{ID: "single", Bind: state.Bind(state.New("single-path", []string{"root", "a"})), Options: testOptions()}), false},
		{"multiple", Multiple(MultipleProps[string]{ID: "multiple", Bind: state.Bind(state.New("multiple-path", [][]string{{"root", "a"}})), Options: testOptions()}), false},
		{"panel", Panel(PanelProps[string]{ID: "panel", Bind: state.Bind(state.New("panel-path", []string{"root", "a"})), Options: testOptions()}), true},
		{"multiple-panel", MultiplePanel(MultiplePanelProps[string]{ID: "multiple-panel", Bind: state.Bind(state.New("multiple-panel-path", [][]string{{"root", "a"}})), Options: testOptions()}), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body, scope, e := testRender(t, tc.component)
			if e != nil {
				t.Fatal(e)
			}
			c := testConfig(t, body, "cascader")
			var binding protocol.ValueBinding
			if e = json.Unmarshal(c["binding"], &binding); e != nil || binding.Model == "" {
				t.Fatalf("missing actual path binding: %s %v", c["binding"], e)
			}
			if len(scope.Models()) != 1 {
				t.Fatalf("model count=%d", len(scope.Models()))
			}
			if slices.Contains(scope.Resources(), "selectbox") == tc.panel {
				t.Fatalf("invalid Select resource ownership: %v", scope.Resources())
			}
			if tc.panel {
				if strings.Contains(body, `<input`) {
					t.Fatal("Panel created an input")
				}
			} else {
				child := testConfig(t, body, "selectbox")
				if string(child["options"]) != "[]" {
					t.Fatalf("fabricated Select options: %s", child["options"])
				}
				if _, ok := child["binding"]; ok {
					t.Fatal("Select created a second path binding")
				}
			}
		})
	}
}
func TestSSRPreservesAbsentNullAndEmptyPath(t *testing.T) {
	for _, tc := range []struct {
		name   string
		value  option.Value[[]string]
		want   string
		exists bool
	}{{"absent", option.Value[[]string]{}, "", false}, {"null", option.Null[[]string](), "null", true}, {"empty", option.Some([]string{}), "[]", true}} {
		t.Run(tc.name, func(t *testing.T) {
			body, _, e := testRender(t, New(Props[string]{ID: "presence", Value: tc.value, Options: testOptions()}))
			if e != nil {
				t.Fatal(e)
			}
			c := testConfig(t, body, "cascader")
			got, exists := c["value"]
			if exists != tc.exists || string(got) != tc.want {
				t.Fatalf("value=%s, exists=%v", got, exists)
			}
		})
	}
}
func TestSSRNamedFormClaimsPathOnceAndKeepsNativeInputAttributes(t *testing.T) {
	type values struct {
		Path []string `json:"path"`
	}
	ref := form.NewRef("cascader-form", option.Some(values{Path: []string{"root", "a"}}))
	body, scope, e := testRender(t, form.New(form.Props[values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("path"), Label: "Path"}, New(Props[string]{ID: "form-path", Options: testOptions()}))))
	if e != nil {
		t.Fatal(e)
	}
	c := testConfig(t, body, "cascader")
	if string(c["value"]) != `["root","a"]` {
		t.Fatalf("Form path=%s", c["value"])
	}
	if len(scope.Models()) != 1 {
		t.Fatalf("Form created %d models", len(scope.Models()))
	}
	if !strings.Contains(body, `id="form-path"`) || !strings.Contains(body, `data-antgo-field-control="form-path"`) || !strings.Contains(body, `aria-labelledby=`) {
		t.Fatal("native Form input attributes missing")
	}
}
func TestSSRFiniteOptionGoContentUsesItsActualRoleOnce(t *testing.T) {
	seen := map[string]int{}
	callback := func(ctx context.Context, info OptionRenderInfo) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Part != "option" || role.PhysicalOwner == "" || role.Owner != "content-cascader" {
			return content.Node{}, fmt.Errorf("missing actual option role")
		}
		seen[role.PhysicalOwner]++
		component := input.New(input.Props{ID: role.PhysicalOwner + "-input", Bind: state.Bind(state.New(role.PhysicalOwner+"-model", "seed"))})
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			actual, ok := ContentRole(ctx)
			if !ok || actual.PhysicalOwner != role.PhysicalOwner {
				return fmt.Errorf("changed role before content render")
			}
			return component.Render(ctx, w)
		})), nil
	}
	body, scope, e := testRender(t, New(Props[string]{ID: "content", Options: testOptions(), OptionRender: callback}))
	if e != nil {
		t.Fatal(e)
	}
	if len(seen) != 3 || len(scope.Models()) != 3 {
		t.Fatalf("roles=%v models=%d", seen, len(scope.Models()))
	}
	for owner, count := range seen {
		if count != 1 {
			t.Fatalf("source %s rendered %d times", owner, count)
		}
	}
	if strings.Contains(body, ` style="`) {
		t.Fatal("inline style escaped CSP ownership")
	}
}
func TestPanelIgnoresOrdinaryCascaderProviderClassAndSemantics(t *testing.T) {
	provider := &config.CascaderConfig{Config: semantic.Config{Class: "provider-cascader", ClassNames: semantic.ClassNames{"root": "provider-root"}, Styles: semantic.Styles{"root": {"color": "red"}}}}
	body, _, e := testRender(t, config.Provider(config.Props{Cascader: provider}, Panel(PanelProps[string]{ID: "standalone", Class: "panel-local", Options: testOptions(), Style: semantic.Style{"width": "240px"}})))
	if e != nil {
		t.Fatal(e)
	}
	c := testConfig(t, body, "cascader")
	if strings.Contains(string(c["semantics"]), "provider-root") || string(c["callerClass"]) != `"panel-local"` {
		t.Fatal("Panel consumed ordinary provider semantics")
	}
}
func TestSSRRichSearchUsesFinitePhysicalLabelSources(t *testing.T) {
	calls := 0
	label := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := ContentRole(ctx)
		if !ok || role.PhysicalOwner == "" {
			return fmt.Errorf("missing rich-label role")
		}
		calls++
		_, e := io.WriteString(w, "<b>Rich root</b>")
		return e
	}))
	options := testOptions()
	options[0].Label = label
	body, _, e := testRender(t, New(Props[string]{ID: "rich-search", Options: options, ShowSearch: true, SearchValue: option.Some("Al"), DefaultOpen: option.Some(true)}))
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(body, `<b>Rich root</b> / <span class="ant-cascader-menu-item-keyword">Al</span>pha`) {
		t.Fatal("original rich search path/highlight missing")
	}
	if calls != 7 {
		t.Fatalf("rich source ran %d times, want seven physical roles", calls)
	}
}
func TestSSRRendererPreparesCustomTagsAndSearchUnderActualRoles(t *testing.T) {
	tagCalls := 0
	tagged, e := NewRenderer[string]("/events/cascader-test-tag", MultipleProps[string]{ID: "tagged", Options: testOptions(), DefaultValue: option.Some([][]string{{"root", "a"}}), TagRender: func(ctx context.Context, info TagRenderInfo) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Part != "tag" {
			return content.Node{}, fmt.Errorf("missing tag role")
		}
		tagCalls++
		raw, e := info.OnClose.JSON(ctx)
		if e != nil {
			return content.Node{}, e
		}
		if !strings.Contains(string(raw), `"target":"tagged"`) || !strings.Contains(string(raw), `"action":"remove"`) {
			return content.Node{}, fmt.Errorf("tag close does not address actual Select")
		}
		return content.Text("Custom tag"), nil
	}}, RendererConfig{Version: "test-v1"})
	if e != nil {
		t.Fatal(e)
	}
	body, _, e := testRender(t, tagged.Cascader())
	if e != nil {
		t.Fatal(e)
	}
	if tagCalls != 1 || !strings.Contains(body, `data-antgo-select-custom-tag`) || !strings.Contains(body, "Custom tag") {
		t.Fatal("custom tag source did not reach BaseSelect")
	}
	searchCalls := 0
	searched, e := NewRenderer[string]("/events/cascader-test-search", Props[string]{ID: "searched", Options: testOptions(), SearchValue: option.Some("Al"), DefaultOpen: option.Some(true), ShowSearch: SearchConfig{Render: func(ctx context.Context, info SearchRenderInfo) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Part != "search" || info.InputValue != "Al" {
			return content.Node{}, fmt.Errorf("missing actual search context")
		}
		searchCalls++
		return content.Text("Custom search"), nil
	}}}, RendererConfig{Version: "test-v1"})
	if e != nil {
		t.Fatal(e)
	}
	body, _, e = testRender(t, searched.Cascader())
	if e != nil {
		t.Fatal(e)
	}
	if searchCalls != 1 || !strings.Contains(body, "Custom search") {
		t.Fatal("custom search source missing")
	}
}
func TestPopupOriginMayBeOmittedButNotRenderedTwice(t *testing.T) {
	for _, twice := range []bool{false, true} {
		component := New(Props[string]{ID: "origin", Options: testOptions(), PopupRender: func(_ context.Context, info PopupRenderInfo) (templ.Component, error) {
			if twice {
				return group(info.Origin, info.Origin), nil
			}
			return nil, nil
		}})
		_, _, e := testRender(t, component)
		if twice {
			if e == nil || !strings.Contains(e.Error(), "only render once") {
				t.Fatalf("duplicate Origin accepted: %v", e)
			}
		} else if e != nil {
			t.Fatal(e)
		}
	}
}
