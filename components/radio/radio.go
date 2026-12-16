// Package radio provides native radio choices, button choices and typed groups.
package radio

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/radiostyles"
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
	"reflect"
	"slices"
	"strconv"
)

type Ref struct{ id string }

func NewRef(inputID string) Ref { return Ref{inputID} }
func (r Ref) ID() string        { return r.id }
func (r Ref) InputID() string   { return r.id }
func (r Ref) NativeElementID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-holder"
}
func (r Ref) WrapperID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("radio: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

type Change struct {
	Checked bool        `json:"checked"`
	Value   value.Value `json:"value"`
}
type Props struct {
	ID, Class, RootClass, PrefixCls   string
	Ref                               Ref
	Key                               key.Value
	Attrs                             templ.Attributes
	Name, Title                       option.Value[string]
	Value                             option.Value[any]
	Checked, DefaultChecked, Disabled option.Value[bool]
	Bind                              state.Binding[bool]
	DisabledWhen                      state.Condition
	Required, AutoFocus               bool
	Label                             content.Node
	OptionType                        option.Value[OptionType]
	HasLabel                          option.Value[bool]
	OnChange                          event.Binding[Change]
	OnClick                           event.Binding[event.DOMEvent]
	Events                            event.DOMEvents
	ClassNames                        semantic.ClassNames
	Styles                            semantic.Styles
	Style                             semantic.Style
	ResolveSemantic                   semantic.Resolver
}
type view struct {
	Hash                                                                               string
	BaseClasses                                                                        string
	ID, RootID, HolderID, Prefix, BasePrefix, Theme, CSSVar, StateKey, Config, Classes string
	Props                                                                              Props
	Checked, WrapperChecked, Disabled, HasValue, HasName, HasTitle                     bool
	NativeValue, Name, Title                                                           string
	Semantics                                                                          protocol.SemanticState
	Label                                                                              templ.Component
	FieldRoot                                                                          templ.Attributes
}
type member struct {
	owner       *protocol.RadioContext
	value       protocol.ComputedValue
	stored      json.RawMessage
	change      *protocol.Binding
	fromOptions bool
	button      bool
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.Events = slices.Clone(p.Events)
	p.Styles = maps.Clone(p.Styles)
	for part, style := range p.Styles {
		p.Styles[part] = maps.Clone(style)
	}
	return p
}
func New(p Props, children ...templ.Component) templ.Component {
	return newRadio(p, false, nil, children)
}
func Button(p Props, children ...templ.Component) templ.Component {
	return newRadio(p, true, nil, children)
}
func newRadio(props Props, button bool, choice *member, children []templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		buttonSource := button
		actualButton := button
		if p.Disabled.IsNull() || p.DefaultChecked.IsNull() || p.HasLabel.IsNull() {
			return fmt.Errorf("radio: invalid null option")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "type", "checked", "disabled", "name", "value", "autofocus", "required", "style"); err != nil {
			return err
		}
		if err := p.Label.Validate(); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		group := radiocontext.Current(ctx)
		if choice != nil {
			group = choice.owner
		}
		val, err := encodeValue(p.Value)
		if err != nil {
			return err
		}
		if choice != nil {
			val = choice.value
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		if group != nil {
			if p.Bind.IsSet() || p.DisabledWhen.IsSet() {
				return fmt.Errorf("radio: Group owns its member binding")
			}
			if choice != nil && choice.fromOptions {
				disabled = p.Disabled.Or(false) || group.Disabled
			} else {
				disabled = p.Disabled.Or(group.Disabled)
			}
			p.Name = groupName(group)
			if group.OptionType != "" {
				actualButton = group.OptionType == string(ButtonOption)
			}
		}
		base, err := config.Prefix(ctx, "radio", p.PrefixCls)
		if err != nil {
			return err
		}
		prefix := base
		if actualButton {
			prefix += "-button"
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		inputID := p.ID
		if p.Ref.id != "" {
			if inputID != "" && inputID != p.Ref.id {
				return fmt.Errorf("radio: ID and Ref disagree")
			}
			inputID = p.Ref.id
		}
		if group == nil {
			inputID, err = control.FieldID(ctx, inputID)
			if err != nil {
				return err
			}
		}
		rootID := ""
		if inputID != "" {
			rootID = inputID + "-root"
		}
		rootID, err = scope.InstanceID(ctx, rootID, "radio", p.Key)
		if err != nil {
			return err
		}
		if inputID == "" {
			inputID = rootID + "-input"
		}
		holderID := inputID + "-holder"
		if err = scope.ClaimID(inputID); err != nil {
			return err
		}
		if err = scope.ClaimID(holderID); err != nil {
			return err
		}
		checked, controlled := false, false
		var binding *protocol.ValueBinding
		var condition *protocol.Condition
		conditional := false
		if group != nil {
			checked, err = equalValue(val, group.Value)
			if err != nil {
				return err
			}
			controlled = true
		} else {
			v, d := p.Checked, p.DefaultChecked
			if v.IsNull() {
				v = option.Some(false)
			}
			if v.IsSet() && !p.Bind.IsSet() {
				d = option.Value[bool]{}
			}
			checked, controlled, binding, err = control.Resolve(ctx, v, d, p.Bind, false)
			if err != nil {
				return err
			}
			condition, conditional, err = control.Condition(ctx, p.DisabledWhen)
			if err != nil {
				return err
			}
		}
		wrapperChecked := checked
		if group == nil && !controlled {
			wrapperChecked = p.Checked.Or(false)
		}
		defaults := settings.Radio
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		states := []protocol.SemanticState{}
		type pair struct{ provider, local semantic.Slots }
		cache := map[string]pair{}
		for _, c := range []bool{false, true} {
			for _, d := range []bool{false, true} {
				raw := cloneProps(props)
				if group != nil {
					raw.Name = groupName(group)
					raw.Checked = option.Some(c)
				} else if binding != nil {
					raw.Checked = option.Some(c)
				}
				raw.Disabled = option.Some(disabled || condition != nil && d)

				if buttonSource {
					raw.PrefixCls = base
				}
				cacheKey := fmt.Sprintf("%t-%t-%t", raw.Checked.IsSet(), raw.Checked.Or(false), raw.Disabled.Or(false))
				resolved, ok := cache[cacheKey]
				if !ok {
					provider, local := semantic.Slots{}, semantic.Slots{}
					if defaults.Resolve.IsSet() {
						provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(raw)})
						if err != nil {
							return err
						}
					}
					if p.ResolveSemantic != nil {
						local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(raw)}))
					}
					resolved = pair{provider, local}
					cache[cacheKey] = resolved
				}
				provider, local := resolved.provider, resolved.local
				for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
					if err = semanticstyles.ValidateSlots(s, "root", "icon", "label"); err != nil {
						return err
					}
				}
				styles := semantic.Styles{}
				for _, part := range []string{"root", "icon", "label"} {
					styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
				}
				styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
				states = append(states, protocol.SemanticState{Key: semanticKey(c, d), ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)})
			}
		}
		if err = semanticstyles.Validate(states, "root", "icon", "label"); err != nil {
			return err
		}
		css, err := radiostyles.SemanticCSS(rootID, states)
		if err != nil {
			return err
		}
		hash, err := radiostyles.Sheet.Prepare(ctx, base)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(rootID), rootID, css); err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		eventValue, err := json.Marshal(val)
		if err != nil {
			return err
		}
		stored := json.RawMessage(nil)
		if group != nil {
			stored, err = radiocontext.Store(group.Item, val)
			if err != nil {
				return err
			}
			if choice != nil {
				stored = choice.stored
				if choice.change != nil {
					change = choice.change
					eventValue = stored
				}
			}
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		wire := protocol.RadioConfig{Checked: checked, Controlled: controlled, WrapperChecked: wrapperChecked, Disabled: disabled, DisabledWhen: condition, Binding: binding, Value: val, OnChange: change, Click: click, Semantics: states, Events: events, Button: actualButton, AntPrefix: settings.PrefixCls, EventValue: eventValue, Stored: stored}
		if group != nil {
			wire.Group = group
		}
		if p.OptionType.IsSet() {
			wire.Warnings = devwarning.Add(ctx, "Radio", "usage", "`optionType` is only support in Radio.Group.", settings.Warning == nil || settings.Warning.Strict.Or(true))
		}
		encoded, err := protocol.Marshal("RadioConfig", wire)
		if err != nil {
			return err
		}
		actualDisabled := disabled || conditional
		selected := states[0]
		for _, s := range states {
			if s.Key == semanticKey(checked, actualDisabled) {
				selected = s
			}
		}
		staticClasses := templ.Classes(prefix+"-wrapper", p.Class, defaults.Class, p.RootClass, templ.KV(prefix+"-wrapper-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-wrapper-block", group != nil && group.Block), templ.KV(prefix+"-wrapper-in-form-item", control.FieldRoot(ctx) != nil || group != nil && group.InForm)).String()
		classes := templ.Classes(prefix+"-wrapper", p.Class, defaults.Class, p.RootClass, templ.KV(prefix+"-wrapper-checked", wrapperChecked), templ.KV(prefix+"-wrapper-disabled", actualDisabled), templ.KV(prefix+"-wrapper-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-wrapper-block", group != nil && group.Block), templ.KV(prefix+"-wrapper-in-form-item", control.FieldRoot(ctx) != nil || group != nil && group.InForm), selected.ClassNames["root"]).String()
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		fieldRoot := templ.Attributes(nil)
		if group == nil {
			fieldRoot = control.FieldRoot(ctx)
			for k, v := range control.FieldAttrs(ctx, attrs) {
				attrs[k] = v
			}
		}
		p.Attrs = attrs
		ctx = control.WithoutField(ctx)

		ctx, nodes := render.Children(ctx, children)
		v := view{Hash: hash, ID: inputID, RootID: rootID, HolderID: holderID, Prefix: prefix, BasePrefix: base, Theme: themeID, CSSVar: settings.CSSVar.Key, StateKey: itemStateKey(inputID, p.Key), Config: string(encoded), Classes: classes, BaseClasses: staticClasses, Props: p, Checked: checked, WrapperChecked: wrapperChecked, Disabled: actualDisabled, Semantics: selected, FieldRoot: fieldRoot}
		v.Name, v.HasName = p.Name.Get()
		v.Title, v.HasTitle = p.Title.Get()
		v.HasValue = val.Kind != "undefined" && val.Kind != "null"
		if v.HasValue {
			v.NativeValue, err = nativeText(val)
			if err != nil {
				return err
			}
		}
		v.Label = labelContent(p, rootID, prefix, selected, children != nil, nodes)
		scope.Require("radio")
		return template(v).Render(ctx, w)
	})
}
func semanticKey(c, d bool) string { return fmt.Sprintf("%t-%t", c, d) }
func labelContent(p Props, id, prefix string, s protocol.SemanticState, explicitChildren bool, nodes []templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		has, set := p.HasLabel.Get()
		if set && !has {
			return nil
		}
		var b bytes.Buffer
		if err := render.Group(append([]templ.Component{contents.Render(p.Label, nil)}, nodes...)...).Render(ctx, &b); err != nil {
			return err
		}
		if !set {
			has = p.Label.Renderable() || explicitChildren || b.Len() > 0
		}
		if !has {
			return nil
		}
		return labelTemplate(id, prefix, s, templ.Raw(b.String())).Render(ctx, w)
	})
}
func encodeValue(v option.Value[any]) (protocol.ComputedValue, error) {
	if !v.IsSet() {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	if v.IsNull() {
		return protocol.ComputedValue{Kind: "null"}, nil
	}
	raw, _ := v.Get()
	if n, ok := raw.(value.Value); ok {
		b, err := n.MarshalJSON()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		var wire protocol.ComputedValue
		if err = json.Unmarshal(b, &wire); err != nil {
			return wire, err
		}
		return wire, radiocontext.ValidateScalar(wire)
	}
	if raw == nil {
		return protocol.ComputedValue{Kind: "null"}, nil
	}
	rv := reflect.ValueOf(raw)
	b, err := json.Marshal(raw)
	if err != nil {
		return protocol.ComputedValue{}, err
	}
	wire := protocol.ComputedValue{}
	switch rv.Kind() {
	case reflect.String:
		wire.Kind = "string"
		wire.Scalar = b
	case reflect.Bool:
		wire.Kind = "boolean"
		wire.Scalar = b
	case reflect.Float32, reflect.Float64, reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		var n float64
		if err = json.Unmarshal(b, &n); err != nil {
			return wire, err
		}
		wire.Kind = "number"
		text := themeengine.NumberString(n)
		if n == 0 && math.Signbit(n) {
			text = "-0"
		}
		wire.Number = &text
	default:
		return wire, fmt.Errorf("radio: value requires a scalar; object reference identity is not a JSON value")
	}
	return wire, radiocontext.ValidateScalar(wire)
}
func nativeText(v protocol.ComputedValue) (string, error) {
	if v.Kind == "null" {
		return "", nil
	}
	if v.Kind == "number" {
		n, err := strconv.ParseFloat(*v.Number, 64)
		if err != nil {
			return "", err
		}
		return themeengine.NumberString(n), nil
	}
	if v.Kind == "boolean" {
		return string(v.Scalar), nil
	}
	var s string
	err := json.Unmarshal(v.Scalar, &s)
	return s, err
}
func equalValue(a, b protocol.ComputedValue) (bool, error) {
	if a.Kind != b.Kind {
		return false, nil
	}
	if a.Kind == "undefined" || a.Kind == "null" {
		return true, nil
	}
	if a.Kind == "number" {
		x, err := strconv.ParseFloat(*a.Number, 64)
		if err != nil {
			return false, err
		}
		y, err := strconv.ParseFloat(*b.Number, 64)
		return x == y, err
	}
	var x, y any
	if err := json.Unmarshal(a.Scalar, &x); err != nil {
		return false, err
	}
	if err := json.Unmarshal(b.Scalar, &y); err != nil {
		return false, err
	}
	return x == y, nil
}

func (v view) ConfigButton() bool { return v.Prefix != v.BasePrefix }

func itemStateKey(id string, k key.Value) string {
	v := render.StateKey(id, k)
	if v == "" {
		return v
	}
	return "radio-item-" + v
}

func groupName(group *protocol.RadioContext) option.Value[string] {
	if group.Name == nil {
		return option.Null[string]()
	}
	return option.Some(*group.Name)
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return radiostyles.Sheet.Styles(prefixes...)
}
