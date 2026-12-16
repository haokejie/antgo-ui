package tag

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tagstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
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

type GroupOption[T any] struct {
	Value T
	Label templ.Component
	Class string
	Style semantic.Style
}
type GroupProps[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Options                         []GroupOption[T]
	Value, DefaultValue             option.Value[*T]
	Bind                            state.Binding[*T]
	Disabled                        option.Value[bool]
	OnChange                        event.Binding[*T]
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}
type MultipleGroupProps[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Options                         []GroupOption[T]
	Value, DefaultValue             option.Value[[]T]
	Bind                            state.Binding[[]T]
	Disabled                        option.Value[bool]
	OnChange                        event.Binding[[]T]
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}

// Group is a single selection; nil and option.Null preserve the native null value.
// T is a string/number type, or value.Value for heterogeneous string/number items.
func Group[T any](props GroupProps[T]) templ.Component {
	props.Options = cloneOptions(props.Options)
	props.Value = cloneNullable(props.Value)
	props.DefaultValue = cloneNullable(props.DefaultValue)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := props
		initialID := p.ID
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("tag: ID and Ref disagree")
			}
			initialID = p.Ref.id
		}
		var err error
		p.ID, err = control.FieldID(ctx, initialID)
		if err != nil {
			return err
		}
		v, d := p.Value, p.DefaultValue
		if v.IsNull() {
			v = option.Some((*T)(nil))
		}
		if d.IsNull() {
			d = option.Some((*T)(nil))
		}
		if v.IsSet() && !p.Bind.IsSet() {
			d = option.Value[*T]{}
		}
		selected, controlled, binding, err := control.Resolve(ctx, v, d, p.Bind, (*T)(nil))
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		raw, err := json.Marshal(selected)
		if err != nil {
			return err
		}
		return renderGroup(ctx, w, groupProps{ID: p.ID, Class: p.Class, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Ref: p.Ref, Key: p.Key, Attrs: p.Attrs, Disabled: p.Disabled, ClassNames: p.ClassNames, Styles: p.Styles, Style: p.Style, Resolver: p.ResolveSemantic, SemanticProps: func() any {
			q := p
			q.Value = cloneNullable(q.Value)
			q.DefaultValue = cloneNullable(q.DefaultValue)
			q.Options = cloneOptions(p.Options)
			q.Attrs = maps.Clone(p.Attrs)
			q.ClassNames = semanticstyles.MergeClasses(p.ClassNames)
			q.Style = semanticstyles.MergeStyle(p.Style)
			q.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
			return q
		}}, p.Options, raw, false, controlled, binding, onChange)
	})
}
func MultipleGroup[T any](props MultipleGroupProps[T]) templ.Component {
	props.Options = cloneOptions(props.Options)
	if v, ok := props.Value.Get(); ok {
		props.Value = option.Some(slices.Clone(v))
	}
	if v, ok := props.DefaultValue.Get(); ok {
		props.DefaultValue = option.Some(slices.Clone(v))
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := props
		initialID := p.ID
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("tag: ID and Ref disagree")
			}
			initialID = p.Ref.id
		}
		var err error
		p.ID, err = control.FieldID(ctx, initialID)
		if err != nil {
			return err
		}
		v, d := p.Value, p.DefaultValue
		if v.IsNull() {
			v = option.Some([]T(nil))
		}
		if d.IsNull() {
			d = option.Some([]T(nil))
		}
		if v.IsSet() && !p.Bind.IsSet() {
			d = option.Value[[]T]{}
		}
		selected, controlled, binding, err := control.Resolve(ctx, v, d, p.Bind, []T{})
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		raw, err := json.Marshal(selected)
		if err != nil {
			return err
		}
		return renderGroup(ctx, w, groupProps{ID: p.ID, Class: p.Class, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Ref: p.Ref, Key: p.Key, Attrs: p.Attrs, Disabled: p.Disabled, ClassNames: p.ClassNames, Styles: p.Styles, Style: p.Style, Resolver: p.ResolveSemantic, SemanticProps: func() any {
			q := p
			if v, ok := q.Value.Get(); ok {
				q.Value = option.Some(slices.Clone(v))
			}
			if v, ok := q.DefaultValue.Get(); ok {
				q.DefaultValue = option.Some(slices.Clone(v))
			}
			q.Options = cloneOptions(p.Options)
			q.Attrs = maps.Clone(p.Attrs)
			q.ClassNames = semanticstyles.MergeClasses(p.ClassNames)
			q.Style = semanticstyles.MergeStyle(p.Style)
			q.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
			return q
		}}, p.Options, raw, true, controlled, binding, onChange)
	})
}
func cloneOptions[T any](options []GroupOption[T]) []GroupOption[T] {
	result := slices.Clone(options)
	for i := range result {
		result[i].Style = semanticstyles.MergeStyle(result[i].Style)
	}
	return result
}

type groupProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Disabled                        option.Value[bool]
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	Resolver                        semantic.Resolver
	SemanticProps                   func() any
}

func scalar(item protocol.Codec, raw json.RawMessage) (any, error) {
	if err := codec.Validate(item, raw); err != nil {
		return nil, err
	}
	if item.Kind == "value" {
		var v value.Value
		if err := json.Unmarshal(raw, &v); err != nil {
			return nil, err
		}
		if v.Kind() != "string" && v.Kind() != "number" {
			return nil, fmt.Errorf("tag: values must be strings or numbers")
		}
		var err error
		raw, err = v.JSON()
		if err != nil {
			return nil, err
		}
	}
	var native any
	if err := json.Unmarshal(raw, &native); err != nil {
		return nil, err
	}
	switch native.(type) {
	case string:
		return native, nil
	case float64:
		if math.IsNaN(native.(float64)) || math.IsInf(native.(float64), 0) || math.Abs(native.(float64)) > 9007199254740991 {
			return nil, fmt.Errorf("tag: number must be finite and safe")
		}
		return native, nil
	}
	return nil, fmt.Errorf("tag: values must be strings or numbers")
}
func renderGroup[T any](ctx context.Context, w io.Writer, p groupProps, options []GroupOption[T], selected json.RawMessage, multiple, controlled bool, binding *protocol.ValueBinding, onChange *protocol.Binding) error {
	ctx = templ.ClearChildren(ctx)
	if p.Disabled.IsNull() {
		return fmt.Errorf("tag: disabled cannot be null")
	}
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	for name := range p.Attrs {
		if name != "role" && !strings.HasPrefix(name, "data-") && !strings.HasPrefix(name, "aria-") {
			return fmt.Errorf("tag: Group Attrs accepts data/aria attributes")
		}
	}
	item, err := codec.For[T]()
	if err != nil {
		return err
	}
	if item.Kind != "string" && item.Kind != "number" && item.Kind != "value" || item.Nullable != nil && *item.Nullable {
		return fmt.Errorf("tag: Group requires nonnullable string/number item types")
	}
	selectionCodec := item
	yes := true
	if multiple {
		selectionCodec = protocol.Codec{Kind: "array", Items: &item, Nullable: &yes}
	} else {
		selectionCodec.Nullable = &yes
	}
	if err = codec.Validate(selectionCodec, selected); err != nil {
		return err
	}
	if binding != nil {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		for _, model := range scope.Models() {
			if model.Name != binding.Model {
				continue
			}
			raw, _ := json.Marshal(binding.Path)
			var parts []any
			if err = json.Unmarshal(raw, &parts); err != nil {
				return err
			}
			actual, _, _, err := codec.At(model.Codec, nil, parts)
			if err != nil {
				return err
			}
			want, _ := protocol.Marshal("Codec", selectionCodec)
			got, _ := protocol.Marshal("Codec", actual)
			if !bytes.Equal(want, got) {
				return fmt.Errorf("tag: Group selection codec mismatch")
			}
		}
	}
	var selectedRaw []json.RawMessage
	if multiple {
		if err = json.Unmarshal(selected, &selectedRaw); err != nil {
			return err
		}
	} else if string(selected) != "null" {
		selectedRaw = []json.RawMessage{selected}
	}
	selectedValues := []any{}
	for _, raw := range selectedRaw {
		v, err := scalar(item, raw)
		if err != nil {
			return err
		}
		selectedValues = append(selectedValues, v)
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return err
	}
	defaults := settings.Tag
	if defaults == nil {
		defaults = &config.TagConfig{}
	}
	originalID := p.ID
	if p.Ref.id != "" {
		if p.ID != "" && p.ID != p.Ref.id {
			return fmt.Errorf("tag: ID and Ref disagree")
		}
		originalID = p.Ref.id
	}
	p.ID = originalID
	id, err := resolveID(ctx, p.ID, Ref{}, p.Key, "tag-group")
	if err != nil {
		return err
	}
	prefix, err := config.Prefix(ctx, "tag", p.PrefixCls)
	if err != nil {
		return err
	}
	themeID, err := render.ThemeID(ctx)
	if err != nil {
		return err
	}
	state, err := resolveSemantic(ctx, id, defaults.Config, p.SemanticProps, p.ClassNames, p.Styles, p.Style, p.Resolver, nil, "root", "item")
	if err != nil {
		return err
	}
	hash, err := tagstyles.Sheet.Prepare(ctx, prefix)
	if err != nil {
		return err
	}
	if err = registerSemantic(ctx, id, state, "root"); err != nil {
		return err
	}
	itemStyle := semantic.Style{}
	for _, style := range state.Styles {
		if style.Part == "item" {
			itemStyle = semanticstyles.MergeStyle(style.Properties)
		}
	}
	rawOptions := make([]json.RawMessage, len(options))
	items := make([]templ.Component, len(options))
	disabled := p.Disabled.Or(settings.ComponentDisabled)
	for index, option := range options {
		rawOptions[index], err = json.Marshal(option.Value)
		if err != nil {
			return err
		}
		native, err := scalar(item, rawOptions[index])
		if err != nil {
			return err
		}
		checked := slices.Contains(selectedValues, native)
		memberID := fmt.Sprintf("%s-item-%d", id, index)
		memberScope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		memberID, err = memberScope.InstanceID(ctx, memberID, "tag-group-item", key.Value{})
		if err != nil {
			return err
		}
		rootStyle := semanticstyles.MergeStyle(defaults.Style, itemStyle, option.Style)
		memberState := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": rootStyle})}
		if err = registerSemantic(ctx, memberID, memberState, "root"); err != nil {
			return err
		}
		encoded, err := protocol.Marshal("TagConfig", protocol.TagConfig{Kind: "group-item", IconPrefix: settings.IconPrefixCls, Disabled: disabled, Checked: checked, Controlled: true, Group: &id, Events: []protocol.DOMListener{}, CloseEvents: []protocol.DOMListener{}, Semantics: []protocol.SemanticState{memberState}})
		if err != nil {
			return err
		}
		attrs := templ.Attributes{"role": "checkbox", "aria-checked": fmt.Sprint(checked), "tabindex": 0, "data-antgo-tag-item-owner": id, "data-antgo-tag-item-index": fmt.Sprint(index)}
		if disabled {
			attrs["aria-disabled"] = "true"
			attrs["tabindex"] = -1
		}
		classes := strings.TrimSpace(prefix + " " + prefix + "-checkable " + prefix + "-checkable-group-item " + defaults.Class + " " + state.ClassNames["item"] + " " + option.Class)
		if checked {
			classes += " " + prefix + "-checkable-checked"
		}
		if disabled {
			classes += " " + prefix + "-checkable-disabled"
		}
		label := option.Label
		if label == nil {
			label = templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				text := fmt.Sprint(native)
				if n, ok := native.(float64); ok {
					text = themeengine.NumberString(n)
				}
				_, err := io.WriteString(w, templ.EscapeString(text))
				return err
			})
		}
		items[index] = template(view{Hash: hash, ID: memberID, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Classes: classes, Config: string(encoded), Kind: "group-item", Attrs: attrs, Content: label, Icon: templ.NopComponent, Close: templ.NopComponent, Disabled: disabled, Checked: checked})
	}
	raw, err := protocol.Marshal("TagGroupConfig", protocol.TagGroupConfig{Multiple: multiple, Value: selected, Controlled: controlled, Disabled: disabled, Item: item, Options: rawOptions, Binding: binding, OnChange: onChange, Semantics: []protocol.SemanticState{state}})
	if err != nil {
		return err
	}
	attrs := maps.Clone(p.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	classes := strings.TrimSpace(prefix + "-checkable-group " + defaults.Class + " " + p.Class + " " + p.RootClass + " " + state.ClassNames["root"])
	if p.Disabled.Or(false) {
		classes += " " + prefix + "-checkable-group-disabled"
	}
	if settings.Direction == config.RTL {
		classes += " " + prefix + "-checkable-group-rtl"
	}
	classes = templ.Classes(classes, hash).String()
	for key, value := range mergeAttrs(control.FieldRoot(ctx), control.FieldAttrs(ctx, p.Attrs), templ.Attributes{"id": id, "class": strings.TrimSpace(settings.CSSVar.Key + " " + classes), "data-antgo-component": "tag", "data-antgo-tag-kind": "group", "data-antgo-tag-icon-prefix": settings.IconPrefixCls, "data-antgo-structural-hash": hash, "data-antgo-prefix": prefix, "data-antgo-theme": themeID, "data-antgo-css-var": settings.CSSVar.Key, "data-antgo-css-var-user": classes, "data-antgo-props": string(raw), "data-antgo-semantic-owner": id, "data-antgo-semantic-state": "static", "data-antgo-state-key": render.StateKey(p.ID, p.Key), "data-antgo-reset": "false"}) {
		attrs[key] = value
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	scope.Require("tag")
	return elementRoot(attrs, render.Group(items...)).Render(control.WithoutField(ctx), w)
}

func elementRoot(attrs templ.Attributes, body templ.Component) templ.Component {
	return element.HTML("div")(attrs, body)
}

func cloneNullable[T any](value option.Value[*T]) option.Value[*T] {
	if p, ok := value.Get(); ok && p != nil {
		copied := *p
		return option.Some(&copied)
	}
	return value
}
