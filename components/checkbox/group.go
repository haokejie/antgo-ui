package checkbox

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/checkboxstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"math"
	"slices"
	"strings"
)

// GroupValue accepts a homogeneous scalar or value.Value for a heterogeneous
// group of strings, finite safe numbers and booleans.
type GroupValue interface {
	value.Value |
		~string | ~bool | ~int | ~int8 | ~int16 | ~int32 | ~int64 | ~uint | ~uint16 | ~uint32 | ~uint64 | ~float32 | ~float64
}
type GroupChange[T GroupValue] struct {
	Values []T `json:"values"`
}
type ChoiceChange[T GroupValue] struct {
	Checked bool `json:"checked"`
	Value   T    `json:"value"`
}
type GroupOption[T GroupValue] struct {
	Ref                                Ref
	RootClass                          string
	OnFocus, OnBlur, OnKeyDown         event.Binding[event.DOMEvent]
	Events                             event.DOMEvents
	ClassNames                         semantic.ClassNames
	Style                              semantic.Style
	Styles                             semantic.Styles
	ResolveSemantic                    semantic.Resolver
	Value                              T
	Label                              templ.Component
	ID, Class, Title                   string
	Attrs                              templ.Attributes
	Disabled                           option.Value[bool]
	Required, Indeterminate, AutoFocus bool
	OnChange                           event.Binding[ChoiceChange[T]]
}
type GroupProps[T GroupValue] struct {
	ID, Class, Name, PrefixCls string
	Key                        key.Value
	Attrs                      templ.Attributes
	Options                    []GroupOption[T]
	Value, DefaultValue        option.Value[[]T]
	Bind                       state.Binding[[]T]
	Disabled                   option.Value[bool]
	OnChange                   event.Binding[GroupChange[T]]
	// Group parts are root, item, itemIcon and itemLabel. ResolveSemantic
	// receives the selection and effective disabled value at render time.
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
type groupKey struct{}
type renderGroup struct {
	id, prefix, name, theme, direction, lang string
	disabled                                 bool
	item                                     protocol.Codec
	itemSemantics                            *protocol.SemanticState
	selected                                 map[string]bool
	seen                                     map[string]bool
}
type groupView struct {
	Hash                                                        string
	CSSVar                                                      string
	ID, Class, Prefix, Direction, Lang, Theme, Config, StateKey string
	Attrs, FieldRoot                                            templ.Attributes
	Content                                                     templ.Component
}
type choiceView struct {
	appearance
	group                                                 *renderGroup
	ID, Title, Config, Value                              string
	Checked, Disabled, Required, Indeterminate, AutoFocus bool
	Attrs                                                 templ.Attributes
	Label                                                 templ.Component
}

func cloneGroup[T GroupValue](props GroupProps[T]) GroupProps[T] {
	props.Attrs = maps.Clone(props.Attrs)
	props.Style = maps.Clone(props.Style)
	slots := semantic.Clone(semantic.Slots{ClassNames: props.ClassNames, Styles: props.Styles})
	props.ClassNames, props.Styles = slots.ClassNames, slots.Styles
	props.Options = slices.Clone(props.Options)
	for i, member := range props.Options {
		props.Options[i] = cloneChoice(member)
	}
	if value, ok := props.Value.Get(); ok {
		props.Value = option.Some(slices.Clone(value))
	}
	if value, ok := props.DefaultValue.Get(); ok {
		props.DefaultValue = option.Some(slices.Clone(value))
	}
	return props
}

// Group manages one array value. Options take precedence over children when nonempty.
func Group[T GroupValue](props GroupProps[T], children ...templ.Component) templ.Component {
	props = cloneGroup(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if selected, ok := props.Value.Get(); ok && selected == nil {
			return fmt.Errorf("checkbox: use an explicit empty Group value instead of nil")
		}
		if selected, ok := props.DefaultValue.Get(); ok && selected == nil {
			return fmt.Errorf("checkbox: use an explicit empty Group default value instead of nil")
		}
		if props.Disabled.IsNull() {
			return fmt.Errorf("checkbox: group disabled cannot be null")
		}
		if err := render.Attributes(props.Attrs, "id", "class", "dir", "lang", "role", "tabindex"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "checkbox", props.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		id, err := control.FieldID(ctx, props.ID)
		if err != nil {
			return err
		}
		id, err = scope.InstanceID(ctx, id, "checkbox-group", props.Key)
		if err != nil {
			return err
		}
		value, controlled, binding, err := control.Resolve(ctx, props.Value, props.DefaultValue, props.Bind, []T{})
		if err != nil {
			return err
		}
		item, err := codec.For[T]()
		if err != nil {
			return err
		}
		if item.Kind != "string" && item.Kind != "boolean" && item.Kind != "number" && item.Kind != "value" || item.Nullable != nil && *item.Nullable {
			return fmt.Errorf("checkbox: Group requires non-null scalar items")
		}
		if binding != nil {
			for _, model := range scope.Models() {
				if model.Name != binding.Model {
					continue
				}
				var parts []any
				raw, err := json.Marshal(binding.Path)
				if err != nil {
					return err
				}
				if err = json.Unmarshal(raw, &parts); err != nil {
					return err
				}
				array, _, _, err := codec.At(model.Codec, nil, parts)
				if err != nil {
					return err
				}
				if array.Kind != "array" || array.Items == nil || array.Format != nil {
					return fmt.Errorf("checkbox: Group requires a continuous array")
				}
				left, err := protocol.Marshal("Codec", *array.Items)
				if err != nil {
					return err
				}
				right, err := protocol.Marshal("Codec", item)
				if err != nil {
					return err
				}
				if !bytes.Equal(left, right) {
					return fmt.Errorf("checkbox: Group item codec mismatch")
				}
			}
		}
		if value == nil {
			value = []T{}
		}
		values := make([]json.RawMessage, len(value))
		selectedKeys := make(map[string]bool, len(value))
		for i, selected := range value {
			values[i], err = json.Marshal(selected)
			if err != nil {
				return err
			}
			if err = codec.Validate(item, values[i]); err != nil {
				return err
			}
			key, err := choiceKey(values[i])
			if err != nil {
				return err
			}
			selectedKeys[key] = true
		}
		change, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		wire := protocol.CheckboxGroupConfig{Value: values, Controlled: controlled, Disabled: props.Disabled.Or(settings.ComponentDisabled), Item: item, Binding: binding, OnChange: change}
		root, member, err := semanticstyles.ResolveChoiceGroup(ctx, semantic.Slots{ClassNames: props.ClassNames, Styles: props.Styles}, props.Style, props.ResolveSemantic, func() semantic.Info {
			current := cloneGroup(props)
			current.Disabled = option.Some(wire.Disabled)
			current.Value = option.Some(slices.Clone(value))
			return semantic.Info{Props: current}
		})
		if err != nil {
			return err
		}
		if len(root.ClassNames) > 0 || len(root.Styles) > 0 {
			wire.Semantics = []protocol.SemanticState{root}
			css, err := semanticstyles.OwnedCSSPriority(id, wire.Semantics, 6)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
				return err
			}
		}
		raw, err := protocol.Marshal("CheckboxGroupConfig", wire)
		if err != nil {
			return err
		}
		attrs := templ.Attributes{}
		if wire.Semantics != nil {
			attrs["data-antgo-semantic-owner"] = id
			attrs["data-antgo-semantic-state"] = "static"
		}
		for name, value := range props.Attrs {
			attrs[name] = value
		}
		for name, value := range control.FieldAttrs(ctx, attrs) {
			attrs[name] = value
		}
		fieldRoot := control.FieldRoot(ctx)
		ctx = control.WithoutField(ctx)
		group := &renderGroup{id: id, prefix: prefix, name: props.Name, theme: theme, direction: string(settings.Direction), lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), disabled: wire.Disabled, item: item, itemSemantics: member, selected: selectedKeys, seen: map[string]bool{}}
		ctx = context.WithValue(ctx, groupKey{}, group)
		ctx, content := render.Children(ctx, children)
		if len(props.Options) > 0 {
			content = make([]templ.Component, len(props.Options))
			for i, opt := range props.Options {
				content[i] = Choice(opt)
			}
		}
		scope.Require("checkbox")
		stateKey := render.StateKey(props.ID, props.Key)
		if stateKey != "" {
			format := ""
			if item.Format != nil {
				format = *item.Format
			}
			stateKey = "group-" + item.Kind + "-" + format + "-" + stateKey
		}
		hash, err := checkboxstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return groupTemplate(groupView{Hash: hash, CSSVar: settings.CSSVar.Key, ID: id, Class: templ.Classes(props.Class, root.ClassNames["root"]).String(), Prefix: prefix, Direction: group.direction, Lang: group.lang, Theme: theme, Config: string(raw), StateKey: stateKey, Attrs: attrs, FieldRoot: fieldRoot, Content: render.Group(content...)}).Render(ctx, w)
	})
}

