package tooltip_test

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/internal/protocol"
	renderinternal "github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"math"
	"os"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func tooltipConfigs(t *testing.T, rendered string) map[string]protocol.TooltipConfig {
	t.Helper()
	out := map[string]protocol.TooltipConfig{}
	for _, match := range regexp.MustCompile(`<template id="([^"]+)"[^>]*data-antgo-props="([^"]+)"`).FindAllStringSubmatch(rendered, -1) {
		if strings.Contains(match[0], "data-antgo-tooltip-provider=") {
			continue
		}
		v, err := protocol.Decode[protocol.TooltipConfig]("TooltipConfig", []byte(html.UnescapeString(match[2])))
		if err != nil {
			t.Fatal(err)
		}
		out[match[1]] = v
	}
	return out
}

func TestEmptyTitleMasksVisibilityWithoutDiscardingRawOpen(t *testing.T) {
	title := state.New("latent-title", "")
	rendered, err := render(t, tooltip.New(tooltip.Props{ID: "latent", BindTitle: state.Bind(title), DefaultOpen: option.Some(true)}))
	if err != nil {
		t.Fatal(err)
	}
	c := tooltipConfigs(t, rendered)["latent"]
	if !c.Open || c.Controlled || c.HasTitle || c.TitleBinding == nil || strings.Contains(rendered, `aria-describedby=`) || strings.Contains(rendered, `class="ant-tooltip-open"`) {
		t.Fatalf("raw/default state and visible state were conflated: %#v %s", c, rendered)
	}
}

func TestUniqueLogicalProvidersDoNotFollowThemeOrDefaultsReplacement(t *testing.T) {
	member := func(id string) templ.Component { return tooltip.New(tooltip.Props{ID: id, Title: content.Text(id)}) }
	for _, root := range []bool{false, true} {
		t.Run(fmt.Sprint(root), func(t *testing.T) {
			app, err := antgo.New(antgo.Options{})
			if err != nil {
				t.Fatal(err)
			}
			defaults := config.Props{ID: "outer", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}}
			body := antgo.Group(member("direct"),
				config.Provider(config.Props{ID: "theme", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}}, member("themed")),
				config.Provider(config.Props{ID: "empty", Tooltip: &config.TooltipConfig{}}, member("empty-member")),
				config.Provider(config.Props{ID: "off", Tooltip: &config.TooltipConfig{Unique: option.Some(false)}}, member("off-member")),
				config.Provider(config.Props{ID: "inner", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}}, member("inner-member")),
				tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "explicit"}, member("explicit-member"), tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "disabled", Disabled: true}, member("disabled-member"))),
				antgo.Region("unique-region", member("region-member")),
			)
			page := antgo.PageProps{}
			outer := "config:outer"
			if root {
				defaults.ID = ""
				page.Config = defaults
				outer = "config:" + config.RootScope
			} else {
				body = config.Provider(defaults, body)
			}
			prepared, err := app.Prepare(t.Context(), page, body)
			if err != nil {
				t.Fatal(err)
			}
			var b bytes.Buffer
			if err = prepared.Body().Render(t.Context(), &b); err != nil {
				t.Fatal(err)
			}
			rendered := b.String()
			controls := tooltipConfigs(t, rendered)
			for _, id := range []string{"direct", "themed", "empty-member", "off-member", "region-member"} {
				if controls[id].Unique != outer {
					t.Errorf("%s group=%q want %q", id, controls[id].Unique, outer)
				}
			}
			if controls["inner-member"].Unique != "config:inner" || controls["explicit-member"].Unique != "explicit:explicit" || controls["disabled-member"].Unique != "" {
				t.Fatal(controls)
			}
			match := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(rendered)
			if len(match) != 2 {
				t.Fatal("missing Region context")
			}
			layout, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(html.UnescapeString(match[1])))
			if err != nil || layout.TooltipUnique != outer {
				t.Fatalf("Region lost logical group: %#v %v", layout, err)
			}
		})
	}
}

func render(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	app, e := antgo.New(antgo.Options{})
	if e != nil {
		return "", e
	}
	p, e := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if e != nil {
		return "", e
	}
	var b bytes.Buffer
	e = p.Body().Render(t.Context(), &b)
	return b.String(), e
}

type nativeNode struct {
	Tag      string
	Attrs    map[string]string
	Text     string
	Children []*nativeNode
}

var inert = regexp.MustCompile(`(?s)<template\b[^>]*>.*?</template>`)

