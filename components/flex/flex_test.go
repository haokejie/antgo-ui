package flex_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"math"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func prepare(t *testing.T, props antgo.PageProps, child templ.Component) (string, string, error) {
	t.Helper()
	a, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", "", err
	}
	p, err := a.Prepare(context.Background(), props, child)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = p.Body().Render(context.Background(), &body); err != nil {
		return "", "", err
	}
	err = p.Head().Render(context.Background(), &head)
	return body.String(), head.String(), err
}
func TestDirectionPriorityAndNativeClasses(t *testing.T) {
	for _, row := range []struct {
		p           flex.Props
		vertical    bool
		align, wrap string
	}{
		{flex.Props{}, true, "stretch", ""},
		{flex.Props{Vertical: option.Some(false)}, false, "", ""},
		{flex.Props{Orientation: flex.Horizontal, Vertical: option.Some(true)}, false, "", ""},
		{flex.Props{Orientation: flex.Vertical, Vertical: option.Some(false), Align: "stretch"}, true, "", ""},
		{flex.Props{Align: "center", Wrap: true}, true, "center", "wrap"},
		{flex.Props{Wrap: false}, true, "stretch", ""},
		{flex.Props{Wrap: "nowrap"}, true, "stretch", "nowrap"},
	} {
		body, _, err := prepare(t, antgo.PageProps{Config: config.Props{Direction: config.RTL, Flex: &config.FlexConfig{Vertical: option.Some(true), Class: "provider"}}}, flex.New(row.p, antgo.Text("text")))
		if err != nil {
			t.Fatal(err)
		}
		for _, text := range []string{`data-antgo-flex-vertical="` + fmt.Sprint(row.vertical) + `"`, `data-antgo-flex-align="` + row.align + `"`, `data-antgo-flex-wrap="` + row.wrap + `"`, `dir="rtl"`, `data-antgo-reset="false"`} {
			if !strings.Contains(body, text) {
				t.Fatal(text, body)
			}
		}
		if row.p.Align == "stretch" && strings.Contains(body, "ant-flex-align-stretch") {
			t.Fatal("explicit stretch must follow pinned native class behavior", body)
		}
	}
}
func TestStylePriorityAndScalarPresence(t *testing.T) {
	for _, row := range []struct {
		p        flex.Props
		expected []string
	}{
		{flex.Props{Gap: "small", Style: semantic.Style{"gap": "20px"}}, []string{"gap:20px;", "flex:2;"}},
		{flex.Props{Gap: 12, Flex: 0, Style: semantic.Style{"gap": "20px", "flex": "3"}}, []string{"gap:12px;", "flex:0;"}},
		{flex.Props{Gap: "12", Flex: "1 0 20px"}, []string{"gap:12;", "flex:1 0 20px;"}},
		{flex.Props{Gap: float32(12.3)}, []string{"gap:12.3px;"}},
	} {
		_, head, err := prepare(t, antgo.PageProps{Nonce: "nonce", Config: config.Props{Flex: &config.FlexConfig{Style: semantic.Style{"gap": "30px", "flex": "2"}}}}, flex.New(row.p, antgo.Text("text")))
		if err != nil {
			t.Fatal(err)
		}
		for _, text := range row.expected {
			if !strings.Contains(head, text) {
				t.Fatal(text, head)
			}
		}
	}
	_, head, err := prepare(t, antgo.PageProps{Config: config.Props{Flex: &config.FlexConfig{Style: semantic.Style{"gap": "30px"}}}}, flex.New(flex.Props{Gap: ""}, antgo.Text("text")))
	if err != nil || strings.Contains(head, "gap:30px;") {
		t.Fatal(head, err)
	}
}
func TestProviderObjectReplacementAndThemeIndependence(t *testing.T) {
	child := func(id string) templ.Component { return flex.New(flex.Props{ID: id}, antgo.Text("text")) }
	body, _, err := prepare(t, antgo.PageProps{Config: config.Props{Flex: &config.FlexConfig{Vertical: option.Some(true), Class: "parent-class", Style: semantic.Style{"gap": "7px"}}}}, antgo.Group(
		child("parent"), config.Provider(config.Props{ID: "reset", Flex: &config.FlexConfig{}}, child("reset-child")),
		config.Provider(config.Props{ID: "tokens-only", Theme: &theme.Config{Inherit: option.Some(false)}}, child("token-child")),
	))
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"parent", "reset-child", "token-child"} {
		start := strings.Index(body, `id="`+id+`"`)
		if start < 0 {
			t.Fatal(body)
		}
		start = strings.LastIndex(body[:start], "<")
		fragment := body[start:]
		if end := strings.Index(fragment, ">"); end >= 0 {
			fragment = fragment[:end]
		}
		if id == "reset-child" {
			if strings.Contains(fragment, "parent-class") || !strings.Contains(fragment, `data-antgo-flex-vertical="false"`) {
				t.Fatal(fragment)
			}
		} else if !strings.Contains(fragment, "parent-class") || !strings.Contains(fragment, `data-antgo-flex-vertical="true"`) {
			t.Fatal(fragment)
		}
	}
}
func TestCustomNativeRootAndLazyChildren(t *testing.T) {
	calls := 0
	hidden := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return errors.New("hidden child rendered") })
	ref := flex.NewRef("native")
	body, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Ref: ref, Component: func(attrs templ.Attributes, _ templ.Component) templ.Component {
		return element.HTML("article")(attrs, nil)
	}, Attrs: templ.Attributes{"role": "region", "aria-label": "safe <title>", "tabindex": 0}}, hidden))
	if err != nil || calls != 0 || !strings.HasPrefix(body, "<article ") || !strings.Contains(body, `id="native"`) || !strings.Contains(body, `role="region"`) || strings.Contains(body, "<title>") {
		t.Fatal(calls, body, err)
	}
	if ref.ID() != "native" {
		t.Fatal(ref.ID())
	}
	for _, action := range []event.Action{ref.Focus(), ref.Blur()} {
		if _, err := action.JSON(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := flex.NewRef("").Focus().JSON(context.Background()); err == nil {
		t.Fatal("empty ref accepted")
	}
}
func TestGoAndTemplChildrenConsumeOnceWithoutItemWrappers(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "templ"); return err })
	wrapped := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return flex.New(flex.Props{}, antgo.Text("go-")).Render(templ.WithChildren(ctx, child), w)
	})
	body, _, err := prepare(t, antgo.PageProps{}, wrapped)
	if err != nil || calls != 1 || !strings.Contains(body, ">go-templ</div>") {
		t.Fatal(calls, body, err)
	}
}
func TestInvalidPropsAndUnsafeNativeRootsFail(t *testing.T) {
	for _, p := range []flex.Props{
		{Orientation: "diagonal"}, {Vertical: option.Null[bool]()}, {Wrap: "invalid"}, {Wrap: 4}, {Align: "safe center"}, {Justify: "invalid"},
		{Gap: true}, {Gap: math.Inf(1)}, {Gap: 9007199254740992.0}, {Gap: []int{1, 2}}, {Flex: math.NaN()},
		{Gap: "red;display:none"}, {Style: semantic.Style{"Color": "red"}}, {Attrs: templ.Attributes{"data-antgo-reset": "false"}},
		{Attrs: templ.Attributes{"style": "gap:1px"}}, {Attrs: templ.Attributes{"onclick": "bad"}}, {Ref: flex.NewRef("other"), ID: "here"},
		{Component: element.HTML("script")}, {Component: element.HTML("input")}, {Component: element.HTML("div onclick=x")},
		{Component: func(templ.Attributes, templ.Component) templ.Component { return nil }},
	} {
		if _, _, err := prepare(t, antgo.PageProps{}, flex.New(p)); err == nil {
			t.Fatalf("accepted %+v", p)
		}
	}
	if _, _, err := prepare(t, antgo.PageProps{Config: config.Props{Flex: &config.FlexConfig{Vertical: option.Null[bool]()}}}, flex.New(flex.Props{})); err == nil {
		t.Fatal("null provider vertical")
	}
}
func TestElementAttributeValidationUsesManagedBoundary(t *testing.T) {
	for _, attrs := range []templ.Attributes{{"data-antgo\" onclick": "x"}, {"style": "color:red"}, {"onClick": "x"}} {
		var body bytes.Buffer
		if err := element.HTML("section")(attrs, nil).Render(context.Background(), &body); err == nil {
			t.Fatal(attrs, body.String())
		}
	}
}

