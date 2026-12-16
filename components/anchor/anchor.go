package anchor

import (
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"maps"
	"math"
	"reflect"
	"slices"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/anchorstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "item", "itemTitle", "indicator"}

func cloneLink(p LinkProps) LinkProps { p.Title = freezeTitle(p.Title); return p }
func itemLink(item Item) LinkProps {
	return LinkProps{ID: item.ID, Class: item.Class, PrefixCls: item.PrefixCls, Key: item.Key, Href: item.Href, Target: item.Target, Title: item.Title, Replace: item.Replace, TargetOffset: item.TargetOffset}
}
func cloneItems(items []Item) []Item {
	if items == nil {
		return nil
	}
	result := make([]Item, len(items))
	for i, item := range items {
		result[i] = item
		result[i].Title = freezeTitle(item.Title)
		result[i].Children = cloneItems(item.Children)
	}
	return result
}
func cloneProps(p Props) Props {
	p.Items = cloneItems(p.Items)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	if props, ok := p.Affix.(*affix.Props); ok && props != nil {
		copy := *props
		copy.Style = maps.Clone(props.Style)
		copy.Attrs = maps.Clone(props.Attrs)
		copy.Events = slices.Clone(props.Events)
		p.Affix = &copy
	}
	return p
}
func numeric(name string, value option.Value[float64]) (*float64, error) {
	if value.IsNull() {
		return nil, fmt.Errorf("anchor: %s cannot be null", name)
	}
	if number, ok := value.Get(); ok {
		if math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991 {
			return nil, fmt.Errorf("anchor: %s must be finite and safe", name)
		}
		return &number, nil
	}
	return nil, nil
}
func semantics(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)}
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		if part == "root" {
			maxHeight := "100vh"
			if number, ok := p.OffsetTop.Get(); ok && number != 0 {
				maxHeight = "calc(100vh - " + themeengine.NumberString(number) + "px)"
			}
			layers = append([]semantic.Style{{"max-height": maxHeight}}, layers...)
		}
		state.Styles = append(state.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, parts...)
}

