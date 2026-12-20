package render

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/internal/avatarcontext"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/layoutcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"html"
	"io"

	"github.com/a-h/templ"
)

// RegionContext is the render context carried by a replacement boundary. A
// component may forward it from a real Go outlet to its owned Region without
// creating a second theme or layout context store.
func RegionContext(ctx context.Context) (string, string, error) {
	themeID, err := ThemeID(ctx)
	if err != nil {
		return "", "", err
	}
	anchor := anchorcontext.Current(ctx)
	if err = anchorcontext.Validate(anchor); err != nil {
		return "", "", err
	}
	provider := tooltipcontext.Metadata(ctx)
	if provider != nil {
		if err = anchorcontext.Validate(provider.Anchor); err != nil {
			return "", "", err
		}
	}
	frame, _ := appcontext.Current(ctx)
	app, err := appcontext.Wire(frame)
	if err != nil {
		return "", "", err
	}
	layout, err := protocol.Marshal("LayoutContext", protocol.LayoutContext{App: app, Compact: compact.Current(ctx), FloatGroup: floatcontext.Current(ctx), Anchor: anchor, Grid: gridcontext.Current(ctx), Layout: layoutcontext.Layout(ctx), Sider: layoutcontext.Sider(ctx), Radio: radiocontext.Current(ctx), Avatar: avatarcontext.Current(ctx), FormVariant: variantcontext.Current(ctx), TooltipUnique: tooltipcontext.Current(ctx), TooltipProvider: provider})
	return themeID, string(layout), err
}

// Region declares a named boundary that a typed event response can replace.
// Stable ID/Key values preserve permitted component state across replacements.
func Region(id string, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := FromContext(ctx)
		if err != nil {
			return err
		}
		if id == "" {
			return fmt.Errorf("antgo: Region ID is required")
		}
		if err = scope.ClaimID(id); err != nil {
			return err
		}
		ctx, merged := Children(ctx, children)
		scope.interactive = true
		ctx = WithRegion(ctx, id)
		themeID, layout, err := RegionContext(ctx)
		if err != nil {
			return err
		}
		if _, err = fmt.Fprintf(w, `<div id="%s" data-antgo-region="%s" data-antgo-revision="1" data-antgo-theme="%s" data-antgo-layout="%s">`, html.EscapeString(id), html.EscapeString(id), themeID, html.EscapeString(layout)); err != nil {
			return err
		}
		if err = Group(merged...).Render(ctx, w); err != nil {
			return err
		}
		_, err = io.WriteString(w, "</div>")
		return err
	})
}
