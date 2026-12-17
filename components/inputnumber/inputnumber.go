package inputnumber

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/exact"
	"github.com/haokejie/antgo-ui/internal/schema/inputnumberstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

var parts = []string{"root", "prefix", "suffix", "input", "actions", "clear"}

type view struct {
	ID, RootID, Prefix, Theme, Hash, CSSVar, Base, Class, Config, StateKey string
	Mode                                                                   Mode
	RootAttrs, Attrs, FieldRoot                                            templ.Attributes
	Semantics                                                              protocol.SemanticState
	AriaNowOverride                                                        bool
	Body, Inactive                                                         templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("inputnumber-static")
		return nil
	})
}
func clone[T any](p Props[T]) Props[T] {
	p.Attrs = maps.Clone(p.Attrs)
	p.RootAttrs = maps.Clone(p.RootAttrs)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Events = slices.Clone(p.Events)
	p.RootEvents = slices.Clone(p.RootEvents)
	if v, ok := p.AllowClear.(*ClearOptions); ok && v != nil {
		p.AllowClear = *v
	}
	if v, ok := p.Controls.(*ControlsConfig); ok && v != nil {
		q := *v
		p.Controls = &q
	}
	return p
}
func scalar(raw any) (protocol.ComputedValue, error) {
	if raw == nil {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	if v, ok := raw.(value.Value); ok {
		b, err := v.MarshalJSON()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		return computed.Decode(b)
	}
	switch v := raw.(type) {
	case value.BigInt:
		raw = v.String()
	case value.Decimal:
		raw = v.String()
	}
	r := reflect.ValueOf(raw)
	var result protocol.ComputedValue
	switch r.Kind() {
	case reflect.String:
		result = protocol.ComputedValue{Kind: "string"}
		result.Scalar, _ = json.Marshal(r.String())
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64, reflect.Float32, reflect.Float64:
		var n float64
		switch r.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			n = float64(r.Int())
		case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			n = float64(r.Uint())
		default:
			n = r.Float()
		}
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return result, fmt.Errorf("inputnumber: numeric props must be finite; use decimal strings for exact values")
		}
		text := strconv.FormatFloat(n, 'g', -1, 64)
		if n == 0 && math.Signbit(n) {
			text = "-0"
		}
		result = protocol.ComputedValue{Kind: "number", Number: &text}
	default:
		return result, fmt.Errorf("inputnumber: scalar requires number or decimal string")
	}
	return result, nil
}
func controls(raw any) (bool, ControlsConfig, error) {
	switch v := raw.(type) {
	case nil:
		return true, ControlsConfig{}, nil
	case bool:
		return v, ControlsConfig{}, nil
	case ControlsConfig:
		return true, v, nil
	case *ControlsConfig:
		if v == nil {
			return true, ControlsConfig{}, nil
		}
		return true, *v, nil
	default:
		return false, ControlsConfig{}, fmt.Errorf("inputnumber: Controls requires bool or ControlsConfig")
	}
}
func New[T any](props Props[T]) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		rawProps := clone(p)
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("inputnumber: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		if handled, err := legacy(ctx, p, w); handled || err != nil {
			return err
		}
		if p.Mode == "" {
			p.Mode = Input
		}
		if p.Mode != Input && p.Mode != Spinner {
			return fmt.Errorf("inputnumber: invalid mode")
		}
		for _, isNull := range []bool{p.Disabled.IsNull(), p.Keyboard.IsNull(), p.ChangeOnBlur.IsNull(), p.Bordered.IsNull(), p.Precision.IsNull(), p.DecimalSeparator.IsNull()} {
			if isNull {
				return fmt.Errorf("inputnumber: option cannot be null")
			}
		}
		if n, ok := p.Precision.Get(); ok && (math.IsNaN(n) || math.IsInf(n, 0)) {
			return fmt.Errorf("inputnumber: precision must be finite")
		}
		for _, node := range []content.Node{p.Prefix, p.Suffix, p.AddonBefore, p.AddonAfter} {
			if err := node.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.InputNumber
		if defaults == nil {
			defaults = &config.InputNumberConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable, err := control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		requestedID := stable
		if p.preparedID != "" {
			requestedID = p.preparedID
		}
		id, err := scope.InstanceID(ctx, requestedID, "inputnumber", p.Key)
		if err != nil {
			return err
		}
		rootID := NativeElementID(NewRef(id))
		prefix, err := config.Prefix(ctx, "input-number", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if _, err = configuration.TokenConsumer(ctx, "InputNumber"); err != nil {
			return err
		}
		var zero T
		declaredCodec, err := codec.For[T]()
		if err != nil {
			return err
		}
		if (p.Value.IsNull() || p.DefaultValue.IsNull()) && declaredCodec.Kind != "value" && (declaredCodec.Nullable == nil || !*declaredCodec.Nullable) {
			return fmt.Errorf("inputnumber: explicit null requires a nullable Go value or value.Value")
		}
		declaredValue, declaredDefault := p.Value, p.DefaultValue
		if declaredValue.IsNull() {
			declaredValue = option.Some(zero)
		}
		if declaredDefault.IsNull() {
			declaredDefault = option.Some(zero)
		}
		selected, controlled, binding, err := control.Resolve(ctx, declaredValue, declaredDefault, p.Bind, zero)
		if err != nil {
			return err
		}
		valueCodec, raw, err := codec.Encode(selected)
		if err != nil {
			return err
		}
		changeCodec := valueCodec
		if exact.IsKind(valueCodec.Kind) && !p.StringMode {
			return fmt.Errorf("inputnumber: %s requires StringMode", valueCodec.Kind)
		}
		if !exact.IsKind(valueCodec.Kind) && !slices.Contains([]string{"number", "string", "value"}, valueCodec.Kind) {
			return fmt.Errorf("inputnumber: value type must be numeric, string or value.Value")
		}
		if p.Value.IsNull() || p.DefaultValue.IsNull() {
			if valueCodec.Nullable != nil && *valueCodec.Nullable {
				raw = json.RawMessage("null")
			} else if valueCodec.Kind == "value" {
				raw = json.RawMessage(`{"kind":"null"}`)
			} else {
				return fmt.Errorf("inputnumber: null requires a nullable Go value or value.Value")
			}
		}
		if binding != nil {
			valueCodec, raw, err = boundValue(scope, binding, valueCodec)
			if err != nil {
				return err
			}
			if err = valueContract(valueCodec, p.StringMode); err != nil {
				return err
			}
		}
		if p.OnChange.IsSet() {
			if err = valueContract(changeCodec, p.StringMode); err != nil {
				return err
			}
		}
		if !controlled && !p.DefaultValue.IsSet() {
			raw = nil
		}
		condition, initialDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		declaredDisabled := p.Disabled.Or(settings.ComponentDisabled)
		disabled := declaredDisabled || initialDisabled
		enabled, custom, err := controls(p.Controls)
		if err != nil {
			return err
		}
		for _, node := range []content.Node{custom.UpIcon, custom.DownIcon} {
			if err = node.Validate(); err != nil {
				return err
			}
		}
		min, max, step := protocol.ComputedValue{}, protocol.ComputedValue{}, protocol.ComputedValue{}
		if min, err = numberOption(valueCodec.Kind, p.Min); err != nil {
			return err
		}
		if max, err = numberOption(valueCodec.Kind, p.Max); err != nil {
			return err
		}
		stepValue := p.Step
		if stepValue == nil {
			stepValue = 1
		}
		if step, err = numberOption(valueCodec.Kind, stepValue); err != nil {
			return err
		}
		if step.Kind != "number" && step.Kind != "string" {
			return fmt.Errorf("inputnumber: Step must be number or string")
		}
		variantSource := variantcontext.Source(ctx, p.Variant, p.Bordered)
		variant := variantcontext.Resolve(ctx, p.Variant, p.Bordered, defaults.Variant, settings.Variant)
		if !variantcontext.Valid(variant) {
			return fmt.Errorf("inputnumber: invalid variant")
		}
		size := p.Size
		if size == "" {
			if state := compact.Current(ctx); state != nil {
				size = config.Size(state.Size)
			} else {
				declared, e := configuration.DeclaredSize(ctx)
				if e != nil {
					return e
				}
				size = config.Size(declared)
			}
		}
		if !slices.Contains([]config.Size{"", config.Small, config.Medium, config.Middle, config.Large}, size) {
			return fmt.Errorf("inputnumber: invalid size")
		}
		status := p.Status
		if status != "" && status != "error" && status != "warning" {
			return fmt.Errorf("inputnumber: invalid status")
		}
		var feedback templ.Component = templ.NopComponent
		hasFeedback := false
		if field := control.CurrentStatus(ctx); field != nil {
			if status == "" && !p.HasStatus {
				status = field.Initial
			}
			hasFeedback = field.HasFeedback
			if hasFeedback && field.RenderFeedback != nil {
				feedback = feedbackTemplate(field.ID, field.IconInitial, field.RenderFeedback(control.WithoutStatus(ctx)))
			}
		}
		states, err := semantics(ctx, rawProps, defaults, size, declaredDisabled, enabled, variantSource)
		if err != nil {
			return err
		}
		key := fmt.Sprintf("%t:%s:%s", disabled, variant, status)
		var sem protocol.SemanticState
		for _, s := range states {
			if s.Key == key {
				sem = s
				break
			}
		}
		if sem.Key == "" {
			return fmt.Errorf("inputnumber: missing initial semantic state")
		}
		css, err := semanticstyles.OwnedCSSPriority(rootID, states, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(rootID), rootID, css); err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zeroRuntime := resolved.Effective.ZeroRuntime.Or(false)
		if !zeroRuntime && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(inputnumberstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), inputnumberstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		wire := map[string]any{"valueCodec": valueCodec, "changeCodec": changeCodec, "controlled": controlled, "mode": string(p.Mode), "min": min, "max": max, "step": step, "stringMode": p.StringMode, "disabled": declaredDisabled, "readOnly": p.ReadOnly, "keyboard": p.Keyboard.Or(true), "changeOnBlur": p.ChangeOnBlur.Or(true), "changeOnWheel": p.ChangeOnWheel, "controls": enabled, "variant": string(variant), "variantSource": variantSource, "status": p.Status, "hasFeedback": hasFeedback, "semantics": states, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zeroRuntime, "autoFocus": p.AutoFocus}
		if raw != nil {
			if controlled {
				wire["value"] = raw
			} else {
				wire["defaultValue"] = raw
			}
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if condition != nil {
			wire["disabledWhen"] = condition
		}
		if n, ok := p.Precision.Get(); ok {
			wire["precision"] = n
		}
		if text, ok := p.DecimalSeparator.Get(); ok {
			wire["decimalSeparator"] = text
		}
		for name, expression := range map[string]expr.Expression{"formatter": p.Formatter, "parser": p.Parser} {
			if expression.IsSet() {
				data, e := expression.JSON(false)
				if e != nil {
					return e
				}
				decoded, e := protocol.Decode[protocol.Expression]("Expression", data)
				if e != nil {
					return e
				}
				wire[name] = decoded
			}
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		rootEvents, err := control.DOMEvents(ctx, p.RootEvents)
		if err != nil {
			return err
		}
		wire["events"], wire["rootEvents"] = events, rootEvents
		if callback, e := control.Event(ctx, p.OnChange); e != nil {
			return e
		} else if callback != nil {
			wire["onChange"] = callback
		}
		clear, err := configuration.MergeInputClear(p.AllowClear, defaults.AllowClear)
		if err != nil {
			return err
		}
		clearEnabled := clear != nil && clear.Enabled
		var clearLabel string
		var clearTab *int
		if clearEnabled {
			label, err := settings.Locale.Text("global", "clear")
			if err != nil {
				return err
			}
			clearLabel = clear.Label.Or(label)
			wire["allowClear"] = true
			wire["clearLabel"] = clearLabel
			if tab, ok := clear.TabIndex.Get(); ok {
				clearTab = &tab
				wire["clearTabIndex"] = tab
			}
		}
		if callback, e := control.Event(ctx, p.OnClear); e != nil {
			return e
		} else if callback != nil {
			wire["onClear"] = callback
		}
		if callback, e := control.Event(ctx, p.OnInput); e != nil {
			return e
		} else if callback != nil {
			wire["onInput"] = callback
		}
		if callback, e := control.Event(ctx, p.OnStep); e != nil {
			return e
		} else if callback != nil {
			wire["onStep"] = callback
		}
		if callback, e := control.Event(ctx, p.OnPressEnter); e != nil {
			return e
		} else if callback != nil {
			wire["onPressEnter"] = callback
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		for _, entry := range []struct {
			on        bool
			old, next string
		}{{p.Bordered.IsSet(), "bordered", "variant"}, {p.AddonBefore.IsSet() || p.legacyBefore, "addonBefore", "Space.Compact"}, {p.AddonAfter.IsSet() || p.legacyAfter, "addonAfter", "Space.Compact"}} {
			if entry.on {
				warnings = append(warnings, devwarning.Add(ctx, "InputNumber", "deprecated", "`"+entry.old+"` is deprecated. Please use `"+entry.next+"` instead.", strict)...)
			}
		}
		wire["warnings"] = warnings
		initial := maps.Clone(wire)
		initial["disabled"] = disabled
		number, err := evaluate(ctx, initial)
		if err != nil {
			return err
		}
		encoded, err := protocol.Marshal("InputNumberConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style", "value", "disabled", "readonly", "autofocus", "min", "max", "step"); err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		if p.Name != "" {
			attrs["name"] = p.Name
		}
		if p.Placeholder != "" {
			attrs["placeholder"] = p.Placeholder
		}
		if _, ok := attrs["autocomplete"]; !ok {
			attrs["autocomplete"] = "off"
		}
		if _, ok := attrs["role"]; !ok {
			attrs["role"] = "spinbutton"
		}
		ariaNowOverride := false
		for name := range attrs {
			if strings.EqualFold(name, "aria-valuenow") {
				ariaNowOverride = true
			}
		}
		maps.Copy(attrs, control.FieldAttrs(ctx, attrs))
		attrs["value"] = number.Input
		attrs["id"] = id
		attrs["disabled"] = disabled
		attrs["readonly"] = p.ReadOnly
		attrs["autofocus"] = p.AutoFocus
		if number.Value != nil && !ariaNowOverride {
			attrs["aria-valuenow"] = *number.Value
		}
		for name, n := range map[string]protocol.ComputedValue{"aria-valuemin": min, "aria-valuemax": max, "step": step} {
			provided := false
			for key := range attrs {
				if strings.EqualFold(key, name) {
					provided = true
				}
			}
			if provided {
				continue
			}
			if n.Kind == "string" {
				var s string
				if err = json.Unmarshal(n.Scalar, &s); err != nil {
					return err
				}
				attrs[name] = s
			} else if n.Kind == "number" {
				parsed, err := computed.Number(*n.Number)
				if err != nil {
					return err
				}
				attrs[name] = themeengine.NumberString(parsed)
			}
		}
		rootAttrs, err := render.NativeAttributes(p.RootAttrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(rootAttrs, "id", "class", "style"); err != nil {
			return err
		}
		if rootAttrs == nil {
			rootAttrs = templ.Attributes{}
		}
		maps.Copy(rootAttrs, compact.Attributes(compact.Current(ctx)))
		rootClass := p.RootClass
		if p.AddonBefore.Truthy() || p.AddonAfter.Truthy() {
			rootClass = ""
		}
		base := templ.Classes(p.Class, rootClass, sem.ClassNames["root"], defaults.Class,
			compact.Classes(prefix, compact.Current(ctx), settings.Direction == config.RTL)).String()
		fieldRoot := control.FieldRoot(ctx)
		if fieldRoot == nil {
			fieldRoot = templ.Attributes{}
		}
		if field := control.CurrentStatus(ctx); field != nil {
			if p.HasStatus {
				fieldRoot["data-antgo-status-explicit"] = "true"
			}
			fieldRoot["data-antgo-field-status"] = status
			fieldRoot["data-antgo-has-feedback"] = fmt.Sprint(hasFeedback)
			if field.ID != "" {
				fieldRoot["data-antgo-status-owner"] = field.ID
			}
		}
		class := templ.Classes(
			prefix, prefix+"-mode-"+string(p.Mode), settings.CSSVar.Key, prefix+"-css-var", hash, base,
			templ.KV(prefix+"-status-"+status, status != ""), templ.KV(prefix+"-has-feedback", hasFeedback),
			prefix+"-"+string(variant), templ.KV(prefix+"-lg", size == config.Large), templ.KV(prefix+"-sm", size == config.Small),
			templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-in-form-item", control.CurrentStatus(ctx) != nil),
			templ.KV(prefix+"-without-controls", !enabled || disabled || p.ReadOnly), templ.KV(prefix+"-disabled", disabled),
			templ.KV(prefix+"-readonly", p.ReadOnly), templ.KV(prefix+"-not-a-number", number.NaN), templ.KV(prefix+"-out-of-range", number.OutOfRange),
		).String()
		v := view{AriaNowOverride: ariaNowOverride, Mode: p.Mode, Class: class, ID: id, RootID: rootID, Prefix: prefix, Theme: themeID, Hash: hash, CSSVar: settings.CSSVar.Key, Base: base, Config: string(encoded), StateKey: render.StateKey(stable, p.Key), RootAttrs: rootAttrs, Attrs: attrs, FieldRoot: fieldRoot, Semantics: sem}
		actions := render.Group(action(v, "up", custom.UpIcon, number.UpDisabled), action(v, "down", custom.DownIcon, number.DownDisabled))
		children := []templ.Component{}
		if p.Mode == Spinner && enabled && !disabled && !p.ReadOnly {
			children = append(children, action(v, "down", custom.DownIcon, number.DownDisabled))
		}
		if p.Prefix.Renderable() {
			children = append(children, partTemplate(v, "prefix", renderNode(rootID, "prefix", p.Prefix)))
		}
		children = append(children, inputTemplate(v))
		hasSuffix := p.Suffix.Renderable() || hasFeedback
		if clearEnabled || hasSuffix {
			suffix := []templ.Component{}
			if clearEnabled {
				icon := clear.Icon
				if !icon.IsSet() {
					icon = content.View(icons.Builtin("close-circle", nil))
				} else if icon.Kind() == "null" {
					icon = content.Text("✖")
				}
				suffix = append(suffix, clearTemplate(v, clearLabel, clearTab, disabled || p.ReadOnly || number.Input == "", hasSuffix, renderNode(rootID, "clear", icon)))
			}
			if hasSuffix {
				suffix = append(suffix, renderNode(rootID, "suffix", p.Suffix), feedback)
			}
			children = append(children, partTemplate(v, "suffix", render.Group(suffix...)))
		}
		if p.Mode == Spinner && enabled && !disabled && !p.ReadOnly {
			children = append(children, action(v, "up", custom.UpIcon, number.UpDisabled))
		}
		if p.Mode == Input && enabled && !disabled && !p.ReadOnly {
			children = append(children, partTemplate(v, "actions", actions))
		}
		v.Body = render.Group(children...)
		v.Inactive = templ.NopComponent
		if enabled && (disabled || p.ReadOnly) {
			v.Inactive = actions
		}
		scope.Require("inputnumber")
		body := rootTemplate(v)
		return body.Render(control.WithoutField(ctx), w)
	})
}

func renderNode(owner, role string, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = context.WithValue(ctx, roleKey{}, contentContext{owner, role})
		return contents.Render(node, nil).Render(control.WithoutField(ctx), w)
	})
}
func action(v view, direction string, node content.Node, disabled bool) templ.Component {
	if !node.Truthy() {
		name := direction
		if v.Mode == Spinner {
			if direction == "up" {
				name = "plus"
			} else {
				name = "minus"
			}
		}
		return actionTemplate(v, direction, disabled, icons.Builtin(name, nil))
	}
	return actionTemplate(v, direction, disabled, renderNode(v.RootID, direction, node))
}

func actionLabel(direction string) string {
	if direction == "up" {
		return "Increase Value"
	}
	return "Decrease Value"
}

func boolText(value bool) string { return strconv.FormatBool(value) }

// Exact model bounds and steps must reach mini-decimal without float conversion.
func numberOption(kind string, raw any) (protocol.ComputedValue, error) {
	if raw == nil || !exact.IsKind(kind) {
		return scalar(raw)
	}
	r := reflect.ValueOf(raw)
	switch r.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		raw = strconv.FormatInt(r.Int(), 10)
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		raw = strconv.FormatUint(r.Uint(), 10)
	}
	n, err := scalar(raw)
	if err != nil {
		return n, err
	}
	var text string
	if n.Kind != "string" || json.Unmarshal(n.Scalar, &text) != nil || !exact.Valid(kind, text) {
		return n, fmt.Errorf("inputnumber: %s bounds and step require exact base-ten text or integers", kind)
	}
	return n, nil
}

// 原生清空始终产生null。类型所有者必须接收null，而不是改写为空串或零值。
func valueContract(codec protocol.Codec, stringMode bool) error {
	if codec.Kind == "value" {
		return nil
	}
	kind := "number"
	if stringMode {
		kind = "string"
		if exact.IsKind(codec.Kind) {
			kind = codec.Kind
		}
	}
	if codec.Kind != kind || codec.Nullable == nil || !*codec.Nullable {
		return fmt.Errorf("inputnumber: Bind/OnChange requires nullable %s or value.Value to preserve native null", kind)
	}
	return nil
}