func tree(t *testing.T, html string) *nativeNode {
	t.Helper()
	html = inert.ReplaceAllString(html, "")
	d := xml.NewDecoder(strings.NewReader(html))
	d.Strict = false
	d.AutoClose = xml.HTMLAutoClose
	d.Entity = xml.HTMLEntity
	var root *nativeNode
	var stack []*nativeNode
	for {
		tok, err := d.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		switch v := tok.(type) {
		case xml.StartElement:
			attrs := map[string]string{}
			for _, a := range v.Attr {
				attrs[strings.ToLower(a.Name.Local)] = a.Value
			}
			if root == nil && attrs["id"] != "native-host" {
				continue
			}
			n := &nativeNode{Tag: v.Name.Local, Attrs: map[string]string{}}
			for k, x := range attrs {
				if strings.HasPrefix(k, "data-antgo-") || k == "style" {
					continue
				}
				if k == "class" {
					cs := []string{}
					for _, cl := range strings.Fields(x) {
						if cl == "native-tooltip" || cl == "antgo" || strings.HasPrefix(cl, "css-") {
							continue
						}
						cs = append(cs, cl)
					}
					slices.Sort(cs)
					x = strings.Join(cs, " ")
					if x == "" {
						continue
					}
				}
				if k == "disabled" {
					x = ""
				}
				n.Attrs[k] = x
			}
			if root == nil {
				root = n
			} else {
				stack[len(stack)-1].Children = append(stack[len(stack)-1].Children, n)
			}
			stack = append(stack, n)
		case xml.CharData:
			if len(stack) > 0 {
				stack[len(stack)-1].Text += string(v)
			}
		case xml.EndElement:
			if len(stack) > 0 {
				stack = stack[:len(stack)-1]
				if len(stack) == 0 {
					return root
				}
			}
		}
	}
	t.Fatal("missing native Tooltip host")
	return nil
}

func TestNativeSSR(t *testing.T) {
	raw, e := os.ReadFile("../../tests/conformance/tooltip.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		SSR struct {
			Cases []struct {
				ID, RawHTML string
				Input       json.RawMessage
			}
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.SSR.Cases) != 158 {
		t.Fatal(len(f.SSR.Cases))
	}
	for _, c := range f.SSR.Cases {
		t.Run(c.ID, func(t *testing.T) {
			node, e := demos.TooltipAuditComponent(c.Input)
			if e != nil {
				t.Fatal(e)
			}
			got, e := render(t, node)
			if e != nil {
				t.Fatal(e)
			}
			actual, expected := tree(t, got), tree(t, c.RawHTML)

			if len(expected.Children) > 0 && expected.Children[0].Attrs["id"] == "" {
				delete(actual.Children[0].Attrs, "id")
			}

			if !reflect.DeepEqual(actual, expected) {
				a, _ := json.Marshal(actual)
				b, _ := json.Marshal(expected)
				t.Fatalf("actual %s\nexpected %s", a, b)
			}
		})
	}
}
func TestNativeTokens(t *testing.T) {
	raw, e := os.ReadFile("../../tests/conformance/tooltip.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		Tokens struct {
			Cases []struct {
				Name          string
				Parent, Local json.RawMessage
				Expected      map[string]theme.Token
			}
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.Tokens.Cases) != 55 {
		t.Fatal(len(f.Tokens.Cases))
	}
	for _, c := range f.Tokens.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var local theme.Config
			if e := json.Unmarshal(c.Local, &local); e != nil {
				t.Fatal(e)
			}
			var parent *theme.Resolved
			if len(c.Parent) > 0 && string(c.Parent) != "null" {
				var p theme.Config
				if e := json.Unmarshal(c.Parent, &p); e != nil {
					t.Fatal(e)
				}
				r, e := theme.Resolve(p, nil)
				if e != nil {
					t.Fatal(e)
				}
				parent = &r
			}
			got, e := theme.Resolve(local, parent)
			if e != nil {
				t.Fatal(e)
			}
			a, _ := json.Marshal(got.Components["Tooltip"])
			b, _ := json.Marshal(c.Expected["Tooltip"])
			if string(a) != string(b) {
				t.Fatalf("got %s want %s", a, b)
			}
		})
	}
}

func TestFinitePreparationAndPreflight(t *testing.T) {
	calls, trigger := 0, 0
	c := tooltip.New(tooltip.Props{ID: "prepared", PrepareTitle: func() templ.Component { calls++; return templ.NopComponent }, RenderTrigger: func(a templ.Attributes, c templ.Component) templ.Component {
		trigger++
		return element.HTML("button")(a, c)
	}})
	if _, err := render(t, c); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || trigger != 1 {
		t.Fatal(calls, trigger)
	}
	for _, p := range []tooltip.Props{{Placement: "bad"}, {Align: tooltip.Align{Offset: []any{"bad", 0}}}, {Align: tooltip.Align{Overflow: &tooltip.Overflow{ShiftX: "bad"}}}, {Align: tooltip.Align{Overflow: &tooltip.Overflow{ShiftY: math.Inf(1)}}}, {Trigger: []string{"unknown"}}, {Styles: semantic.Styles{"unknown": {"color": "red"}}}} {
		calls := 0
		p.Title = content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
		p.RenderTrigger = func(a templ.Attributes, c templ.Component) templ.Component {
			calls++
			return element.HTML("span")(a, c)
		}
		if _, err := render(t, tooltip.New(p)); err == nil {
			t.Fatal("invalid descriptor accepted")
		}
		if calls != 0 {
			t.Fatal("business renderer called before failed admission", calls)
		}
	}
}
func TestNullOpenAndArrowProviderMerge(t *testing.T) {
	html, err := render(t, config.Provider(config.Props{Tooltip: &config.TooltipConfig{Arrow: option.Some(false), PointAtCenter: option.Some(true)}}, tooltip.New(tooltip.Props{ID: "null-open", Title: content.Text("x"), Open: option.Null[bool](), DefaultOpen: option.Some(true), Arrow: option.Null[bool]()})))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(html, `aria-describedby=`) {
		t.Fatal("controlled null open inherited defaultOpen")
	}
	if !strings.Contains(html, `&#34;showArrow&#34;:false`) || !strings.Contains(html, `&#34;pointAtCenter&#34;:true`) {
		t.Fatal(html)
	}
}

