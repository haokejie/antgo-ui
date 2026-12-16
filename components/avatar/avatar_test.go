package avatar_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/tests/fixtures"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func prepare(t *testing.T, c templ.Component) (string, error) {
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
func configs(t *testing.T, s string) []protocol.AvatarConfig {
	t.Helper()
	r := []protocol.AvatarConfig{}
	for _, m := range regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindAllStringSubmatch(s, -1) {
		v, e := protocol.Decode[protocol.AvatarConfig]("AvatarConfig", []byte(html.UnescapeString(m[1])))
		if e == nil {
			r = append(r, v)
		}
	}
	return r
}
func TestNativeContentPriorityAndSinglePreparation(t *testing.T) {
	for _, src := range []content.Node{{}, content.Null(), content.Text(""), content.Text("data:image/png;base64,AA=="), content.Bool(true), content.Number(0), content.View(templ.NopComponent)} {
		ic, bc := 0, 0
		icon := templ.ComponentFunc(func(context.Context, io.Writer) error { ic++; return nil })
		body := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { bc++; _, e := io.WriteString(w, "fallback"); return e })
		s, e := prepare(t, avatar.New(avatar.Props{ID: "a", Src: src, Icon: content.View(icon), Body: content.View(body)}))
		if e != nil {
			t.Fatal(src.Kind(), e)
		}
		c := configs(t, s)[0]
		if !c.HasIcon || bc != 0 {
			t.Fatal(src.Kind(), ic, bc, c)
		}
		want := 1
		if src.Kind() == "view" {
			want = 0
		}
		if ic != want {
			t.Fatal(src.Kind(), ic, want)
		}
	}
	calls := 0
	body := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, e := io.WriteString(w, "body"); return e })
	s, e := prepare(t, avatar.New(avatar.Props{ID: "a", Src: content.Text("broken"), Body: content.View(body)}))
	if e != nil || calls != 1 || !strings.Contains(s, `data-antgo-avatar-source="letter"`) {
		t.Fatal(e, calls, s)
	}
}
func TestGroupLogicalChildrenCountAndInheritedContext(t *testing.T) {
	calls := 0
	opaque := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, e := io.WriteString(w, "opaque"); return e })
	c := avatar.Group(avatar.GroupProps{ID: "g", Size: 48, Shape: avatar.Square, Max: &avatar.Max{Count: option.Some(2.0)}}, avatar.Value(content.Null()), avatar.Value(content.Bool(false)), avatar.Value(content.Number(0)), avatar.Fragment(avatar.New(avatar.Props{ID: "a", Body: content.Text("A")}), avatar.Child(opaque)), avatar.Child(templ.NopComponent))
	s, e := prepare(t, c)
	if e != nil || calls != 1 {
		t.Fatal(e, calls)
	}
	cs := configs(t, s)
	if len(cs) != 3 || !strings.Contains(s, "+2") {
		t.Fatal(len(cs), s)
	}
	for _, v := range cs[1:] {
		if v.Shape != "square" || v.Size.Number == nil || *v.Size.Number != 48 || v.Context.Owner != "g" {
			t.Fatal(v)
		}
	}
}
func TestGroupNegativeFractionAndZeroFallback(t *testing.T) {
	for _, tc := range []struct {
		count, legacy float64
		label         string
	}{{0, 2, "+2"}, {-1, 0, "+5"}, {-.5, 0, "+4.5"}, {1.5, 0, "+2.5"}} {
		nodes := []templ.Component{}
		for _, s := range []string{"A", "B", "C", "D"} {
			nodes = append(nodes, avatar.New(avatar.Props{Body: content.Text(s)}))
		}
		s, e := prepare(t, avatar.Group(avatar.GroupProps{ID: "g", MaxCount: option.Some(tc.legacy), Max: &avatar.Max{Count: option.Some(tc.count)}}, nodes...))
		if e != nil || !strings.Contains(s, tc.label) {
			t.Fatal(tc, e, s)
		}
	}
}
func TestProviderWholeObjectAndLocalPriority(t *testing.T) {
	s, e := prepare(t, config.Provider(config.Props{ComponentSize: config.Large, Avatar: &config.AvatarConfig{Class: "parent", Style: semantic.Style{"color": "red"}}}, avatar.New(avatar.Props{ID: "a", Size: 0, Body: content.Text("0"), Style: semantic.Style{"color": "blue"}}), config.Provider(config.Props{Avatar: &config.AvatarConfig{}}, avatar.New(avatar.Props{ID: "b", Body: content.Text("B")}))))
	if e != nil {
		t.Fatal(e)
	}
	c := configs(t, s)
	if c[0].Size.Number == nil || *c[0].Size.Number != 0 || c[0].Styles[0].Properties["color"] != "blue" || !strings.Contains(c[0].BaseClass, "parent") || strings.Contains(c[1].BaseClass, "parent") || len(c[1].Styles[0].Properties) != 0 || *c[1].Size.Preset != "large" {
		t.Fatal(c)
	}
}
func TestResponsiveAndInvalidContracts(t *testing.T) {
	for _, size := range []any{avatar.Responsive{}, avatar.Responsive{"alien": 70}, avatar.Responsive{"xs": 0, "xxxl": 120}, 0} {
		if _, e := prepare(t, avatar.New(avatar.Props{Size: size, Body: content.Bool(true)})); e != nil {
			t.Fatal(size, e)
		}
	}
	model := state.New("text", "abc")
	for _, p := range []avatar.Props{{Shape: "triangle"}, {Size: map[string]any{"xs": nil}}, {Gap: option.Null[float64]()}, {Body: content.Text("text"), BindText: state.Bind(model)}, {Style: semantic.Style{"color": "red;display:none"}}} {
		if _, e := prepare(t, avatar.New(p)); e == nil {
			t.Fatal("expected rejection", p)
		}
	}
	if _, e := prepare(t, config.Provider(config.Props{Theme: &theme.Config{Token: theme.Token{"screenMDMin": 9999}}}, avatar.New(avatar.Props{Size: 32}))); e == nil {
		t.Fatal("scalar Avatar must validate global breakpoints")
	}
}

