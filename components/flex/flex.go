// Package flex provides a wrapper-free flexbox container with native element support.
package flex

import (
	"context"
	"fmt"
	"io"
	"reflect"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/layoutfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/basiccomponentstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	AutoFocus                       bool
	Component                       element.Renderer
	Orientation                     Orientation
	Vertical                        option.Value[bool]
	// Wrap accepts bool or "wrap", "nowrap", "wrap-reverse". False adds no wrap rule.
	Wrap           any
	Justify, Align string
	// Gap accepts a preset (small/medium/middle/large), a CSS string, or a numeric pixel value.
	Gap any
	// Flex accepts a CSS string or a unitless number; nil preserves Style.flex.
	Flex  any
	Style semantic.Style
}

var wraps = []string{"wrap", "nowrap", "wrap-reverse"}
var aligns = []string{"center", "start", "end", "flex-start", "flex-end", "self-start", "self-end", "baseline", "normal", "stretch"}
var justifies = []string{"flex-start", "flex-end", "start", "end", "center", "space-between", "space-around", "space-evenly", "stretch", "normal", "left", "right"}
var presets = []string{"small", "medium", "middle", "large"}

func wrap(value any) (string, error) {
	if value == nil {
		return "", nil
	}
	if reflect.TypeOf(value).Kind() == reflect.Bool {
		if reflect.ValueOf(value).Bool() {
			return "wrap", nil
		}
		return "", nil
	}
	if reflect.TypeOf(value).Kind() == reflect.String {
		text := reflect.ValueOf(value).String()
		if text == "" || slices.Contains(wraps, text) {
			return text, nil
		}
	}
	return "", fmt.Errorf("flex: wrap requires bool or wrap/nowrap/wrap-reverse")
}

// Styles loads structural CSS for ZeroRuntime use with the specified prefixes.
func Styles(prefixes ...string) templ.Component {
	return basiccomponentstyles.Styles("flex", prefixes...)
}

func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, family := layoutfamily.Consume(ctx)
		if err := layoutfamily.Validate(family); err != nil {
			return err
		}
		content := append([]templ.Component{}, children...)
		content = append(content, templ.GetChildren(ctx))
		ctx = templ.ClearChildren(ctx)
		p := props
		if err := render.Attributes(p.Attrs, "id", "class", "style", "dir", "lang", "autofocus"); err != nil {
			return err
		}
		nativeAttrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if p.Vertical.IsNull() {
			return fmt.Errorf("flex: vertical cannot be null")
		}
		if p.Orientation != "" && p.Orientation != Horizontal && p.Orientation != Vertical {
			return fmt.Errorf("flex: invalid orientation %q", p.Orientation)
		}
		if p.Align != "" && !slices.Contains(aligns, p.Align) {
			return fmt.Errorf("flex: unsupported align %q; use Style for other CSS values", p.Align)
		}
		if p.Justify != "" && !slices.Contains(justifies, p.Justify) {
			return fmt.Errorf("flex: unsupported justify %q; use Style for other CSS values", p.Justify)
		}
		wrapValue, err := wrap(p.Wrap)
		if err != nil {
			return err
		}
		gap, hasGap, err := semanticstyles.Scalar(p.Gap, "px")
		if err != nil {
			return fmt.Errorf("flex: gap: %w", err)
		}
		gapPreset := ""
		if p.Gap != nil && reflect.TypeOf(p.Gap).Kind() == reflect.String && slices.Contains(presets, gap) {
			gapPreset = gap
		}
		flexValue, hasFlex, err := semanticstyles.Scalar(p.Flex, "")
		if err != nil {
			return fmt.Errorf("flex: flex: %w", err)
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "flex", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		hash, err := basiccomponentstyles.Prepare(ctx, scope, "flex", prefix, settings.CSSVar.Prefix)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("flex: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "flex", p.Key)
		if err != nil {
			return err
		}
		defaults := settings.Flex
		if defaults == nil {
			defaults = &config.FlexConfig{}
		}
		vertical := p.Vertical.Or(defaults.Vertical.Or(false))
		if p.Orientation != "" {
			vertical = p.Orientation == Vertical
		}
		align := p.Align
		// Fixed upstream utils overwrites its explicit stretch entry. Only omitted
		// align in a vertical layout produces the stretch class.
		if align == "stretch" {
			align = ""
		} else if align == "" && vertical {
			align = "stretch"
		}
		style := semanticstyles.MergeStyle(defaults.Style, p.Style)
		if hasFlex {
			style["flex"] = flexValue
		}
		if hasGap && gapPreset == "" {
			style["gap"] = gap
		}
		state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": style})}
		if family != nil {
			ordinary := semantic.Style{}
			if hasFlex {
				ordinary["flex"] = flexValue
			}
			if hasGap && gapPreset == "" {
				ordinary["gap"] = gap
			}
			layers := append([]protocol.SemanticStyle{semanticstyles.OrderedStyle("root", defaults.Style, p.Style, ordinary)}, family.OrderedStyles...)
			state.Styles = []protocol.SemanticStyle{semanticstyles.MergeOrderedStyles("root", layers...)}
		}
		states := []protocol.SemanticState{state}
		if err = semanticstyles.Validate(states, "root"); err != nil {
			return err
		}
		css, err := semanticstyles.CSS(id, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		encoded, err := protocol.Marshal("FlexConfig", protocol.FlexConfig{Semantics: states, Events: listeners, AutoFocus: p.AutoFocus})
		if err != nil {
			return err
		}
		classes := templ.Classes(p.Class, p.RootClass, defaults.Class, prefix, hash,
			templ.KV(prefix+"-wrap-"+wrapValue, wrapValue != ""), templ.KV(prefix+"-align-"+align, align != ""), templ.KV(prefix+"-justify-"+p.Justify, p.Justify != ""),
			templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-gap-"+gapPreset, gapPreset != ""), templ.KV(prefix+"-vertical", vertical)).String()
		attrs := nativeAttrs
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		managed := templ.Attributes{
			"id": id, "class": strings.TrimSpace(classes + " " + settings.CSSVar.Key), "dir": string(settings.Direction), "lang": strings.ReplaceAll(settings.Locale.Name(), "_", "-"),
			"data-antgo-component": "flex", "data-antgo-prefix": prefix, "data-antgo-theme": themeID, "data-antgo-state-key": render.StateKey(p.ID, p.Key),
			"data-antgo-props": string(encoded), "data-antgo-css-var": settings.CSSVar.Key, "data-antgo-css-var-user": classes,
			"data-antgo-structural-hash": hash,
			"data-antgo-reset":           "false", "data-antgo-semantic-owner": id, "data-antgo-semantic-state": "static",
			"data-antgo-flex-vertical": fmt.Sprint(vertical), "data-antgo-flex-wrap": wrapValue, "data-antgo-flex-align": align, "data-antgo-flex-justify": p.Justify, "data-antgo-flex-gap": gapPreset,
		}
		for key, value := range managed {
			attrs[key] = value
		}
		if family != nil {
			for key, value := range family.Attributes {
				attrs[key] = value
			}
		}
		if p.AutoFocus {
			attrs["autofocus"] = true
		}
		component := p.Component
		if component == nil {
			component = element.HTML("div")
		}
		if len(listeners) == 0 && !p.AutoFocus {
			scope.RequireLayout("flex")
		} else {
			scope.Require("flex")
		}
		root := component(attrs, render.Group(content...))
		if root == nil {
			return fmt.Errorf("flex: custom component must return a native root")
		}
		return root.Render(ctx, w)
	})
}