func TestNumericOverflowAndResolverSnapshots(t *testing.T) {
	original := &tooltip.Overflow{AdjustX: 0, AdjustY: false, ShiftX: 40}
	p := tooltip.Props{Overflow: original, Title: content.Text("x"), ResolveSemantic: func(i semantic.Info) semantic.Slots {
		v := i.Props.(tooltip.Props)
		v.Overflow.AdjustX = false
		v.Overflow.ShiftX = "mutation"
		return semantic.Slots{}
	}}
	html, err := render(t, tooltip.New(p))
	if err != nil {
		t.Fatal(err)
	}
	if original.AdjustX != 0 || original.ShiftX != 40 {
		t.Fatal("resolver changed caller snapshot", original)
	}
	if !strings.Contains(html, `&#34;adjustX&#34;:0`) {
		t.Fatal("numeric zero overflow was lost", html)
	}
	calls := 0
	_, err = render(t, tooltip.New(tooltip.Props{Placement: "bad", PrepareTitle: func() templ.Component { calls++; return templ.NopComponent }}))
	if err == nil || calls != 0 {
		t.Fatal("invalid descriptor invoked factory", err, calls)
	}
}

func TestBoundOpenSemanticStates(t *testing.T) {
	var seen []bool
	p := tooltip.Props{Title: content.Text("x"), Bind: state.Bind(state.New("visible", true)), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(tooltip.Props)
		v, ok := p.Open.Get()
		if !ok {
			t.Fatal("missing model open in semantic state")
		}
		seen = append(seen, v)
		return semantic.Slots{}
	}}
	if _, e := render(t, tooltip.New(p)); e != nil {
		t.Fatal(e)
	}
	if !slices.Equal(seen, []bool{false, true}) {
		t.Fatal(seen)
	}
}

func TestUniqueProviderOwnsLifetimeAndTitleContext(t *testing.T) {
	var titleScope, titleRegion, nestedGroup string
	calls := 0
	title := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		titleRegion = renderinternal.RegionID(ctx)
		var err error
		titleScope, err = config.ScopeID(ctx)
		if err != nil {
			return err
		}
		return tooltip.New(tooltip.Props{ID: "context-inner", Title: content.Text("inner")}).Render(ctx, w)
	})
	rendered, err := render(t, config.Provider(config.Props{ID: "provider-context", Theme: &theme.Config{}}, tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "context-owner"}, config.Provider(config.Props{ID: "trigger-context", Theme: &theme.Config{Token: theme.Token{"fontSize": 22}}}, antgo.Region("context-region", tooltip.New(tooltip.Props{ID: "context-outer", Title: content.View(title)}))))))
	if err != nil {
		t.Fatal(err)
	}
	controls := tooltipConfigs(t, rendered)
	nestedGroup = controls["context-inner"].Unique
	if calls != 1 || titleScope != "provider-context" || titleRegion != "context-region" || nestedGroup != "explicit:context-owner" {
		t.Fatalf("calls=%d title=%s nested=%s", calls, titleScope, nestedGroup)
	}
	if strings.Count(rendered, `data-antgo-tooltip-provider=`) != 1 {
		t.Fatal("missing independent Provider marker")
	}
	match := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(rendered)
	frame, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(html.UnescapeString(match[1])))
	if err != nil || frame.TooltipProvider == nil || frame.TooltipProvider.Theme != "provider-context" {
		t.Fatalf("lost Provider position: %#v %v", frame, err)
	}
	for _, body := range []templ.Component{tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "empty-owner"}), config.Provider(config.Props{ID: "empty-config", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}})} {
		rendered, err := render(t, body)
		if err != nil || strings.Count(rendered, `data-antgo-tooltip-provider=`) != 1 {
			t.Fatalf("empty Provider must still own lifetime: %v %s", err, rendered)
		}
	}
}