func TestHTMLParsingModesCannotConsumeTheDocumentOrDetachManagedChildren(t *testing.T) {
	for _, tag := range []string{"plaintext", "image", "frame", "frameset", "xmp", "textarea", "title", "noembed", "noframes", "noscript", "template", "select", "svg", "math", "arcticle"} {
		calls := 0
		child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return errors.New("forbidden child executed") })
		_, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML(tag)}, child))
		if err == nil || calls != 0 {
			t.Fatal(tag, calls, err)
		}
	}
	for _, tag := range []string{"section", "article", "button", "span", "x-flex-panel"} {
		body, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML(tag)}, antgo.Text("safe")))
		if err != nil || !strings.HasPrefix(body, "<"+tag+" ") || !strings.HasSuffix(body, ">safe</"+tag+">") {
			t.Fatal(tag, body, err)
		}
	}
}

func TestNativeURLAttributesRejectScriptBeforeAnyRendererAndForwardSafeValues(t *testing.T) {
	for _, name := range []string{"href", "action", "formaction", "src", "xlink:href"} {
		for _, uri := range []string{"javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\nscript:alert(1)", "data:text/html,<script>bad</script>"} {
			calls := 0
			p := flex.Props{Attrs: templ.Attributes{name: uri}, Component: func(attrs templ.Attributes, child templ.Component) templ.Component {
				calls++
				return element.HTML("a")(attrs, child)
			}}
			if _, _, err := prepare(t, antgo.PageProps{}, flex.New(p)); err == nil || calls != 0 {
				t.Fatal(name, uri, calls, err)
			}
			var body bytes.Buffer
			if err := element.HTML("a")(templ.Attributes{name: uri}, nil).Render(context.Background(), &body); err == nil || body.Len() != 0 {
				t.Fatal(name, uri, body.String(), err)
			}
		}
	}
	safe := templ.URL("https://example.invalid/path?a=1&b=2")
	attrs := templ.Attributes{"href": safe, "title": "kept"}
	body, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML("a"), Attrs: attrs}, antgo.Text("safe")))
	if err != nil || !strings.Contains(body, `href="https://example.invalid/path?a=1&amp;b=2"`) {
		t.Fatal(body, err)
	}
	if _, ok := attrs["href"].(templ.SafeURL); !ok {
		t.Fatal("caller attrs mutated")
	}
	for _, uri := range []string{"/relative", "#anchor", "mailto:hello@example.invalid", "tel:+123", ""} {
		if _, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML("a"), Attrs: templ.Attributes{"href": uri}}, antgo.Text("safe"))); err != nil {
			t.Fatal(uri, err)
		}
	}
	for _, value := range []any{false, templ.KV("javascript:unused", false), (*string)(nil)} {
		body, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML("a"), Attrs: templ.Attributes{"href": value}}, antgo.Text("inactive")))
		if err != nil || strings.Contains(body, "href=") {
			t.Fatal(body, err)
		}
	}
	body, _, err = prepare(t, antgo.PageProps{}, flex.New(flex.Props{Component: element.HTML("a"), Attrs: templ.Attributes{"href": templ.KV("/conditional", true)}}, antgo.Text("active")))
	if err != nil || !strings.Contains(body, `href="/conditional"`) {
		t.Fatal(body, err)
	}
	if _, _, err := prepare(t, antgo.PageProps{}, flex.New(flex.Props{Attrs: templ.Attributes{"href": 42}})); err == nil {
		t.Fatal("non-string URL accepted")
	}
}
func TestNativeEmptyComponentTokensAndGlobalOverrides(t *testing.T) {
	result, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Components["Flex"]) != 0 {
		t.Fatal(result.Components["Flex"])
	}
	_, head, err := prepare(t, antgo.PageProps{Config: config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("FlexBrand"), Key: "custom"}, Components: map[string]theme.Component{"Flex": {Token: theme.Token{"padding": 11}}}}}}, flex.New(flex.Props{Gap: "medium"}, antgo.Text("text")))
	if err != nil || !strings.Contains(head, "--flex-brand-padding:11px;") || strings.Contains(head, "--flex-brand-flex-padding") {
		t.Fatal(head, err)
	}
}
