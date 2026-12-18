package floatbutton

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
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

func prepareFloat(t *testing.T, component templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", "", err
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		return "", "", err
	}
	return body.String(), head.String(), nil
}
func groupWire(t *testing.T, body string) protocol.FloatGroupConfig {
	t.Helper()
	m := regexp.MustCompile(`data-antgo-float-kind="group"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body)
	if len(m) != 2 {
		t.Fatal("missing Group descriptor")
	}
	wire, err := protocol.Decode[protocol.FloatGroupConfig]("FloatGroupConfig", []byte(html.UnescapeString(m[1])))
	if err != nil {
		t.Fatal(err)
	}
	return wire
}

func TestGoContentRendersOnceAndZeroContentAvoidsFallback(t *testing.T) {
	calls := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	component := New(Props{ID: "actual", Shape: Square, Icon: node("icon"), Content: node("body"), Tooltip: node("tooltip")})
	body, _, err := prepareFloat(t, component)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"icon", "body", "tooltip"} {
		if calls[name] != 1 {
			t.Fatal(calls)
		}
	}
	if !strings.Contains(body, `data-antgo-component="floatbutton"`) || !strings.Contains(body, `data-antgo-float-kind="button"`) || !strings.Contains(body, `data-antgo-tooltip-trigger="actual-tooltip"`) {
		t.Fatal("missing actual Button/Tooltip integration")
	}
	body, _, err = prepareFloat(t, New(Props{Shape: Square, Content: content.Number(0), Icon: content.Bool(false)}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, `data-icon="file-text"`) || !strings.Contains(body, `>0</span>`) {
		t.Fatal("zero content lost or unwanted fallback")
	}
}

func TestGroupPreparesChildrenOnceAndKeepsControlOwnersExplicit(t *testing.T) {
	calls := 0
	child := New(Props{ID: "child", Content: content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "one"); return err }))})
	body, _, err := prepareFloat(t, Group(GroupProps{Props: Props{ID: "group", Shape: Square}, Trigger: ClickTrigger}, child))
	if err != nil {
		t.Fatal(err)
	}
	wire := groupWire(t, body)
	if calls != 1 || wire.Controlled || wire.Open || wire.TriggerID == nil || *wire.TriggerID != "group-trigger" {
		t.Fatal(calls, wire)
	}
	if !strings.Contains(body, `data-antgo-float-list-source="true"`) || !strings.Contains(body, "ant-btn-compact-vertical-first-item") || !strings.Contains(body, "ant-btn-compact-vertical-last-item") {
		t.Fatal("missing native Compact child context")
	}
	bound := state.New("float-open", true)
	body, _, err = prepareFloat(t, Group(GroupProps{Bind: state.Bind(bound), Trigger: HoverTrigger}, New(Props{})))
	if err != nil {
		t.Fatal(err)
	}
	wire = groupWire(t, body)
	if !wire.Controlled || !wire.Open || wire.Binding == nil {
		t.Fatal(wire)
	}
	_, _, err = prepareFloat(t, Group(GroupProps{Props: Props{ResolveSemantic: func(semantic.Info) semantic.Slots { t.Fatal("rejected callback ran"); return semantic.Slots{} }}, Bind: state.Bind(bound), Trigger: ClickTrigger}))
	if err == nil {
		t.Fatal("Bind/Go resolver conflict accepted")
	}
	body, _, err = prepareFloat(t, Group(GroupProps{Props: Props{Shape: Square, ClassNames: semantic.ClassNames{"itemIcon": "group-icon"}, Styles: semantic.Styles{"item": {"color": "red"}}}}, antgo.Region("float-child-region", New(Props{ID: "region-child"}))))
	if err != nil {
		t.Fatal(err)
	}
	layoutMatch := regexp.MustCompile(`data-antgo-layout="([^"]+)"`).FindStringSubmatch(body)
	if len(layoutMatch) != 2 {
		t.Fatal("missing nested Region presentation")
	}
	frame, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(html.UnescapeString(layoutMatch[1])))
	if err != nil || frame.FloatGroup == nil || frame.FloatGroup.Shape != "square" || frame.FloatGroup.ClassNames["icon"] != "group-icon" || frame.FloatGroup.Styles[0].Properties["color"] != "red" {
		t.Fatal("nested Region did not capture group presentation", frame.FloatGroup, err)
	}
}

