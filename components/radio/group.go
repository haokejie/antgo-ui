package radio

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/radiostyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"slices"
)

type OptionType string

const (
	DefaultOption OptionType = "default"
	ButtonOption  OptionType = "button"
)

type ButtonStyle string

const (
	Outline ButtonStyle = "outline"
	Solid   ButtonStyle = "solid"
)

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type GroupChange[T any] struct {
	Checked bool `json:"checked"`
	Value   *T   `json:"value"`
}
type ChoiceChange[T any] struct {
	Checked bool `json:"checked"`
	Value   T    `json:"value"`
}
type GroupOption[T any] struct {
	HasLabel            option.Value[bool]
	Value               T
	Label               templ.Component
	ID, Class           string
	Title               option.Value[string]
	Style               semantic.Style
	Attrs               templ.Attributes
	Disabled            option.Value[bool]
	Required, AutoFocus bool
	OnChange            event.Binding[ChoiceChange[T]]
}
type GroupProps[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Attrs                           templ.Attributes
	Name, Role                      option.Value[string]
	Options                         []GroupOption[T]
	Value, DefaultValue             option.Value[*T]
	Bind                            state.Binding[*T]
	Disabled                        option.Value[bool]
	Size                            config.Size
	OptionType                      OptionType
	ButtonStyle                     ButtonStyle
	Orientation                     Orientation
	Vertical, Block                 bool
	OnChange                        event.Binding[GroupChange[T]]
	Events                          event.DOMEvents
	Style                           semantic.Style
	// Group parts are root, item, itemIcon and itemLabel. ResolveSemantic
	// receives the effective group settings and selection at render time.
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	ResolveSemantic semantic.Resolver
}
type groupView struct {
	Hash                                                 string
	ID, Prefix, Theme, CSSVar, Classes, StateKey, Config string
	Role                                                 option.Value[string]
	Attrs, FieldRoot                                     templ.Attributes
	Content                                              templ.Component
}

func cloneGroup[T any](props GroupProps[T]) GroupProps[T] {
	props.Attrs = maps.Clone(props.Attrs)
	props.Events = slices.Clone(props.Events)
	props.Style = maps.Clone(props.Style)
	slots := semantic.Clone(semantic.Slots{ClassNames: props.ClassNames, Styles: props.Styles})
	props.ClassNames, props.Styles = slots.ClassNames, slots.Styles
	props.Options = slices.Clone(props.Options)
	for i, o := range props.Options {
		props.Options[i].Style = maps.Clone(o.Style)
		props.Options[i].Attrs = maps.Clone(o.Attrs)
	}
	for _, value := range []*option.Value[*T]{&props.Value, &props.DefaultValue} {
		if source, ok := value.Get(); ok && source != nil {
			item := *source
			*value = option.Some(&item)
		}
	}
	return props
}

