package segmented

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/segmentedstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"strconv"
	"strings"
)

var parts = []string{"root", "icon", "label", "item"}

type optionView struct {
	Label, Icon       content.Node
	Class             string
	Disabled, Checked bool
	Title             *string
	Tooltip           *tooltip.Props
}
type view struct {
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, BaseClass, CallerClass string
	Attrs, FieldRoot                                                          templ.Attributes
	Options                                                                   []optionView
	Name                                                                      *string
	Disabled, Vertical, DefaultTabIndex                                       bool
	Semantics                                                                 protocol.SemanticState
}

func semanticState[T any](ctx context.Context, p Props[T], defaults *semantic.Config) (protocol.SemanticState, error) {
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
	styles := []protocol.SemanticStyle{}
	for _, part := range parts {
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
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, parts...)
}

func optionTitle[T any](option Option[T]) *string {
	if option.Title.IsSet() {
		if option.Title.IsNull() {
			return nil
		}
		title, _ := option.Title.Get()
		return &title
	}
	// An icon transforms the React label into a Fragment before rc normalization.
	if option.Icon.Truthy() {
		return nil
	}
	var title string
	switch option.Label.Kind() {
	case "text":
		title = option.Label.TextValue()
	case "number":
		title = themeengine.NumberString(option.Label.NumberValue())
	case "bool":
		title = strconv.FormatBool(option.Label.BoolValue())
	default:
		return nil
	}
	return &title
}

func tooltipProps(raw any) (*tooltip.Props, error) {
	switch tip := raw.(type) {
	case nil:
		return nil, nil
	case string:
		if tip == "" {
			return nil, nil
		}
		return &tooltip.Props{Title: content.Text(tip)}, nil
	case tooltip.Props:
		if tip.RenderTrigger != nil {
			return nil, fmt.Errorf("segmented: Tooltip trigger is owned by the option")
		}
		copy := cloneTooltip(tip)
		return &copy, nil
	default:
		return nil, fmt.Errorf("segmented: Tooltip requires string or tooltip.Props")
	}
}

