package popover_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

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
	var out bytes.Buffer
	e = p.Body().Render(t.Context(), &out)
	return out.String(), e
}
func wire(t *testing.T, s string) protocol.TooltipConfig {
	t.Helper()
	m := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(s)
	if len(m) != 2 {
		t.Fatal("missing config")
	}
	v, e := protocol.Decode[protocol.TooltipConfig]("TooltipConfig", []byte(html.UnescapeString(m[1])))
	if e != nil {
		t.Fatal(e)
	}
	return v
}
func TestIndependentPresenceAndEmptyControlledBridge(t *testing.T) {
	for _, title := range []content.Node{{}, content.Null(), content.Bool(false), content.Text(""), content.Bool(true), content.Number(0), content.View(templ.NopComponent)} {
		s, e := render(t, popover.New(popover.Props{ID: "p", DefaultOpen: option.Some(true), Title: title}))
		if e != nil {
			t.Fatal(e)
		}
		c := wire(t, s)
		if c.Kind == nil || *c.Kind != "popover" || !c.Open || c.Controlled || c.HasTitle != title.Renderable() || c.Overlay == nil || c.Overlay.TitleRenderable != title.Renderable() || !strings.Contains(s, `aria-describedby="p-content"`) {
			t.Fatalf("%s: %+v", title.Kind(), c)
		}
	}
}
func TestFunctionsChildrenPrepareOnceAndDoNotInheritTooltipDefaults(t *testing.T) {
	tc, cc, ch := 0, 0, 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { ch++; _, e := io.WriteString(w, "Trigger"); return e })
	s, e := render(t, config.Provider(config.Props{Tooltip: &config.TooltipConfig{Config: semantic.Config{Class: "wrong-tooltip", Styles: semantic.Styles{"container": {"padding": "99px"}}}, Trigger: []string{"click"}, Arrow: option.Some(false), MouseEnterDelay: option.Some(float64(3))}}, popover.New(popover.Props{ID: "p", RenderTitle: func() content.Node { tc++; return content.Text("Title") }, RenderContent: func() content.Node { cc++; return content.View(templ.NopComponent) }}, child)))
	if e != nil || tc != 1 || cc != 1 || ch != 1 {
		t.Fatal(e, tc, cc, ch)
	}
	c := wire(t, s)
	if c.EnterDelay != 100 || !c.ShowArrow || len(c.Triggers) != 1 || c.Triggers[0] != "hover" || strings.Contains(s, "wrong-tooltip") {
		t.Fatal(c)
	}
}
func TestPopoverProviderOwnsFivePartsAndEmptyObjectReplaces(t *testing.T) {
	p := &config.PopoverConfig{Config: semantic.Config{Class: "popover-provider", Styles: semantic.Styles{"title": {"color": "#123456"}}}, Trigger: []string{"focus"}, Arrow: option.Some(false)}
	s, e := render(t, config.Provider(config.Props{Popover: p}, popover.New(popover.Props{ID: "p", Title: content.Text("A")})))
	if e != nil {
		t.Fatal(e)
	}
	c := wire(t, s)
	if c.ShowArrow || len(c.Triggers) != 1 || c.Triggers[0] != "focus" || !strings.Contains(c.RootClass, "popover-provider") {
		t.Fatal(c)
	}
	s, e = render(t, config.Provider(config.Props{Popover: p}, config.Provider(config.Props{Popover: &config.PopoverConfig{}}, popover.New(popover.Props{ID: "p"}))))
	if e != nil || strings.Contains(s, "popover-provider") {
		t.Fatal(e)
	}
}
func TestUniqueOverrideOnlyAndOrdinaryTitleUsesLocalContext(t *testing.T) {
	var kinds []string
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		c, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		kinds = append(kinds, c.PrefixCls)
		return nil
	})
	for _, unique := range []bool{false, true} {
		s, e := render(t, config.Provider(config.Props{PrefixCls: "outer"}, tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "group"}, config.Provider(config.Props{PrefixCls: "inner"}, popover.New(popover.Props{ID: "p", Unique: option.Some(unique), Title: content.View(child)})))))
		if e != nil {
			t.Fatal(e)
		}
		c := wire(t, s)
		if (c.Unique != "") != unique {
			t.Fatal(c.Unique)
		}
	}
	if fmt.Sprint(kinds) != "[inner outer]" {
		t.Fatal(kinds)
	}
}
func TestSlotBindingAndContinuousSemanticCallbacksRejectBeforeInvocation(t *testing.T) {
	n := state.New("title", "A")
	called := false
	_, e := render(t, popover.New(popover.Props{BindTitle: state.Bind(n), ResolveSemantic: func(semantic.Info) semantic.Slots { called = true; return semantic.Slots{} }}))
	if e == nil || called {
		t.Fatal(e, called)
	}
	nullable := state.New("nullable", struct {
		Text *string `json:"text"`
	}{})
	_, e = render(t, popover.New(popover.Props{BindTitle: state.Field[string](nullable, state.Path("text"))}))
	if e == nil {
		t.Fatal("nullable slot source accepted")
	}
}
func TestSemanticDefaultsPreserveRawOpenAndContent(t *testing.T) {
	calls := 0
	_, e := render(t, popover.New(popover.Props{DefaultOpen: option.Some(true), Title: content.Bool(true), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(popover.Props)
		calls++
		if p.Open.IsSet() || p.Placement != popover.Top || p.Trigger[0] != "hover" || p.OverlayStyle == nil || p.MouseEnterDelay.Or(0) != .1 || !p.Title.BoolValue() {
			t.Fatal(p)
		}
		return semantic.Slots{}
	}}))
	if e != nil || calls != 2 {
		t.Fatal(e, calls)
	}
}
func TestProviderEncodingRetainsEmptyAndFalseValues(t *testing.T) {
	p := config.Props{Popover: &config.PopoverConfig{Arrow: option.Some(false), Trigger: []string{}, MouseEnterDelay: option.Some(float64(0))}}
	app, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	_, e = app.Prepare(t.Context(), antgo.PageProps{Config: p}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		c, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		b, _ := json.Marshal(c.Popover)
		if c.Popover == nil || c.Popover.Arrow.Or(true) || c.Popover.Trigger == nil || c.Popover.MouseEnterDelay.Or(1) != 0 {
			t.Fatal(string(b))
		}
		return nil
	}))
	if e != nil {
		t.Fatal(e)
	}
}

func TestSharedPreflightRejectsBeforePopoverUserFunctions(t *testing.T) {
	for _, invalid := range []popover.Props{
		{Trigger: []string{"invalid"}}, {Placement: "invalid"},
		{Align: popover.Align{Points: []string{"invalid", "tl"}}},
		{TriggerAttrs: templ.Attributes{"href": "javascript:alert(1)"}},
		{Color: option.Some("invalid(")},
	} {
		calls := 0
		invalid.RenderTitle = func() content.Node { calls++; return content.Text("title") }
		invalid.RenderContent = func() content.Node { calls++; return content.Text("content") }
		invalid.ResolveSemantic = func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }
		_, e := render(t, popover.New(invalid))
		if e == nil || calls != 0 {
			t.Fatalf("preflight: %v, callbacks=%d", e, calls)
		}
	}
}
