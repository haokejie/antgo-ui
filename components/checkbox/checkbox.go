// Package checkbox provides controlled, model-bound and uncontrolled checkboxes.
package checkbox

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/schema/checkboxstyles"
	"io"
	"reflect"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Change struct {
	Checked bool   `json:"checked"`
	Value   string `json:"value"`
}
type Props struct {
	Ref                        Ref
	RootClass                  string
	OnFocus, OnBlur, OnKeyDown event.Binding[event.DOMEvent]
	Events                     event.DOMEvents
	ClassNames                 semantic.ClassNames
	Style                      semantic.Style
	Styles                     semantic.Styles
	ResolveSemantic            semantic.Resolver
	Key                        key.Value
	ID, Class, Name, PrefixCls string
	Value                      option.Value[string]
	Attrs                      templ.Attributes
	Checked                    option.Value[bool]
	DefaultChecked             option.Value[bool]
	Bind                       state.Binding[bool]
	Disabled                   option.Value[bool]
	DisabledWhen               state.Condition
	Indeterminate              bool
	IndeterminateWhen          state.Condition
	SkipGroup                  bool
	AutoFocus                  bool
	OnChange                   event.Binding[Change]
}
type view struct {
	Hash string
	appearance
	CSSVar            string
	FieldRoot         templ.Attributes
	Prefix, Direction string
	Theme             string
	StateKey          string
	Props             Props
	Attrs             templ.Attributes
	Config            string
	Value             string
	Checked, Disabled bool
	Content           templ.Component
	HasLabel          bool
}

func New(p Props, children ...templ.Component) templ.Component {
	p = cloneProps(p)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		props := p
		if err := props.resolveID(); err != nil {
			return err
		}
		if group, _ := ctx.Value(groupKey{}).(*renderGroup); group != nil && !props.SkipGroup {
			if props.Checked.IsSet() || props.DefaultChecked.IsSet() || props.Bind.IsSet() || props.DisabledWhen.IsSet() || props.IndeterminateWhen.IsSet() || props.Key.IsSet() || props.PrefixCls != "" || props.Name != "" {
				return fmt.Errorf("checkbox: Group owns member value, configuration and checked state; use GroupOption for typed choices")
			}
			value, ok := props.Value.Get()
			if !ok {
				return fmt.Errorf("checkbox: Group member requires a value")
			}
			raw, err := json.Marshal(value)
			if err != nil {
				return err
			}
			change, err := control.Event(ctx, props.OnChange)
			if err != nil {
				return err
			}
			ctx, merged := render.Children(ctx, children)
			return renderChoice(ctx, w, raw, props, "", false, change, render.Group(merged...))
		}
		if props.Value.IsNull() {
			return fmt.Errorf("checkbox: value cannot be null")
		}
		if err := render.Attributes(props.Attrs, "id", "class", "type", "checked", "disabled", "name", "value", "autofocus", "aria-checked"); err != nil {
			return err
		}
		if props.Disabled.IsNull() {
			return fmt.Errorf("checkbox: disabled cannot be null")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "checkbox", props.PrefixCls)
		if err != nil {
			return err
		}
		baseDisabled := props.Disabled.Or(settings.ComponentDisabled)
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		props.ID, err = control.FieldID(ctx, props.ID)
		if err != nil {
			return err
		}
		stateKey := render.StateKey(props.ID, props.Key)
		rootID := ""
		if props.ID != "" {
			rootID = props.ID + "-root"
		}
		rootID, err = scope.InstanceID(ctx, rootID, "checkbox", props.Key)
		if err != nil {
			return err
		}
		if props.ID == "" {
			props.ID = rootID + "-input"
		}
		if err = scope.ClaimID(props.ID); err != nil {
			return err
		}
		checked, controlled, model, err := control.Resolve(ctx, props.Checked, props.DefaultChecked, props.Bind, false)
		if err != nil {
			return err
		}
		condition, conditionValue, err := control.Condition(ctx, props.DisabledWhen)
		if err != nil {
			return err
		}
		if props.Indeterminate && props.IndeterminateWhen.IsSet() {
			return fmt.Errorf("checkbox: Indeterminate and IndeterminateWhen are mutually exclusive")
		}
		indeterminate, initial, err := control.Condition(ctx, props.IndeterminateWhen)
		if err != nil {
			return err
		}
		if indeterminate != nil {
			props.Indeterminate = initial
		}
		binding, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		config := protocol.CheckboxConfig{Checked: checked, Controlled: controlled, Binding: model, Disabled: baseDisabled, DisabledWhen: condition, Indeterminate: props.Indeterminate, IndeterminateWhen: indeterminate, OnChange: binding}
		config.Events, err = props.listeners(ctx)
		if err != nil {
			return err
		}
		look, states, err := prepareAppearance(ctx, scope, settings.Checkbox, props, rootID, prefix, checked, baseDisabled || conditionValue)
		if err != nil {
			return err
		}
		config.Semantics = states
		encoded, err := protocol.Marshal("CheckboxConfig", config)
		if err != nil {
			return err
		}
		scope.Require("checkbox")
		attrs := templ.Attributes{}
		for key, value := range props.Attrs {
			attrs[key] = value
		}
		for key, value := range control.FieldAttrs(ctx, attrs) {
			attrs[key] = value
		}
		fieldRoot := control.FieldRoot(ctx)
		ctx = control.WithoutField(ctx)
		ctx = context.WithValue(ctx, groupKey{}, (*renderGroup)(nil))
		ctx, merged := render.Children(ctx, children)
		hasLabel := false
		for _, child := range merged {
			if child == nil {
				continue
			}
			value := reflect.ValueOf(child)
			if value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer() {
				continue
			}
			hasLabel = true
		}
		hash, err := checkboxstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return template(view{Hash: hash, appearance: look, CSSVar: settings.CSSVar.Key, FieldRoot: fieldRoot, Prefix: prefix, Direction: string(settings.Direction), Props: props, StateKey: stateKey, Attrs: attrs, Config: string(encoded), Value: props.Value.Or("on"), Checked: checked, Disabled: baseDisabled || conditionValue, Content: render.Group(merged...), HasLabel: hasLabel, Theme: themeID}).Render(ctx, w)
	})
}

func (v view) rootClasses() string {
	return templ.Classes(v.Prefix+"-wrapper", templ.KV(v.Prefix+"-rtl", v.Direction == "rtl"), templ.KV(v.Prefix+"-wrapper-checked", v.Checked), templ.KV(v.Prefix+"-wrapper-disabled", v.Disabled), v.caller()).String()
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return checkboxstyles.Sheet.Styles(prefixes...)
}
