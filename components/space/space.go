// Package space implements separated logical items, compact controls and addons.
package space

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/spacestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
)

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Size                            any
	Orientation                     Orientation
	Vertical                        option.Value[bool]
	// Direction and Split are deprecated; Orientation and Separator take precedence.
	Direction        Orientation
	Split, Separator content.Node
	Align            string
	Wrap             bool
	ClassNames       semantic.ClassNames
	Styles           semantic.Styles
	Style            semantic.Style
	ResolveSemantic  semantic.Resolver
}
type itemView struct {
	Body, Separator             templ.Component
	HasSeparator, BareSeparator bool
}
type view struct {
	Hash                                                        string
	ID, Prefix, Theme, CSSVar, Config, Direction, Classes, Kind string
	Props                                                       Props
	Semantics                                                   protocol.SemanticState
	Items                                                       []itemView
	Content                                                     templ.Component
	Attrs                                                       templ.Attributes
	Orientation                                                 Orientation
	AddonSize, Variant, Status, Row, Col                        string
	Disabled, Block                                             bool
}

func orientation(value Orientation, vertical option.Value[bool], legacy Orientation) (Orientation, error) {
	if vertical.IsNull() {
		return "", fmt.Errorf("space: null vertical")
	}
	for _, x := range []Orientation{value, legacy} {
		if x != "" && x != Horizontal && x != Vertical {
			return "", fmt.Errorf("space: invalid orientation")
		}
	}
	if value != "" {
		return value, nil
	}
	if v, ok := vertical.Get(); ok {
		if v {
			return Vertical, nil
		}
		return Horizontal, nil
	}
	if legacy != "" {
		return legacy, nil
	}
	return Horizontal, nil
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	if p.Styles != nil {
		next := semantic.Styles{}
		for part, s := range p.Styles {
			next[part] = maps.Clone(s)
		}
		p.Styles = next
	}
	if p.Size != nil {
		v, err := configuration.SpaceSize(p.Size)
		if err == nil {
			if v.Pair {
				h, _ := configuration.GapValue(v.Horizontal)
				z, _ := configuration.GapValue(v.Vertical)
				p.Size = [2]any{h, z}
			} else {
				p.Size, _ = configuration.GapValue(v.Horizontal)
			}
		}
	}
	return p
}
func identity(ctx context.Context, id string, ref Ref, k key.Value) (string, error) {
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", fmt.Errorf("space: ID and Ref disagree")
		}
		id = ref.id
	}
	s, err := render.FromContext(ctx)
	if err != nil {
		return "", err
	}
	return s.InstanceID(ctx, id, "space", k)
}
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		p := cloneProps(props)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "space", p.PrefixCls)
		if err != nil {
			return err
		}
		p.Orientation, err = orientation(p.Orientation, p.Vertical, p.Direction)
		if err != nil {
			return err
		}
		if p.Align == "" && p.Orientation == Horizontal {
			p.Align = "center"
		}
		if p.Align != "" && !slices.Contains([]string{"start", "end", "center", "baseline", "stretch"}, p.Align) {
			return fmt.Errorf("space: invalid align")
		}
		defaults := settings.Space
		if defaults == nil {
			defaults = &config.SpaceConfig{}
		}
		if p.Size == nil {
			p.Size = defaults.Size
		}
		if p.Size == nil {
			p.Size = "small"
		}
		size, err := configuration.SpaceSize(p.Size)
		if err != nil {
			return err
		}
		horizontalSize, _ := configuration.GapValue(size.Horizontal)
		verticalSize, _ := configuration.GapValue(size.Vertical)
		separator := p.Separator
		if separator.IsNullish() {
			separator = p.Split
		}
		if err = validateNode(ctx, separator); err != nil {
			return err
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
		}
		for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(s, "root", "item", "separator"); err != nil {
				return err
			}
		}
		style := semantic.Styles{}
		for _, part := range []string{"root", "item", "separator"} {
			style[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
		}
		gap := semantic.Style{}
		if p.Wrap {
			gap["flex-wrap"] = "wrap"
		}
		for name, value := range map[string]any{"column-gap": horizontalSize, "row-gap": verticalSize} {
			if n, ok := value.(float64); ok && n != 0 {
				gap[name] = themeengine.NumberString(n) + "px"
			}
		}
		style["root"] = semanticstyles.MergeStyle(gap, defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
		selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(style)}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("space")
		warnings := func() []protocol.DevWarning {
			out := []protocol.DevWarning{}
			strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
			if p.Direction != "" {
				out = append(out, devwarning.Add(ctx, "Space", "deprecated", "`direction` is deprecated. Please use `orientation` instead.", strict)...)
			}
			if p.Split.IsSet() {
				out = append(out, devwarning.Add(ctx, "Space", "deprecated", "`split` is deprecated. Please use `separator` instead.", strict)...)
			}
			return out
		}()
		if err = semanticstyles.Validate([]protocol.SemanticState{selected}, "root", "item", "separator"); err != nil {
			return err
		}
		nodes, err := collect(ctx, children, slot, false)
		if err != nil {
			return err
		}
		if !rootPresent(nodes) {
			return nil
		}
		id, err := identity(ctx, p.ID, p.Ref, p.Key)
		if err != nil {
			return err
		}
		encoded, err := descriptor(ctx, id, "space", p.Events, selected, warnings)
		if err != nil {
			return err
		}
		visible := []layoutNode{}
		for _, n := range nodes {
			if n.present() {
				visible = append(visible, n)
			}
		}
		items := []itemView{}
		for index, n := range visible {
			body := n
			sep := separator
			hasSep := index < len(visible)-1 && !sep.IsNullish() && !(sep.Kind() == "bool" && !sep.BoolValue()) && !(sep.Kind() == "text" && sep.TextValue() == "")
			items = append(items, itemView{Body: templ.ComponentFunc(func(_ context.Context, w io.Writer) error { return body.render(body.ctx, w) }), HasSeparator: hasSep, BareSeparator: sep.Kind() == "number" && sep.NumberValue() == 0, Separator: contents.Render(sep, nil)})
		}
		classes := templ.Classes(prefix, prefix+"-"+string(p.Orientation), defaults.Class, p.Class, p.RootClass, selected.ClassNames["root"], templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-align-"+p.Align, p.Align != "")).String()
		for _, axisValue := range []struct {
			axis  string
			value any
		}{{"row", verticalSize}, {"col", horizontalSize}} {
			axis, value := axisValue.axis, axisValue.value
			if preset, ok := value.(string); ok {
				classes += " " + prefix + "-gap-" + axis + "-" + preset
			}
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		p.Class = classes
		hash, err := spacestyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return template(view{Hash: hash, ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: encoded, Direction: string(settings.Direction), Classes: classes, Kind: "space", Props: p, Semantics: selected, Items: items, Orientation: p.Orientation, Row: preset(verticalSize), Col: preset(horizontalSize), Attrs: p.Attrs}).Render(ctx, w)
	})
}
func descriptor(ctx context.Context, id, kind string, listeners event.DOMEvents, state protocol.SemanticState, warnings []protocol.DevWarning) (string, error) {
	states := []protocol.SemanticState{state}
	if err := semanticstyles.Validate(states, "root", "item", "separator"); err != nil {
		return "", err
	}
	css, err := semanticstyles.DirectCSS(id, states)
	if err != nil {
		return "", err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", err
	}
	if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
		return "", err
	}
	events, err := control.DOMEvents(ctx, listeners)
	if err != nil {
		return "", err
	}
	data, err := protocol.Marshal("SpaceConfig", protocol.SpaceConfig{Kind: kind, Events: events, Semantics: states, Warnings: warnings})
	return string(data), err
}

// NoCompactStyle clears Compact item context for descendants, including nested Regions.
func NoCompactStyle(children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, merged := render.Children(ctx, children)
		return render.Group(merged...).Render(compact.With(ctx, nil), w)
	})
}

func preset(value any) string { s, _ := value.(string); return s }

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return spacestyles.Sheet.Styles(prefixes...)
}
