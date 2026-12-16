// Package descriptions presents labelled values in responsive description rows.
package descriptions

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/descriptionsstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Layout string

const (
	Horizontal Layout = "horizontal"
	Vertical   Layout = "vertical"
)

type Item struct {
	Key            key.Value
	Label, Content content.Node
	// Span accepts a finite number, Filled, or a seven-breakpoint numeric map.
	Span                            any
	Class                           string
	Style, LabelStyle, ContentStyle semantic.Style
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []Item
	Column                          any
	Bordered                        bool
	Layout                          Layout
	Colon                           option.Value[bool]
	Size                            config.Size
	Title, Extra                    content.Node
	LabelStyle, ContentStyle        semantic.Style
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}

var parts = []string{"root", "header", "title", "extra", "label", "content"}

func cloneResponsive(raw any) any {
	if raw == nil {
		return nil
	}
	v := reflect.ValueOf(raw)
	if v.Kind() != reflect.Map || v.IsNil() {
		return raw
	}
	copy := reflect.MakeMapWithSize(v.Type(), v.Len())
	for it := v.MapRange(); it.Next(); {
		copy.SetMapIndex(it.Key(), it.Value())
	}
	return copy.Interface()
}
func cloneStyles(styles semantic.Styles) semantic.Styles {
	if styles == nil {
		return nil
	}
	result := make(semantic.Styles, len(styles))
	for part, style := range styles {
		result[part] = maps.Clone(style)
	}
	return result
}
func cloneItems(items []Item) []Item {
	items = slices.Clone(items)
	for i := range items {
		items[i].Span = cloneResponsive(items[i].Span)
		items[i].Style = maps.Clone(items[i].Style)
		items[i].LabelStyle = maps.Clone(items[i].LabelStyle)
		items[i].ContentStyle = maps.Clone(items[i].ContentStyle)
		items[i].ClassNames = maps.Clone(items[i].ClassNames)
		items[i].Styles = cloneStyles(items[i].Styles)
	}
	return items
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Items = cloneItems(p.Items)
	p.Column = cloneResponsive(p.Column)
	p.LabelStyle = maps.Clone(p.LabelStyle)
	p.ContentStyle = maps.Clone(p.ContentStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	return p
}

func itemPart(index int, part string) string { return "item-" + strconv.Itoa(index) + "-" + part }

func semanticState(ctx context.Context, p Props, defaults *semantic.Config, point string) (protocol.SemanticState, error) {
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
	for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slot, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	classes := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
	styles := []protocol.SemanticStyle{}
	allowed := slices.Clone(parts)
	for _, part := range []string{"root", "header", "title", "extra"} {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	for i, item := range p.Items {
		if err = semanticstyles.ValidateSlots(semantic.Slots{ClassNames: item.ClassNames, Styles: item.Styles}, "label", "content"); err != nil {
			return protocol.SemanticState{}, err
		}
		cellPart := itemPart(i, "cell")
		allowed = append(allowed, cellPart)
		styles = append(styles, semanticstyles.OrderedStyle(cellPart, item.Style))
		for _, part := range []string{"label", "content"} {
			alias, itemAlias := p.LabelStyle, item.LabelStyle
			if part == "content" {
				alias, itemAlias = p.ContentStyle, item.ContentStyle
			}
			layers := []semantic.Style{}
			if p.Bordered {
				layers = append(layers, item.Style)
			}
			layers = append(layers, alias, defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part], itemAlias, item.Styles[part])
			name := itemPart(i, part)
			styles = append(styles, semanticstyles.OrderedStyle(name, layers...))
			allowed = append(allowed, name)
			classes[name] = templ.Classes(classes[part], item.ClassNames[part]).String()
		}
	}
	delete(classes, "label")
	delete(classes, "content")
	state := protocol.SemanticState{Key: point, ClassNames: classes, Styles: styles}
	if err = semanticstyles.Validate([]protocol.SemanticState{state}, allowed...); err != nil {
		return protocol.SemanticState{}, err
	}
	return state, nil
}

func responsiveQueries(token map[string]any) (map[string]string, error) {
	if err := gridcontext.ValidateBreakpoints(token); err != nil {
		return nil, err
	}
	queries := map[string]string{}
	for _, point := range gridcontext.Points() {
		name, kind := "screen"+strings.ToUpper(point), "min"
		if point == "xs" {
			name, kind = "screenXSMax", "max"
		}
		value, _, err := semanticstyles.Scalar(token[name], "px")
		if err != nil {
			return nil, err
		}
		queries[point] = "(" + kind + "-width: " + value + ")"
	}
	return queries, nil
}

type view struct {
	Props                                                                     Props
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, BaseClass, CallerClass string
	Semantics                                                                 protocol.SemanticState
	Rows                                                                      []protocol.DescriptionsRow
}

func New(props Props) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if p.Colon.IsNull() {
			return fmt.Errorf("descriptions: Colon cannot be null")
		}
		if p.Layout != "" && p.Layout != Horizontal && p.Layout != Vertical {
			return fmt.Errorf("descriptions: invalid Layout %q", p.Layout)
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Medium && p.Size != config.Middle && p.Size != config.Large && p.Size != "default" {
			return fmt.Errorf("descriptions: invalid Size %q", p.Size)
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		for _, node := range []content.Node{p.Title, p.Extra} {
			if err = node.Validate(); err != nil {
				return err
			}
		}
		for _, item := range p.Items {
			for _, node := range []content.Node{item.Label, item.Content} {
				if err = node.Validate(); err != nil {
					return err
				}
			}
		}
		profiles, semanticItems, err := layoutProfiles(p)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if p.Size == "" {
			p.Size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		defaults := settings.Descriptions
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "descriptions", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("descriptions: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "descriptions", p.Key)
		if err != nil {
			return err
		}
		states := make([]protocol.SemanticState, 0, len(profiles))
		for i, profile := range profiles {
			semanticProps := cloneProps(p)
			semanticProps.Column = profile.Column
			semanticProps.Items = semanticItems[i]
			state, err := semanticState(ctx, semanticProps, defaults, profile.Key)
			if err != nil {
				return err
			}
			states = append(states, state)
		}
		css, err := semanticstyles.OwnedCSSPriority(id, states, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(descriptionsstyles.ID(prefix, hash, settings.CSSVar.Prefix), descriptionsstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		queries, err := responsiveQueries(resolved.Token)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		if frozen.Size == "default" {
			warnings = append(warnings, devwarning.Add(ctx, "Descriptions", "deprecated", "`size=\"default\"` is deprecated. Please use `size=\"large\"` instead.", strict)...)
		}
		for _, name := range []string{"labelStyle", "contentStyle"} {
			present := frozen.LabelStyle != nil
			if name == "contentStyle" {
				present = frozen.ContentStyle != nil
			}
			if present {
				warnings = append(warnings, devwarning.Add(ctx, "Descriptions", "deprecated", "`"+name+"` is deprecated. Please use `styles."+strings.TrimSuffix(name, "Style")+"` instead.", strict)...)
			}
		}
		for _, profile := range profiles {
			if !profile.Exceed {
				continue
			}
			restore := func() {}
			if !profiles[0].Exceed {
				restore = scope.DeferStyles()
			}
			warnings = append(warnings, devwarning.Add(ctx, "Descriptions", "usage", "Sum of column `span` in a line not match `column` of Descriptions.", strict)...)
			restore()
			break
		}
		wire := protocol.DescriptionsConfig{Profiles: profiles, Semantics: states, Warnings: warnings, Events: events, Queries: queries, HashClass: hash, ZeroRuntime: zero}
		encoded, err := protocol.Marshal("DescriptionsConfig", wire)
		if err != nil {
			return err
		}
		base := templ.Classes(prefix, defaults.Class, templ.KV(prefix+"-medium", p.Size == config.Medium || p.Size == config.Middle), templ.KV(prefix+"-small", p.Size == config.Small), templ.KV(prefix+"-bordered", p.Bordered), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), p.Class, p.RootClass).String()
		scope.Require("descriptions")
		return template(view{Props: p, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), BaseClass: base, CallerClass: templ.Classes(defaults.Class, p.Class, p.RootClass).String(), Semantics: states[0], Rows: profiles[0].Rows}).Render(ctx, w)
	})
}

// Styles explicitly opts a zero-runtime application into the static stylesheet.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("descriptions-static")
		return nil
	})
}

func (v view) layout() string {
	if v.Props.Layout == Vertical {
		return "vertical"
	}
	return "horizontal"
}
func (v view) partClass(base, part string) string {
	return templ.Classes(base, v.Semantics.ClassNames[part]).String()
}
func (v view) cellPart(index int, kind string) string {
	if v.Props.Bordered {
		return itemPart(index, kind)
	}
	return itemPart(index, "cell")
}
func (v view) cellBase(index int, kind string) string {
	base := v.Prefix + "-item"
	if v.Props.Bordered {
		base += "-" + kind
	}
	return templ.Classes(base, v.Props.Items[index].Class).String()
}
func (v view) labelBase() string {
	return templ.Classes(v.Prefix+"-item-label", templ.KV(v.Prefix+"-item-no-colon", !v.Props.Colon.Or(true))).String()
}
