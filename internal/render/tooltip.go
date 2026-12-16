package render

import (
	"context"
	"crypto/sha256"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/internal/avatarcontext"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/layoutcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"html"
	"io"
	"strings"
	"unicode/utf8"
)

func TooltipProviderID(group string) string {
	return fmt.Sprintf("antgo-tooltip-provider-%x", sha256.Sum256([]byte(group)))
}

func TooltipProviderContext(ctx context.Context) (protocol.TooltipProviderContext, error) {
	theme, err := ThemeID(ctx)
	if err != nil {
		return protocol.TooltipProviderContext{}, err
	}
	anchor := anchorcontext.Current(ctx)
	if err = anchorcontext.Validate(anchor); err != nil {
		return protocol.TooltipProviderContext{}, err
	}
	frame, _ := appcontext.Current(ctx)
	app, err := appcontext.Wire(frame)
	if err != nil {
		return protocol.TooltipProviderContext{}, err
	}
	return protocol.TooltipProviderContext{App: app, Theme: theme, FloatGroup: floatcontext.Current(ctx), Anchor: anchor, Grid: gridcontext.Current(ctx), Layout: layoutcontext.Layout(ctx), Sider: layoutcontext.Sider(ctx), Radio: radiocontext.Current(ctx), Avatar: avatarcontext.Current(ctx), FormVariant: variantcontext.Current(ctx)}, nil
}

// The inert marker owns the shared popup's lifetime, without wrapping children.
func TooltipProviderMarker(ctx context.Context, w io.Writer, group string) error {
	if group == "" || !utf8.ValidString(group) || strings.ContainsAny(group, "\x00\r\n") {
		return fmt.Errorf("tooltip: empty provider group")
	}
	scope, err := FromContext(ctx)
	if err != nil {
		return err
	}
	id := TooltipProviderID(group)
	if err = scope.ClaimID(id); err != nil {
		return err
	}
	theme, err := ThemeID(ctx)
	if err != nil {
		return err
	}
	data, err := protocol.Marshal("TooltipUniqueProviderConfig", protocol.TooltipUniqueProviderConfig{Group: group})
	if err != nil {
		return err
	}
	scope.Require("tooltip")
	_, err = fmt.Fprintf(w, `<template id="%s" data-antgo-component="tooltip" data-antgo-tooltip-provider="%s" data-antgo-theme="%s" data-antgo-state-key="%s" data-antgo-props="%s"></template>`, id, html.EscapeString(group), theme, html.EscapeString("tooltip-provider:"+group), html.EscapeString(string(data)))
	return err
}
