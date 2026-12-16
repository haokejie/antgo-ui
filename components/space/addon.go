package space

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/spacestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
)

type AddonProps struct {
	ID, Class, PrefixCls string
	Ref                  Ref
	Key                  key.Value
	Attrs                templ.Attributes
	Events               event.DOMEvents
	Variant              string
	Status               string
	Disabled             bool
	Style                semantic.Style
}

func Addon(props AddonProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, body := render.Children(ctx, children)
		p := props
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		if p.Variant == "" {
			p.Variant = "outlined"
		}
		if !slices.Contains([]string{"outlined", "filled", "borderless", "underlined"}, p.Variant) {
			return fmt.Errorf("space.Addon: invalid variant")
		}
		if !slices.Contains([]string{"", "error", "warning"}, p.Status) {
			return fmt.Errorf("space.Addon: invalid status")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "space-addon", p.PrefixCls)
		if err != nil {
			return err
		}
		id, err := identity(ctx, p.ID, p.Ref, p.Key)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		sem := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": semanticstyles.MergeStyle(p.Style)})}
		encoded, err := descriptor(ctx, id, "addon", p.Events, sem, nil)
		if err != nil {
			return err
		}
		state := compact.Current(ctx)
		size := ""
		if state != nil {
			size = state.Size
		}
		classes := templ.Classes(prefix, p.Class, prefix+"-variant-"+p.Variant, compact.Classes(prefix, state, settings.Direction == config.RTL), templ.KV(prefix+"-"+size, size != ""), templ.KV(prefix+"-disabled", p.Disabled), templ.KV(prefix+"-status-"+p.Status, p.Status != "")).String()
		attrs := templ.Attributes{}
		for key, value := range p.Attrs {
			attrs[key] = value
		}
		for key, value := range compact.Attributes(state) {
			attrs[key] = value
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("space")
		hash, err := spacestyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return template(view{Hash: hash, ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: encoded, Direction: string(settings.Direction), Classes: classes, Kind: "addon", Semantics: sem, Content: render.Group(body...), Attrs: attrs, AddonSize: size, Variant: p.Variant, Status: p.Status, Disabled: p.Disabled}).Render(ctx, w)
	})
}