func TestGroupOpenWhenOwnsInitialStateWithoutABinding(t *testing.T) {
	enabled := state.New("enabled", true)
	for _, tc := range []struct {
		condition state.Condition
		open      bool
	}{
		{state.Truth(enabled), true},
		{state.Not(enabled), false},
	} {
		body, _, err := prepareFloat(t, Group(GroupProps{Trigger: ClickTrigger, OpenWhen: tc.condition}, New(Props{ID: "entry"})))
		if err != nil {
			t.Fatal(err)
		}
		wire := groupWire(t, body)
		if !wire.Controlled || wire.Open != tc.open || wire.OpenWhen == nil || wire.Binding != nil {
			t.Fatalf("unexpected open state: %+v", wire)
		}
		before, _, found := strings.Cut(body, `<template data-antgo-float-list-source="true"`)
		if !found || strings.Contains(before, `id="entry"`) != tc.open {
			t.Fatal("SSR menu visibility does not match the controlling condition")
		}
	}
	for _, p := range []GroupProps{
		{Open: option.Some(false), OpenWhen: state.Truth(enabled)},
		{Bind: state.Bind(enabled), OpenWhen: state.Truth(enabled)},
		{Open: option.Some(true), Bind: state.Bind(enabled)},
		{OpenWhen: state.Truth(enabled), Props: Props{ResolveSemantic: func(semantic.Info) semantic.Slots { t.Fatal("rejected callback ran"); return semantic.Slots{} }}},
	} {
		p.Trigger = ClickTrigger
		if _, _, err := prepareFloat(t, Group(p)); err == nil {
			t.Fatal("invalid control owners accepted")
		}
	}
}

func TestProviderButtonSemanticsAreSkippedButOrdinaryStylesRemain(t *testing.T) {
	p := Props{ID: "frozen", Shape: Square, Content: content.Text("Help"), Style: semantic.Style{"padding-left": "7px"}}
	component := New(p)
	p.Style["padding-left"] = "99px"
	provider := config.Props{Button: &config.ButtonConfig{Class: "provider-button", Style: semantic.Style{"letter-spacing": "2px"}, ClassNames: semantic.ClassNames{"root": "forbidden-semantic"}, Styles: semantic.Styles{"root": {"opacity": "0.01"}}, Resolve: semantic.Ref{}}}
	body, head, err := prepareFloat(t, config.Provider(provider, component))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, "forbidden-semantic") || strings.Contains(head, "0.01") || !strings.Contains(body, "provider-button") || !strings.Contains(head, "2px") || !strings.Contains(head, "7px") || strings.Contains(head, "99px") {
		t.Fatal("Button family inheritance or frozen props changed")
	}
}

func TestBackTopSSRVisibilityAndProgressOwnership(t *testing.T) {
	body, _, err := prepareFloat(t, BackTop(BackTopProps{Props: Props{ID: "back"}, ShowProgress: true}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(body, `<template`) || !strings.Contains(body, `data-antgo-float-kind="backtop"`) || !strings.Contains(body, `id="back"`) {
		t.Fatal("BackTop hidden source contract")
	}
	body, _, err = prepareFloat(t, BackTop(BackTopProps{VisibilityHeight: option.Some(0.0)}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(body, `<button`) || !strings.Contains(body, `data-icon="vertical-align-top"`) {
		t.Fatal("BackTop zero threshold SSR")
	}
	_, _, err = prepareFloat(t, BackTop(BackTopProps{Props: Props{ResolveSemantic: func(semantic.Info) semantic.Slots { t.Fatal("continuous Go callback ran"); return semantic.Slots{} }}, ShowProgress: true}))
	if err == nil {
		t.Fatal("continuous callback accepted")
	}
	_, _, err = prepareFloat(t, New(Props{Badge: &badge.Props{Status: option.Some(badge.Error), Text: content.Text("ignored"), Title: content.Text("ignored"), Count: content.Number(9)}}))
	if err != nil {
		t.Fatal(err)
	}
}
