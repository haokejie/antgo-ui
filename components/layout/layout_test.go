package layout_test

import (
	"bytes"
	"context"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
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
func descriptors(t *testing.T, body string) map[string]protocol.LayoutConfig {
	t.Helper()
	out := map[string]protocol.LayoutConfig{}
	for _, m := range regexp.MustCompile(`<(?:div|header|footer|main|aside) id="([^"]+)"[^>]*data-antgo-props="([^"]+)"`).FindAllStringSubmatch(body, -1) {
		c, err := protocol.Decode[protocol.LayoutConfig]("LayoutConfig", []byte(html.UnescapeString(m[2])))
		if err != nil {
			continue
		}
		out[m[1]] = c
	}
	return out
}
func classes(t *testing.T, body, id string) string {
	t.Helper()
	m := regexp.MustCompile(`id="` + regexp.QuoteMeta(id) + `" class="([^"]+)"`).FindStringSubmatch(body)
	if len(m) != 2 {
		t.Fatal("missing class", id, body)
	}
	return html.UnescapeString(m[1])
}
func props(c protocol.LayoutConfig, state, part string) map[string]string {
	for _, s := range c.States {
		if s.Key == state {
			for _, p := range s.Styles {
				if p.Part == part {
					return p.Properties
				}
			}
		}
	}
	return nil
}
func TestNativeTagsHasSiderDeclarationAndOpaqueBoundary(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, antgo.Group(layout.New(layout.Props{ID: "direct"}, layout.Sider(layout.SiderProps{ID: "direct-side"})), layout.New(layout.Props{ID: "opaque"}, antgo.Group(layout.Sider(layout.SiderProps{ID: "opaque-side"}))), layout.New(layout.Props{ID: "off", HasSider: option.Some(false)}, layout.Sider(layout.SiderProps{ID: "off-side"})), layout.New(layout.Props{ID: "null", HasSider: option.Null[bool]()}, layout.Sider(layout.SiderProps{ID: "null-side"})), layout.Header(layout.PartProps{ID: "header"}), layout.Footer(layout.PartProps{ID: "footer"}), layout.Content(layout.PartProps{ID: "content"})))
	if err != nil {
		t.Fatal(err)
	}
	c := descriptors(t, body)
	if !strings.Contains(classes(t, body, "direct"), "ant-layout-has-sider") || strings.Contains(classes(t, body, "opaque"), "ant-layout-has-sider") || strings.Contains(classes(t, body, "off"), "ant-layout-has-sider") || !strings.Contains(classes(t, body, "null"), "ant-layout-has-sider") {
		t.Fatal(body)
	}
	if c["opaque-side"].Layout == nil || c["opaque-side"].Layout.Owner != "opaque" {
		t.Fatal(c)
	}
	for _, tag := range []string{`<header id="header"`, `<footer id="footer"`, `<main id="content"`, `<aside id="direct-side"`} {
		if !strings.Contains(body, tag) {
			t.Fatal(tag)
		}
	}
}
func TestPartAliasesRootClassAndProviderAreNativeRootOnly(t *testing.T) {
	settings := config.Props{Layout: &config.LayoutConfig{Class: "provider-root", Style: semantic.Style{"padding": "9px"}}, Direction: config.RTL}
	body, head, err := prepare(t, settings, antgo.Group(layout.New(layout.Props{ID: "root", Style: semantic.Style{"padding": "3px"}}, layout.Header(layout.PartProps{ID: "header"})), layout.Header(layout.PartProps{ID: "alias", PrefixCls: "alias", RootClass: "not-a-class"}), config.Provider(config.Props{ID: "reset", Layout: &config.LayoutConfig{}}, layout.New(layout.Props{ID: "reset-root"}))))
	if err != nil {
		t.Fatal(err)
	}
	c := descriptors(t, body)
	if !strings.Contains(classes(t, body, "root"), "provider-root") || !strings.Contains(classes(t, body, "root"), "ant-layout-rtl") || strings.Contains(classes(t, body, "header"), "provider-root") || strings.Contains(classes(t, body, "reset-root"), "provider-root") {
		t.Fatal(body)
	}
	if classes(t, body, "alias") == "" || strings.Contains(classes(t, body, "alias"), "alias-header") || strings.Contains(classes(t, body, "alias"), "not-a-class") || !strings.Contains(body, `rootclassname="not-a-class"`) {
		t.Fatal(body)
	}
	if props(c["root"], "static", "root")["padding"] != "3px" || !strings.Contains(head, ".alias{") {
		t.Fatal(head)
	}
}
func TestSiderWidthsAndOrdinaryStylesCannotReplaceComputedWidth(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{ID: "s", Width: "240", CollapsedWidth: "0%", Collapsible: true, Style: semantic.Style{"width": "999px", "flex": "1 1 auto"}, Styles: semantic.Styles{"root": {"width": "888px"}, "body": {"padding": "7px"}}}))
	if err != nil {
		t.Fatal(err)
	}
	c := descriptors(t, body)["s"]
	if props(c, "false-false", "root")["width"] != "240px" || props(c, "true-false", "root")["width"] != "0%" || props(c, "false-false", "root")["flex"] != "0 0 240px" || props(c, "true-true", "body")["padding"] != "7px" || !c.Options.Zero {
		t.Fatal(c)
	}
	if !strings.Contains(body, "zero-width-trigger-left") || !strings.Contains(body, `aria-label="bars"`) {
		t.Fatal(body)
	}
}
func TestTriggerPresenceAndTruthiness(t *testing.T) {
	for _, row := range []struct {
		name          string
		n             content.Node
		icon, visible bool
	}{{"unset", content.Node{}, true, true}, {"false", content.Bool(false), true, true}, {"zero", content.Number(0), true, true}, {"empty", content.Text(""), true, true}, {"true", content.Bool(true), false, true}, {"string-zero", content.Text("0"), false, true}, {"null", content.Null(), false, false}} {
		t.Run(row.name, func(t *testing.T) {
			body, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{ID: "s", Collapsible: true, Trigger: row.n}))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, `aria-label="left"`) != row.icon || strings.Contains(body, `data-antgo-layout-trigger-owner="s"`) != row.visible {
				t.Fatal(body)
			}
		})
	}
}
func TestOpaqueChildrenAlwaysRenderOnceAndIndependentSiderContext(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		value, ok := layout.CurrentSider(ctx)
		if !ok || !value {
			t.Fatal(value, ok)
		}
		return antgo.Region("target", antgo.Text("body")).Render(ctx, w)
	})
	body, _, err := prepare(t, config.Props{}, layout.New(layout.Props{ID: "outer"}, layout.Sider(layout.SiderProps{ID: "s", DefaultCollapsed: option.Some(true), CollapsedWidth: 0}, layout.New(layout.Props{ID: "inner"}, child))))
	if err != nil || calls != 1 {
		t.Fatal(err, calls)
	}
	m := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(body)
	if len(m) != 2 {
		t.Fatal(body)
	}
	c, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(html.UnescapeString(m[1])))
	if err != nil {
		t.Fatal(err)
	}
	if c.Layout == nil || c.Layout.Owner != "inner" || c.Sider == nil || c.Sider.Owner != "s" || !c.Sider.Collapsed {
		t.Fatal(c)
	}
}
func TestExplicitFiniteTriggerPreparationOnceWithoutPublishingCSSOrProfile(t *testing.T) {
	calls := 0
	trigger := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return config.Provider(config.Props{ID: "prepared-scope", Theme: &theme.Config{Token: theme.Token{"screenSMMin": 500}}}, button.New(button.Props{ID: "prepared-button", Style: semantic.Style{"padding": "23px"}}, antgo.Text("prepared")), grid.Col(grid.ColProps{ID: "prepared-column", PrefixCls: "profile-col", SM: 12})).Render(ctx, w)
	})
	node := antgo.Group(layout.Sider(layout.SiderProps{ID: "s", CollapsedWidth: 0, Breakpoint: layout.SM, Trigger: content.View(trigger), PrepareTrigger: true}), grid.Col(grid.ColProps{ID: "active-column", PrefixCls: "profile-col", SM: 12}))
	body, head, err := prepare(t, config.Props{}, node)
	if err != nil || calls != 1 {
		t.Fatal(err, calls)
	}
	if !strings.Contains(body, `<template data-antgo-layout-trigger-source="s">`) || !strings.Contains(body, `id="prepared-button"`) || strings.Contains(head, `data-antgo-component-style="prepared-button"`) || strings.Contains(head, `data-antgo-component-style="prepared-column"`) {
		t.Fatal(body, head)
	}
	m := regexp.MustCompile(`<div id="active-column"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body)
	if len(m) != 2 {
		t.Fatal(body)
	}
	c, err := protocol.Decode[protocol.GridConfig]("GridConfig", []byte(html.UnescapeString(m[1])))
	if err != nil || c.Media["sm"] != 576 {
		t.Fatal(err, c)
	}
	if !strings.Contains(head, "button-") {
		t.Fatal("prepared dependencies missing")
	}
}
func TestHiddenUnreachableTriggerIsNotExecutedAndMissingOptInRejectsEarly(t *testing.T) {
	calls := 0
	node := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	if _, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{Trigger: node})); err != nil || calls != 0 {
		t.Fatal(err, calls)
	}
	if _, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{CollapsedWidth: 0, Breakpoint: layout.SM, Trigger: node})); err == nil || calls != 0 {
		t.Fatal(err, calls)
	}
}
func TestSemanticPropsDefaultsStatesAndIndependentMaps(t *testing.T) {
	seen := []bool{}
	original := semantic.Style{"padding": "3px"}
	resolver := func(info semantic.Info) semantic.Slots {
		p := info.Props.(layout.SiderProps)
		if p.Width != 200 || p.CollapsedWidth != 80 || p.Theme != layout.Dark || !p.DefaultCollapsed.IsSet() || p.DefaultCollapsed.Or(true) || p.Style == nil {
			t.Fatal(p)
		}
		seen = append(seen, p.Collapsed.Or(false))
		p.Style["padding"] = "999px"
		return semantic.Slots{Styles: semantic.Styles{"body": {"padding": "8px"}}}
	}
	body, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{ID: "s", Style: original, ResolveSemantic: resolver}))
	if err != nil {
		t.Fatal(err)
	}
	if len(seen) != 2 || seen[0] || !seen[1] || original["padding"] != "3px" {
		t.Fatal(seen, original)
	}
	if props(descriptors(t, body)["s"], "true-true", "root")["padding"] != "3px" {
		t.Fatal(body)
	}
}
func TestBindDoesNotClaimFormFieldAndControlledWinsDefault(t *testing.T) {
	model := state.New("collapsed", true)
	type values struct {
		Name string `json:"name"`
	}
	body, _, err := prepare(t, config.Props{}, antgo.Group(form.New(form.Props[values]{ID: "form", InitialValues: option.Some(values{Name: "field"})}, form.Item(form.ItemProps{Name: form.Path("name")}, layout.Sider(layout.SiderProps{ID: "bound", Bind: state.Bind(model), Key: key.String("s")}, input.New(input.Props{ID: "field"})))), layout.Sider(layout.SiderProps{ID: "controlled", Collapsed: option.Some(false), DefaultCollapsed: option.Some(true)})))
	if err != nil {
		t.Fatal(err)
	}
	if regexp.MustCompile(`<aside id="bound"[^>]*data-antgo-form=`).MatchString(body) {
		t.Fatal("Sider claimed Form field")
	}
	c := descriptors(t, body)
	if c["bound"].Options.Binding == nil || !c["bound"].Options.Collapsed || !strings.Contains(body, `data-antgo-state-key=`) || c["controlled"].Options.Collapsed || !c["controlled"].Options.Controlled {
		t.Fatal(c)
	}
}
func TestInvalidLayoutFailsBeforeChildren(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	for _, p := range []layout.SiderProps{{Theme: "bad"}, {Breakpoint: "bad"}, {Width: true}, {Collapsed: option.Null[bool]()}, {Width: "3px;display:none"}, {Styles: semantic.Styles{"bad": {"color": "red"}}}} {
		if _, _, err := prepare(t, config.Props{}, layout.Sider(p, child)); err == nil {
			t.Fatal("invalid Sider accepted", p)
		}
	}
	if calls != 0 {
		t.Fatal(calls)
	}
}

func TestNumericWidthUsesJavaScriptWhitespaceAndZeroClassification(t *testing.T) {
	body, _, err := prepare(t, config.Props{}, layout.Sider(layout.SiderProps{ID: "unicode", Width: "\u00a0200\ufeff", CollapsedWidth: "\u30000%", Collapsible: true}))
	if err != nil {
		t.Fatal(err)
	}
	c := descriptors(t, body)["unicode"]
	if props(c, "false-false", "root")["width"] != "\u00a0200\ufeffpx" || !c.Options.Zero {
		t.Fatal(c)
	}
}