func New[T any](props Props[T]) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if p.Disabled.IsNull() || p.Vertical.IsNull() {
			return fmt.Errorf("segmented: boolean options cannot be null")
		}
		if p.Shape != "" && p.Shape != Default && p.Shape != Round {
			return fmt.Errorf("segmented: invalid Shape")
		}
		if p.Orientation != "" && p.Orientation != Horizontal && p.Orientation != Vertical {
			return fmt.Errorf("segmented: invalid Orientation")
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Medium && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("segmented: invalid Size")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "disabled", "name", "value"); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		attrsNormalized := templ.Attributes{}
		for name, value := range p.Attrs {
			lower := strings.ToLower(name)
			if _, duplicate := attrsNormalized[lower]; duplicate {
				return fmt.Errorf("segmented: duplicate HTML attribute %q", lower)
			}
			attrsNormalized[lower] = value
		}
		p.Attrs = attrsNormalized
		options, wireOptions, err := normalizeOptions(p.Options)
		if err != nil {
			return err
		}
		if p.Options == nil {
			p.Options = []Option[T]{}
		}
		if p.Shape == "" {
			p.Shape = Default
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "segmented", p.PrefixCls)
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
				return fmt.Errorf("segmented: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		p.ID, err = control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "segmented", p.Key)
		if err != nil {
			return err
		}
		state, err := prepareSelection(ctx, p, wireOptions)
		if err != nil {
			return err
		}
		defaults := settings.Segmented
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		semantics, err := semanticState(ctx, p, defaults)
		if err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{semantics}, 4)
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
			if err = scope.RegisterSharedStyle(segmentedstyles.ID(prefix, hash, settings.CSSVar.Prefix), segmentedstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		condition, conditionValue, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		disabled := p.Disabled.Or(false) || conditionValue
		vertical := p.Vertical.Or(false)
		if p.Orientation != "" {
			vertical = p.Orientation == Vertical
		}
		mergedSize := p.Size
		if mergedSize == "" {
			mergedSize, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		motionName := p.MotionName
		if motionName == "" {
			motionName = "thumb-motion"
		}
		var name *string
		if !p.Name.IsSet() {
			generated := id + "-name"
			name = &generated
		} else if !p.Name.IsNull() {
			text, _ := p.Name.Get()
			name = &text
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		wire := protocol.SegmentedConfig{Value: state.value, DefaultValue: state.defaultValue, Controlled: state.controlled, Binding: state.binding, ValueCodec: state.valueCodec, ChangeCodec: state.changeCodec, Options: wireOptions, Name: name, Disabled: p.Disabled.Or(false), DisabledWhen: condition, Vertical: vertical, MotionName: motionName, HashClass: hash, ZeroRuntime: zero, Semantics: []protocol.SemanticState{semantics}, Events: events, OnChange: change}
		encoded, err := protocol.Marshal("SegmentedConfig", wire)
		if err != nil {
			return err
		}
		selected := state.value
		if selected.Kind == "undefined" {
			selected = state.defaultValue
		}
		views := make([]optionView, len(options))
		for i, item := range options {
			tip, err := tooltipProps(item.Tooltip)
			if err != nil {
				return err
			}
			if tip != nil && tip.ID == "" && tip.Ref.ID() == "" {
				tip.ID = id + "-tooltip-" + strconv.Itoa(i)
			}
			views[i] = optionView{Label: item.Label, Icon: item.Icon, Class: item.Class, Disabled: disabled || item.Disabled, Checked: equalValue(wireOptions[i].Value, selected), Title: optionTitle(item), Tooltip: tip}
		}
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		for key, value := range control.FieldAttrs(ctx, attrs) {
			attrs[key] = value
		}
		if _, set := attrs["role"]; !set {
			attrs["role"] = "radiogroup"
		}
		if _, set := attrs["aria-label"]; !set {
			attrs["aria-label"] = "segmented control"
		}
		if _, set := attrs["aria-orientation"]; !set {
			orientation := "horizontal"
			if vertical {
				orientation = "vertical"
			}
			attrs["aria-orientation"] = orientation
		}
		_, customTabIndex := attrs["tabindex"]
		if !customTabIndex && !disabled {
			attrs["tabindex"] = "0"
		}
		base := templ.Classes(prefix, p.Class, p.RootClass, defaults.Class, templ.KV(prefix+"-block", p.Block), templ.KV(prefix+"-sm", mergedSize == config.Small), templ.KV(prefix+"-lg", mergedSize == config.Large), templ.KV(prefix+"-vertical", vertical), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-shape-round", p.Shape == Round)).String()
		scope.Require("segmented")
		return template(view{ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), BaseClass: base, CallerClass: templ.Classes(p.Class, p.RootClass, defaults.Class).String(), Attrs: attrs, FieldRoot: control.FieldRoot(ctx), Options: views, Name: name, Disabled: disabled, Vertical: vertical, DefaultTabIndex: !customTabIndex, Semantics: semantics}).Render(control.WithoutField(ctx), w)
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("segmented-static")
		return nil
	})
}

func (v view) rootClass() string {
	return templ.Classes(v.BaseClass, v.Semantics.ClassNames["root"], templ.KV(v.Prefix+"-disabled", v.Disabled)).String()
}
func (v view) labelAttrs(index int, forward templ.Attributes) templ.Attributes {
	item := v.Options[index]
	attrs := maps.Clone(forward)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	extra := ""
	if text, ok := attrs["class"].(string); ok {
		extra = text
	}
	attrs["class"] = templ.Classes(item.Class, v.Prefix+"-item", v.Semantics.ClassNames["item"], templ.KV(v.Prefix+"-item-disabled", item.Disabled), templ.KV(v.Prefix+"-item-selected", item.Checked), templ.KV(v.Prefix+"-item-selected-text", item.Checked), extra).String()
	attrs["data-antgo-segmented-index"] = strconv.Itoa(index)
	attrs["data-antgo-segmented-baseclass"] = item.Class
	attrs["data-antgo-semantic-part"] = "item"
	attrs["data-antgo-semantic-part-owner"] = v.ID
	return attrs
}
func (v view) option(index int) templ.Component {
	if v.Options[index].Tooltip == nil {
		return optionTemplate(v, index, nil, optionBody(v, index))
	}
	props := cloneTooltip(*v.Options[index].Tooltip)
	props.RenderTrigger = func(attrs templ.Attributes, body templ.Component) templ.Component {
		return optionTemplate(v, index, attrs, body)
	}
	return tooltip.New(props, optionBody(v, index))
}