func TestTemplFragmentsAndOpaqueChildrenExecuteOnce(t *testing.T) {
	calls := 0
	opaque := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, e := io.WriteString(w, "opaque"); return e })
	s, e := prepare(t, fixtures.AvatarSlots(opaque))
	if e != nil || calls != 1 {
		t.Fatal(e, calls)
	}
	if strings.Count(s, `id="templ-avatar-a"`) != 1 || strings.Count(s, `id="templ-avatar-b"`) != 1 || !strings.Contains(s, "+1") {
		t.Fatal(s)
	}
}

func TestAvatarImageAndRefAdmissionPrecedeContentExecution(t *testing.T) {
	for _, p := range []avatar.Props{{Src: content.Text("javascript:alert(1)")}, {Src: content.Text("data:text/html,%3Cscript%3E")}, {ID: "one", Ref: avatar.NewRef("other")}} {
		calls := 0
		p.Body = content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
		if _, e := prepare(t, avatar.New(p)); e == nil || calls != 0 {
			t.Fatal(e, calls)
		}
	}
	s, e := prepare(t, avatar.New(avatar.Props{Ref: avatar.NewRef("span-ref"), Src: content.Text("data:image/png;base64,AA=="), Alt: option.Some(""), CrossOrigin: option.Some(""), SrcSet: option.Some("")}))
	if e != nil || !strings.Contains(s, `id="span-ref"`) || !strings.Contains(s, `alt=""`) || !strings.Contains(s, `crossorigin=""`) || !strings.Contains(s, `srcset=""`) {
		t.Fatal(e, s)
	}
	s, e = prepare(t, avatar.Group(avatar.GroupProps{ID: "empty-group", Max: &avatar.Max{Count: option.Some(-1.0)}}))
	if e != nil || !strings.Contains(s, "+1") {
		t.Fatal(e, s)
	}
}

func TestGroupOverflowPreservesAvatarCallerOpenClasses(t *testing.T) {
	for _, name := range []string{"ant-popover-open", "ant-avatar", "ant-avatar-lg"} {
		t.Run(name, func(t *testing.T) {
			s, e := prepare(t, config.Provider(config.Props{Avatar: &config.AvatarConfig{Class: name}}, avatar.Group(avatar.GroupProps{ID: "g", Size: "large", Max: &avatar.Max{Count: option.Some(1.0), Popover: &popover.Props{ID: "p", OpenClass: name}}}, avatar.New(avatar.Props{Body: content.Text("A")}), avatar.New(avatar.Props{Body: content.Text("B")}))))
			if e != nil {
				t.Fatal(e)
			}
			found := false
			for _, m := range regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindAllStringSubmatch(s, -1) {
				c, e := protocol.Decode[protocol.TooltipConfig]("TooltipConfig", []byte(html.UnescapeString(m[1])))
				if e == nil && c.Kind != nil && *c.Kind == "popover" {
					found = true
					contains := false
					for _, class := range c.KeepOpenClasses {
						if class == name {
							contains = true
						}
					}
					if !contains {
						t.Fatalf("caller class %s would be deleted by popup paint: %+v", name, c.KeepOpenClasses)
					}
				}
			}
			if !found {
				t.Fatal("missing actual Popover controller")
			}
		})
	}
}

func TestNativeDevelopmentWarningsAndDeferredFallback(t *testing.T) {
	for _, strict := range []bool{true, false} {
		got := []antgo.Warning{}
		app, e := antgo.New(antgo.Options{Development: true, WarningHandler: func(w antgo.Warning) { got = append(got, w) }})
		if e != nil {
			t.Fatal(e)
		}
		c := config.Provider(config.Props{Warning: &config.WarningConfig{Strict: option.Some(strict)}}, avatar.Group(avatar.GroupProps{MaxCount: option.Some(0.0), MaxStyle: semantic.Style{}, MaxPopoverPlacement: option.Some(popover.Top), MaxPopoverTrigger: option.Some("hover")}, avatar.New(avatar.Props{Icon: content.Text("user")})))
		if _, e = app.Prepare(t.Context(), antgo.PageProps{}, c); e != nil {
			t.Fatal(e)
		}
		want := 5
		if !strict {
			want = 2
		}
		if len(got) != want {
			t.Fatal(strict, got)
		}
		if !strict && len(got[0].Deprecated["Avatar.Group"]) != 4 {
			t.Fatal(got)
		}
	}
	got := []antgo.Warning{}
	app, e := antgo.New(antgo.Options{Development: true, WarningHandler: func(w antgo.Warning) { got = append(got, w) }})
	if e != nil {
		t.Fatal(e)
	}
	fallback := avatar.Group(avatar.GroupProps{MaxCount: option.Some(0.0)}, avatar.New(avatar.Props{Icon: content.Text("user")}))
	p, e := app.Prepare(t.Context(), antgo.PageProps{}, avatar.New(avatar.Props{Src: content.Text("data:image/png;base64,AA=="), Body: content.View(fallback)}))
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	if e = p.Body().Render(t.Context(), &b); e != nil {
		t.Fatal(e)
	}
	if len(got) != 0 {
		t.Fatal("unmounted fallback diagnostic leaked", got)
	}
	if !strings.Contains(html.UnescapeString(b.String()), `"component":"Avatar.Group"`) {
		t.Fatal("missing deferred warning descriptor")
	}
}