func (p GroupOption[T]) presentation() Props {
	return Props{ID: p.ID, Ref: p.Ref, Class: p.Class, RootClass: p.RootClass, Disabled: p.Disabled, Indeterminate: p.Indeterminate, AutoFocus: p.AutoFocus, Attrs: p.Attrs, OnFocus: p.OnFocus, OnBlur: p.OnBlur, OnKeyDown: p.OnKeyDown, Events: p.Events, ClassNames: p.ClassNames, Style: p.Style, Styles: p.Styles, ResolveSemantic: p.ResolveSemantic}
}

func cloneChoice[T GroupValue](p GroupOption[T]) GroupOption[T] {
	snapshot := cloneProps(p.presentation())
	p.Attrs, p.ClassNames, p.Style, p.Styles, p.Events = snapshot.Attrs, snapshot.ClassNames, snapshot.Style, snapshot.Styles, snapshot.Events
	return p
}

// Choice renders a typed Checkbox.Group member, including custom Go label content.
func Choice[T GroupValue](props GroupOption[T]) templ.Component {
	props = cloneChoice(props)
	value, encodeErr := json.Marshal(props.Value)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if encodeErr != nil {
			return encodeErr
		}
		event, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		label := props.Label
		if label == nil {
			key, err := choiceKey(value)
			if err != nil {
				return err
			}
			text, err := choiceText(json.RawMessage(key))
			if err != nil {
				return err
			}
			label = templ.Raw(templ.EscapeString(text))
		}
		return renderChoice(ctx, w, value, props.presentation(), props.Title, props.Required, event, label)
	})
}

