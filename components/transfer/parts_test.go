package transfer

import (
	"bytes"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
	"testing"
)

func renderStandalone(t *testing.T, component templ.Component) string {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = component.Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	return body.String()
}
func TestStandaloneListOnlyMountsRequestedSection(t *testing.T) {
	for _, side := range []Side{Source, Target} {
		t.Run(string(side), func(t *testing.T) {
			node := List(side, Props[int]{ID: "part", DataSource: []Item{{Key: 1, Title: "One", Label: content.Text("One")}, {Key: 2, Title: "Two", Label: content.Text("Two")}}, ShowSearch: true, OneWay: true})
			body := renderStandalone(t, node)
			actual, _, _ := strings.Cut(body, `<template data-antgo-transfer-sources=`)
			if strings.Count(actual, `data-antgo-transfer-section=`) != 1 || !strings.Contains(actual, `data-antgo-transfer-section="`+string(side)+`"`) || strings.Contains(body, "data-antgo-transfer-action=") {
				t.Fatal("extra actions or sections rendered")
			}
			if strings.Count(actual, "data-antgo-transfer-item=") != 2 || !strings.Contains(actual, `data-antgo-component="input"`) {
				t.Fatal("missing data or search input")
			}
			if strings.Contains(actual, "data-antgo-transfer-remove=") != (side == Target) {
				t.Fatal("one-way remove is for target items only")
			}
		})
	}
}
func TestStandaloneOperationKeepsDirectionAndOneWayExtra(t *testing.T) {
	options := OperationProps{ID: "actions", Direction: config.RTL, RightActive: true, OneWay: true, Actions: []content.Node{content.Text("Move"), content.Text("Extra")}}
	body := renderStandalone(t, Operation(options))
	if !strings.Contains(body, `id="actions-action-right"`) || strings.Contains(body, `id="actions-action-left"`) || !strings.Contains(body, "Extra") || !strings.Contains(body, "anticon-left") {
		t.Fatal("one-way operation or RTL arrow was lost")
	}
	options.OneWay = false
	controls := options.controls("")
	if len(controls) != 2 || controls[0].Direction != Right || controls[0].Disabled || controls[1].Direction != Left || !controls[1].Disabled {
		t.Fatalf("incorrect action states: %+v", controls)
	}
}