// New consumes actual Go/templ titles and legacy Link children once. Explicit
// Items, including an empty slice, take precedence over legacy children.
func New(props Props, children ...templ.Component) templ.Component {
	validationErr := newDeclarationValidator().items(props.Items, 0)
	var frozen Props
	var nodes []templ.Component
	if validationErr == nil {
		frozen, nodes = cloneProps(props), slices.Clone(children)
	}
	return templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
		if validationErr != nil {
			return validationErr
		}
		p := cloneProps(frozen)
		ctx, body := render.Children(ctx, nodes)
		legacy := false
		for _, child := range body {
			if child != nil {
				v := reflect.ValueOf(child)
				if v.Kind() != reflect.Func || v.Pointer() != reflect.ValueOf(templ.NopComponent).Pointer() {
					legacy = true
				}
			}
		}
		if p.Direction == "" {
			p.Direction = Vertical
		}
		if p.Direction != Vertical && p.Direction != Horizontal {
			return fmt.Errorf("anchor: invalid direction")
		}
		offset, err := numeric("OffsetTop", p.OffsetTop)
		if err != nil {
			return err
		}
		targetOffset, err := numeric("TargetOffset", p.TargetOffset)
		if err != nil {
			return err
		}
		bounds, err := numeric("Bounds", p.Bounds)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Anchor
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "anchor", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "anchor", p.Key)
		if err != nil {
			return err
		}
		state, err := semantics(ctx, p, defaults)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(anchorstyles.ID(prefix, hash, settings.CSSVar.Prefix), anchorstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		target, err := configuration.EncodeContainer(p.Target)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		var current *protocol.Expression
		if p.GetCurrentAnchor.IsSet() {
			raw, err := p.GetCurrentAnchor.JSON(false)
			if err != nil {
				return err
			}
			parsed, err := protocol.Decode[protocol.Expression]("Expression", raw)
			if err != nil {
				return err
			}
			current = &parsed
		}
		enabled := true
		affixProps := affix.Props{}
		switch value := p.Affix.(type) {
		case nil:
		case bool:
			enabled = value
		case *affix.Props:
			if value != nil {
				affixProps = *value
			}
		default:
			return fmt.Errorf("anchor: Affix must be bool or *affix.Props")
		}
		warnings := []protocol.DevWarning{}
		if legacy {
			warnings = append(warnings, devwarning.Add(ctx, "Anchor", "deprecated", "`Anchor children` is deprecated. Please use `items` instead.", false)...)
		}
		if p.Direction == Horizontal {
			for _, item := range p.Items {
				if item.Children != nil {
					warnings = append(warnings, devwarning.Add(ctx, "Anchor", "usage", "`Anchor items#children` is not supported when `Anchor` direction is horizontal.", false)...)
					break
				}
			}
		}
		wire := protocol.AnchorConfig{HashClass: hash, ZeroRuntime: zero, CallerClass: templ.Classes(p.Class, p.RootClass, defaults.Class, state.ClassNames["root"]).String(), Direction: string(p.Direction), Affix: enabled, OffsetTop: offset, TargetOffset: targetOffset, Bounds: bounds, Target: target, GetCurrentAnchor: current, OnChange: change, OnClick: click, ClickOptions: protocol.AnchorClickOptions{PreventDefault: p.ClickOptions.PreventDefault, StopPropagation: p.ClickOptions.StopPropagation}, Semantics: []protocol.SemanticState{state}, Warnings: warnings}
		encoded, err := protocol.Marshal("AnchorConfig", wire)
		if err != nil {
			return err
		}
		frame := &anchorcontext.Frame{Owner: id, Direction: string(p.Direction), Semantics: state}
		if p.Items != nil {
			body = items(p.Items, id, p.Replace, p.Direction)
		}
		callerClasses := templ.Classes(prefix+"-wrapper", prefix+"-css-var", templ.KV(prefix+"-wrapper-horizontal", p.Direction == Horizontal), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), p.Class, p.RootClass, defaults.Class, state.ClassNames["root"]).String()
		classes := templ.Classes(callerClasses, hash, settings.CSSVar.Key).String()
		attrs := templ.Attributes{"id": id, "class": classes, "data-antgo-component": "anchor", "data-antgo-anchor-kind": "root", "data-antgo-prefix": prefix, "data-antgo-theme": theme, "data-antgo-state-key": render.StateKey(p.ID, p.Key), "data-antgo-props": string(encoded), "data-antgo-reset": "false", "data-antgo-semantic-owner": id, "data-antgo-semantic-state": "static", "data-antgo-css-var": settings.CSSVar.Key, "data-antgo-css-var-user": callerClasses, "data-antgo-css-var-caller": wire.CallerClass}
		inner := templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
			return tag(ctx, out, "div", templ.Attributes{"class": templ.Classes(prefix, templ.KV(prefix+"-fixed", !enabled && !p.ShowInkInFixed)).String(), "data-antgo-anchor-content": id}, templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
				if err := tag(ctx, out, "span", templ.Attributes{"class": templ.Classes(prefix+"-ink", state.ClassNames["indicator"]).String(), "data-antgo-semantic-part": "indicator", "data-antgo-semantic-part-owner": id}, nil); err != nil {
					return err
				}
				return render.Group(body...).Render(anchorcontext.With(ctx, frame), out)
			}))
		})
		wrapper := templ.ComponentFunc(func(ctx context.Context, out io.Writer) error { return tag(ctx, out, "div", attrs, inner) })
		scope.Require("anchor")
		if !enabled {
			return wrapper.Render(ctx, out)
		}
		if affixProps.ID == "" && affixProps.Ref.ID() == "" {
			affixProps.ID = id + "-affix"
		}
		if !affixProps.OffsetTop.IsSet() {
			affixProps.OffsetTop = p.OffsetTop
		}
		if !affixProps.Target.IsSet() {
			affixProps.Target = p.Target
		}
		return affix.New(affixProps, wrapper).Render(ctx, out)
	})
}

func items(values []Item, owner string, replace option.Value[bool], direction Direction) []templ.Component {
	result := make([]templ.Component, len(values))
	for i, item := range values {
		p := cloneLink(itemLink(item))
		if p.ID == "" {
			identity := p.Key.Canonical()
			if identity == "" {
				identity = fmt.Sprint(i)
			}
			p.ID = fmt.Sprintf("%s-item-%x", owner, sha256.Sum256([]byte(identity)))
		}
		if !p.Replace.IsSet() {
			p.Replace = replace
		}
		nested := []templ.Component{}
		if direction != Horizontal {
			nested = items(item.Children, p.ID, replace, direction)
		}
		result[i] = Link(p, nested...)
	}
	return result
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("anchor-static")
		scope.Require("affix-static")
		return nil
	})
}