// Normalize only for identity and native input text. Model and event values
// retain the original typed representation, including mixed-value envelopes.
func choiceKey(raw json.RawMessage) (string, error) {
	if len(raw) > 0 && raw[0] == '{' {
		var v value.Value
		if err := json.Unmarshal(raw, &v); err != nil {
			return "", err
		}
		if v.Kind() != "string" && v.Kind() != "boolean" && v.Kind() != "number" {
			return "", fmt.Errorf("checkbox: Group expects string, boolean or number")
		}
		var err error
		raw, err = v.JSON()
		if err != nil {
			return "", err
		}
		var native any
		if err = json.Unmarshal(raw, &native); err != nil {
			return "", err
		}
		if n, ok := native.(float64); ok && math.Abs(n) > 9007199254740991 {
			return "", fmt.Errorf("checkbox: Group expects a finite safe number")
		}
		raw, err = json.Marshal(native)
		if err != nil {
			return "", err
		}
	}
	return canonicalChoice(raw), nil
}
func canonicalChoice(raw json.RawMessage) string {
	if string(raw) == "-0" {
		return "0"
	}
	return string(raw)
}
func choiceText(raw json.RawMessage) (string, error) {
	if len(raw) > 0 && raw[0] == '"' {
		var text string
		err := json.Unmarshal(raw, &text)
		return text, err
	}
	return canonicalChoice(raw), nil
}
func renderChoice(ctx context.Context, w io.Writer, value json.RawMessage, p Props, title string, required bool, onChange *protocol.Binding, label templ.Component) error {
	if err := p.resolveID(); err != nil {
		return err
	}
	id, disabled, attrs := p.ID, p.Disabled, p.Attrs
	group, _ := ctx.Value(groupKey{}).(*renderGroup)
	if group == nil {
		return fmt.Errorf("checkbox: Choice requires Group context")
	}
	if disabled.IsNull() {
		return fmt.Errorf("checkbox: option disabled cannot be null")
	}
	if err := codec.Validate(group.item, value); err != nil {
		return err
	}
	canonical, err := choiceKey(value)
	if err != nil {
		return err
	}
	if group.seen[canonical] {
		return fmt.Errorf("checkbox: duplicate Group value")
	}
	group.seen[canonical] = true
	if err := render.Attributes(attrs, "id", "type", "checked", "disabled", "name", "value", "required"); err != nil {
		return err
	}
	if id == "" {
		sum := sha256.Sum256([]byte(canonical))
		id = group.id + "-option-" + hex.EncodeToString(sum[:8])
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	if err = scope.ClaimID(id); err != nil {
		return err
	}
	checked := group.selected[canonical]
	nativeValue, err := choiceText(json.RawMessage(canonical))
	if err != nil {
		return err
	}
	p.ID = id
	p.Name = group.name
	p.Value = option.Some(nativeValue)
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return err
	}
	listeners, err := p.listeners(ctx)
	if err != nil {
		return err
	}
	look, states, err := prepareAppearance(ctx, scope, settings.Checkbox, p, "", group.prefix, checked, disabled.Or(group.disabled))
	if err != nil {
		return err
	}
	wire := protocol.CheckboxGroupOption{Value: value, Disabled: disabled.Or(group.disabled), Indeterminate: p.Indeterminate, OnChange: onChange, Events: listeners, Semantics: states}
	raw, err := protocol.Marshal("CheckboxGroupOption", wire)
	if err != nil {
		return err
	}
	ctx = context.WithValue(ctx, groupKey{}, (*renderGroup)(nil))
	return choiceTemplate(choiceView{appearance: look, group: group, ID: id, Title: title, Config: string(raw), Value: nativeValue, Checked: checked, Disabled: wire.Disabled, Required: required, Indeterminate: p.Indeterminate, AutoFocus: p.AutoFocus, Attrs: attrs, Label: label}).Render(ctx, w)
}

func (v groupView) rootClasses() string {
	return templ.Classes(v.Prefix+"-group", v.Class, templ.KV(v.Prefix+"-group-rtl", v.Direction == "rtl")).String()
}
