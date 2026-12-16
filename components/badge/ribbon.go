package badge

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
)

type view struct {
	Hash                                                                    string
	ID, Prefix, Theme, CSSVar, Base, StateKey, Config, State, Classes, Kind string
	Attrs                                                                   templ.Attributes
	Body, Source, Text, Indicator                                           templ.Component
	TextVisible, Status                                                     bool
	Selected                                                                protocol.SemanticState
}

// Ribbon places a corner label around its children. Ref identifies its wrapper.
func Ribbon(props RibbonProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneRibbon(props)
		p.Attrs = maps.Clone(p.Attrs)
		p.Style = maps.Clone(p.Style)
		p.ClassNames = maps.Clone(p.ClassNames)
		if p.Styles != nil {
			p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
		}
		if p.Placement == "" {
			p.Placement = End
		}
		if p.Placement != Start && p.Placement != End {
			return fmt.Errorf("badge.Ribbon: invalid placement")
		}
		if err := p.Text.Validate(); err != nil {
			return err
		}
		if err := p.Body.Validate(); err != nil {
			return err
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Ribbon
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "ribbon", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.id != "" {
			if stable != "" && stable != p.Ref.id {
				return fmt.Errorf("badge.Ribbon: ID and Ref disagree")
			}
			stable = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, stable, "ribbon", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		fresh := func() RibbonProps {
			v := cloneRibbon(p)
			v.Attrs = maps.Clone(p.Attrs)
			v.Style = maps.Clone(p.Style)
			v.ClassNames = maps.Clone(p.ClassNames)
			if p.Styles != nil {
				v.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
			}
			return v
		}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: fresh()})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: fresh()}))
		}
		for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(s, "root", "content", "indicator"); err != nil {
				return err
			}
		}
		color := p.Color.Or("")
		custom := color != "" && !slices.Contains(presets, color)
		baseStyle := semantic.Style{}
		if custom {
			baseStyle["background"] = color
		}
		styles := semantic.Styles{}
		for _, name := range []string{"root", "content", "indicator"} {
			styles[name] = semanticstyles.MergeStyle(defaults.Styles[name], provider.Styles[name], p.Styles[name], local.Styles[name])
		}
		styles["indicator"] = semanticstyles.MergeStyle(baseStyle, defaults.Styles["indicator"], provider.Styles["indicator"], defaults.Style, p.Styles["indicator"], local.Styles["indicator"], p.Style)
		if custom {
			styles["corner"] = semantic.Style{"color": color}
		}
		s := protocol.SemanticState{Key: "ribbon", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
		c := protocol.BadgeConfig{Kind: "ribbon", CustomStyle: map[string]string{}, Count: protocol.BadgeValue{Kind: "undefined"}, Text: nodeValue(p.Text), Title: protocol.BadgeValue{Kind: "undefined"}, Size: "medium", Placement: string(p.Placement), AntPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, ScrollPrefix: settings.PrefixCls + "-scroll-number", Semantics: []protocol.SemanticState{s}, Events: []protocol.DOMListener{}, Warnings: []protocol.DevWarning{}}
		if p.Color.IsSet() && !p.Color.IsNull() {
			c.Color = &color
		}
		c.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		hash, err := register(ctx, id, prefix, c)
		if err != nil {
			return err
		}
		ctx, nodes := render.Children(ctx, children)
		var body bytes.Buffer
		if err = contents.Render(p.Body, nil).Render(ctx, &body); err != nil {
			return err
		}
		if err = render.Group(nodes...).Render(ctx, &body); err != nil {
			return err
		}
		indicatorClass := classes(prefix, p.Class, defaults.Class, s.ClassNames["indicator"], prefix+"-placement-"+string(p.Placement), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-color-"+color, slices.Contains(presets, color)))
		indicator := element.HTML("div")(part(id, "indicator", indicatorClass), render.Group(element.HTML("span")(part(id, "content", classes(prefix+"-content", s.ClassNames["content"])), contents.Render(p.Text, nil)), element.HTML("div")(part(id, "corner", prefix+"-corner"), nil)))
		encoded, err := protocol.Marshal("BadgeConfig", c)
		if err != nil {
			return err
		}
		base := classes(prefix+"-wrapper", p.RootClass)
		scope.Require("badge")
		return template(view{Hash: hash, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Base: base, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), State: "ribbon", Classes: classes(base, s.ClassNames["root"]), Attrs: p.Attrs, Body: cached(body.Bytes()), Indicator: indicator, Kind: "ribbon"}).Render(ctx, w)
	})
}

func cloneRibbon(p RibbonProps) RibbonProps {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	return p
}