func Group[T any](props GroupProps[T], children ...templ.Component) templ.Component {
	props = cloneGroup(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := props
		if p.Disabled.IsNull() {
			return fmt.Errorf("radio: Group disabled cannot be null")
		}
		if p.OptionType != "" && p.OptionType != DefaultOption && p.OptionType != ButtonOption {
			return fmt.Errorf("radio: invalid optionType")
		}
		if p.ButtonStyle == "" {
			p.ButtonStyle = Outline
		}
		if p.ButtonStyle != Outline && p.ButtonStyle != Solid {
			return fmt.Errorf("radio: invalid buttonStyle")
		}
		if p.Orientation != "" && p.Orientation != Horizontal && p.Orientation != Vertical {
			return fmt.Errorf("radio: invalid orientation")
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Medium && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("radio: invalid Group size")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "role"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "radio", p.PrefixCls)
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
		id, err := control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		id, err = scope.InstanceID(ctx, id, "radio-group", p.Key)
		if err != nil {
			return err
		}
		item, err := codec.For[T]()
		if err != nil {
			return err
		}
		if err := radiocontext.ValidateItem(item); err != nil {
			return err
		}
		v, d := p.Value, p.DefaultValue
		// Explicit logical undefined has the same native static value as omission.
		// Bind and Form remain explicit owners of their model values.
		if !p.Bind.IsSet() && control.FieldRoot(ctx) == nil {
			if current, ok := v.Get(); ok && current != nil {
				logical, err := encodeValue(option.Some[any](*current))
				if err != nil {
					return err
				}
				if logical.Kind == "undefined" {
					v = option.Value[*T]{}
				}
			}
		}
		if v.IsNull() {
			v = option.Some((*T)(nil))
		}
		if d.IsNull() {
			d = option.Some((*T)(nil))
		}
		if v.IsSet() && !p.Bind.IsSet() {
			d = option.Value[*T]{}
		}
		// A named field supplies value. An initial undefined field can still
		// display the Group default without writing it into the Form store.
		var formDefault option.Value[*T]
		if control.FieldRoot(ctx) != nil && !v.IsSet() && !p.Bind.IsSet() {
			formDefault = d
			d = option.Value[*T]{}
		}
		selected, controlled, binding, err := control.Resolve(ctx, v, d, p.Bind, (*T)(nil))
		if err != nil {
			return err
		}
		selection := item
		yes := true
		selection.Nullable = &yes
		bindingMissing := false
		if binding != nil {
			for _, m := range scope.Models() {
				if m.Name != binding.Model {
					continue
				}
				raw, err := json.Marshal(binding.Path)
				if err != nil {
					return err
				}
				var parts []any
				if err = json.Unmarshal(raw, &parts); err != nil {
					return err
				}
				var initial any
				if err = json.Unmarshal(m.Initial, &initial); err != nil {
					return err
				}
				actual, _, present, err := codec.At(m.Codec, initial, parts)
				bindingMissing = !present
				if err != nil {
					return err
				}
				left, err := protocol.Marshal("Codec", actual)
				if err != nil {
					return err
				}
				right, err := protocol.Marshal("Codec", selection)
				if err != nil {
					return err
				}
				if !bytes.Equal(left, right) {
					return fmt.Errorf("radio: Group selection codec mismatch")
				}
			}
		}
		selectedValue := protocol.ComputedValue{Kind: "undefined"}
		if controlled || d.IsSet() {
			if selected == nil {
				selectedValue.Kind = "null"
			} else {
				selectedValue, err = encodeValue(option.Some[any](*selected))
				if err != nil {
					return err
				}
			}
		}
		if bindingMissing {
			selectedValue = protocol.ComputedValue{Kind: "undefined"}
		}
		if fallback, ok := formDefault.Get(); ok && selectedValue.Kind == "undefined" {
			selected = fallback
			selectedValue = protocol.ComputedValue{Kind: "null"}
			if fallback != nil {
				selectedValue, err = encodeValue(option.Some[any](*fallback))
				if err != nil {
					return err
				}
			}
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			attrs["data-antgo-radio-form-default"] = "true"
		}
		role := p.Role
		if !role.IsSet() {
			role = option.Some("radiogroup")
		}
		size := p.Size
		if size == "" {
			size = settings.ComponentSize
		}
		vertical := p.Vertical
		if p.Orientation != "" {
			vertical = p.Orientation == Vertical
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		frame := protocol.RadioContext{Owner: id, Prefix: prefix, Disabled: p.Disabled.Or(settings.ComponentDisabled), Block: p.Block, OptionType: string(p.OptionType), Item: item, Value: selectedValue, InForm: control.FieldRoot(ctx) != nil}
		if n, ok := p.Name.Get(); ok {
			frame.Name = &n
		} else if !p.Name.IsSet() {
			n := id + "-name"
			frame.Name = &n
		}
		root, member, err := semanticstyles.ResolveChoiceGroup(ctx, semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, p.Style, p.ResolveSemantic, func() semantic.Info {
			current := p
			current.Disabled = option.Some(frame.Disabled)
			current.Size = size
			current.Vertical = vertical
			current.Orientation = Horizontal
			if vertical {
				current.Orientation = Vertical
			}
			if p.OptionType == "" {
				current.OptionType = DefaultOption
			}
			current.Name = groupName(&frame)
			current.Value = option.Value[*T]{}
			if selectedValue.Kind != "undefined" {
				current.Value = option.Some(selected)
			}
			return semantic.Info{Props: cloneGroup(current)}
		})
		if err != nil {
			return err
		}
		frame.ItemSemantics = member
		styles := []protocol.SemanticState{root}
		css, err := radiostyles.SemanticCSS(id, styles)
		if err != nil {
			return err
		}
		hash, err := radiostyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		if err := radiocontext.Validate(&frame); err != nil {
			return err
		}
		wire := protocol.RadioGroupConfig{Context: frame, Controlled: controlled, Binding: binding, OnChange: change, Events: events, Semantics: styles, AntPrefix: settings.PrefixCls}
		encoded, err := protocol.Marshal("RadioGroupConfig", wire)
		if err != nil {
			return err
		}
		fieldRoot := control.FieldRoot(ctx)
		for k, v := range control.FieldAttrs(ctx, attrs) {
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			attrs[k] = v
		}
		ctx = control.WithoutField(ctx)
		ctx = radiocontext.With(ctx, &frame)
		ctx, nodes := render.Children(ctx, children)
		if len(p.Options) > 0 {
			nodes = make([]templ.Component, len(p.Options))
			for i, o := range p.Options {
				nodes[i] = choice(o, true)
			}
		}
		classes := templ.Classes(prefix+"-group", prefix+"-group-"+string(p.ButtonStyle), templ.KV(prefix+"-group-large", size == config.Large), templ.KV(prefix+"-group-small", size == config.Small), templ.KV(prefix+"-group-vertical", vertical), templ.KV(prefix+"-group-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-group-block", p.Block), p.Class, p.RootClass, root.ClassNames["root"]).String()
		stateKey := render.StateKey(p.ID, p.Key)
		if stateKey != "" {
			identity, err := protocol.Marshal("Codec", item)
			if err != nil {
				return err
			}
			stateKey = fmt.Sprintf("radio-group-%x-%s", sha256.Sum256(identity), stateKey)
		}
		scope.Require("radio")
		return groupTemplate(groupView{Hash: hash, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Classes: classes, StateKey: stateKey, Config: string(encoded), Role: role, Attrs: attrs, FieldRoot: fieldRoot, Content: render.Group(nodes...)}).Render(ctx, w)
	})
}
func Choice[T any](p GroupOption[T]) templ.Component { return choice(p, false) }
func choice[T any](p GroupOption[T], fromOptions bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		group := radiocontext.Current(ctx)
		if group == nil {
			return fmt.Errorf("radio: Choice requires Group context")
		}
		val, err := encodeValue(option.Some[any](p.Value))
		if err != nil {
			return err
		}
		stored, err := radiocontext.Store(group.Item, val)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		q := Props{Value: option.Some[any](p.Value), ID: p.ID, Class: p.Class, Title: p.Title, Disabled: p.Disabled, Required: p.Required, AutoFocus: p.AutoFocus, Attrs: maps.Clone(p.Attrs), Style: maps.Clone(p.Style), HasLabel: p.HasLabel}
		if fromOptions {
			q.PrefixCls = group.Prefix
		}
		label := p.Label
		if label == nil {
			text := ""
			if val.Kind != "undefined" && val.Kind != "null" {
				text, err = nativeText(val)
				if err != nil {
					return err
				}
			}
			label = templ.Raw(templ.EscapeString(text))
			if !q.HasLabel.IsSet() {
				q.HasLabel = option.Some(text != "")
			}
		}

		return newRadio(q, false, &member{owner: group, value: val, stored: stored, change: change, fromOptions: fromOptions}, []templ.Component{label}).Render(ctx, w)
	})
}
