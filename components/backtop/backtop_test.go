package backtop

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderBackTop(t *testing.T, node templ.Component) (string, protocol.BackTopConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.BackTopConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
	if err != nil {
		return "", protocol.BackTopConfig{}, err
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", protocol.BackTopConfig{}, err
	}
	var head bytes.Buffer
	if err = page.Head().Render(t.Context(), &head); err != nil {
		return "", protocol.BackTopConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="backtop"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing BackTop descriptor")
	}
	wire, err := protocol.Decode[protocol.BackTopConfig]("BackTopConfig", []byte(html.UnescapeString(match[1])))
	return head.String() + body.String(), wire, err
}

func TestChildSourcesRenderOnceAndDeclarationsAreCaptured(t *testing.T) {
	for _, visible := range []bool{false, true} {
		calls := 0
		attrs := templ.Attributes{"data-audit": "original"}
		style := semantic.Style{"color": "red"}
		node := Child(element.HTML("section"), ChildProps{Class: "custom", Attrs: attrs, Style: style, Content: content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls++
			_, err := io.WriteString(w, "only-source")
			return err
		}))})
		component := New(Props{ID: "single", Child: node, VisibilityHeight: option.Some(400.0)})
		if visible {
			component = New(Props{ID: "single", Child: node, VisibilityHeight: option.Some(0.0)})
		}
		attrs["data-audit"] = "changed"
		style["color"] = "green"
		output, wire, err := renderBackTop(t, component)
		if err != nil {
			t.Fatal(err)
		}
		if calls != 1 || strings.Count(output, "only-source") != 1 || !wire.ChildRef || wire.Warnings == nil {
			t.Fatal("finite source must execute once with a real ref and non-null warnings", calls, wire.ChildRef)
		}
		if !strings.Contains(output, `data-audit="original"`) || strings.Contains(output, `data-audit="changed"`) || !strings.Contains(output, "color:red") {
			t.Fatal("Child attributes/style changed after declaration")
		}
		source := strings.Index(output, `<template id="single-source"`)
		content := strings.Index(output, "only-source")
		if source < 0 || (visible && content > source) || (!visible && content < source) {
			t.Fatal("source must occur only in the visible root or inert source template")
		}
		if !visible && !strings.Contains(output, `data-antgo-reset="false"></div><template`) {
			t.Fatal("hidden root must stay exactly empty for native :empty selectors")
		}
	}
}

func TestChildTruthinessPresenceAndNativeRootAttributes(t *testing.T) {
	for _, node := range []content.Node{{}, content.Null(), content.Bool(false), content.Number(0), content.Text("")} {
		output, wire, err := renderBackTop(t, New(Props{ID: "fallback", VisibilityHeight: option.Some(0.0), Child: node}))
		if err != nil || !wire.ChildRef || !strings.Contains(output, "ant-back-top-content") {
			t.Fatal("native children || defaultElement fallback changed", node.Kind(), err)
		}
	}
	output, wire, err := renderBackTop(t, New(Props{ID: "empty", VisibilityHeight: option.Some(0.0), Duration: option.Some(-1.0), Child: content.Bool(true), Target: container.None()}))
	if err != nil || wire.ChildRef || wire.Target == nil || wire.Target.Kind != "null" || !strings.Contains(output, `duration="-1"`) || !strings.Contains(output, `data-antgo-reset="false"></div><template`) {
		t.Fatal("truthy non-element child or explicit native attrs changed", err)
	}
	output, wire, err = renderBackTop(t, New(Props{ID: "negative", VisibilityHeight: option.Some(-1.0), Child: content.Text("hidden-text")}))
	if err != nil || wire.VisibilityHeight != -1 || wire.Duration != 450 || wire.Target != nil || wire.ChildRef || strings.Contains(output, ` duration=`) || strings.Index(output, "hidden-text") < strings.Index(output, "<template") {
		t.Fatal("only height zero starts visible; unset duration/target must remain native defaults", err)
	}
}

func TestInvalidDeclarationsFailBeforeRenderingGoContent(t *testing.T) {
	calls := 0
	child := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	for _, props := range []Props{
		{VisibilityHeight: option.Some(math.Inf(1)), Child: child},
		{Duration: option.Some(math.NaN()), Child: child},
		{Duration: option.Null[float64](), Child: child},
		{Target: container.Element("invalid target"), Child: child},
		{Attrs: templ.Attributes{"duration": 1}, Child: child},
	} {
		if err := New(props).Render(t.Context(), io.Discard); err == nil {
			t.Fatal("invalid declaration accepted")
		}
	}
	if calls != 0 {
		t.Fatal("invalid declarations executed child content", calls)
	}
}
