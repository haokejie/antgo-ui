package input

import (
	"context"
	"fmt"
	"io"
	"maps"
	"math"
	"strconv"
	"strings"
	"unicode/utf16"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/inputeval"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/inputstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

// OTPInput preserves UTF-16 strings and formatter-created undefined cells.
// Value.JSON and IsUndefined expose the lossless callback representation.
type OTPInput struct {
	Values []value.Value `json:"values"`
}
type OTPChange struct {
	Value value.Value `json:"value"`
}
type OTPProps struct {
	Ref                                                      OTPRef
	Key                                                      key.Value
	ID, Class, RootClass, PrefixCls, Size, Status, InputMode string
	HasStatus                                                bool // An explicit empty Status suppresses the Form.Item status.
	Attrs                                                    templ.Attributes
	Events                                                   event.DOMEvents
	Value, DefaultValue                                      option.Value[string]
	Bind                                                     state.Binding[string]
	Length                                                   option.Value[float64]
	Disabled                                                 option.Value[bool]
	DisabledWhen                                             state.Condition
	Variant                                                  config.Variant
	AutoFocus                                                bool
	AutoComplete, Type                                       option.Value[string]
	Mask                                                     any
	Formatter                                                expr.Expression
	// Separator accepts content.Node, templ.Component or func(int) content.Node / templ.Component.
	Separator       any
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
	OnInput         event.Binding[OTPInput]
	OnChange        event.Binding[OTPChange]
}

var otpParts = []string{"root", "input", "separator"}

type otpCellKey struct{}
type otpCellState struct {
	Wire          protocol.InputOTPCell
	Cases         []inputSemanticCase
	Selected      string
	TypeSpecified bool
	StateKey      string
}
type otpView struct {
	Props                                                                                  OTPProps
	ID, Prefix, InnerPrefix, Theme, StateKey, CSSVar, CallerClass, Config, Size, Direction string
	Attrs, Field                                                                           templ.Attributes
	States                                                                                 []protocol.SemanticState
	Selected                                                                               protocol.SemanticState
	Initial                                                                                [][]uint16
	Length                                                                                 float64
	Variant                                                                                config.Variant
	Disabled                                                                               bool
	Mask                                                                                   bool
	MaskText                                                                               string
	Separators                                                                             []content.Node
}

func cloneOTP(p OTPProps) OTPProps {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = append(event.DOMEvents(nil), p.Events...)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return p
}
func otpMask(mask any) (bool, string, error) {
	switch v := mask.(type) {
	case nil:
		return false, "•", nil
	case bool:
		return v, "•", nil
	case string:
		return v != "", v, nil
	default:
		return false, "", fmt.Errorf("input.OTP: mask requires bool or string")
	}
}
func OTP(props OTPProps) templ.Component {
	props = cloneOTP(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneOTP(props)
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("input.OTP: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		if p.Length.IsNull() || p.Type.IsNull() || p.AutoComplete.IsNull() || p.DefaultValue.IsNull() {
			return fmt.Errorf("input.OTP: null declaration")
		}
		length := p.Length.Or(6)
		if math.IsNaN(length) || math.IsInf(length, 0) || length > 4294967295 {
			return fmt.Errorf("input.OTP: invalid native array length")
		}
		count := int(math.Max(0, math.Floor(length)))
		if !validVariant(p.Variant) || !validSize(p.Size) || !validStatus(p.Status) {
			return fmt.Errorf("input.OTP: invalid appearance")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		for _, listener := range p.Events {
			if listener.Type == "input" || listener.Type == "change" {
				return fmt.Errorf("input.OTP: use OnInput and OnChange for value callbacks")
			}
		}
		var err error
		p.ID, err = control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		displayDefault := p.DefaultValue
		// OTP's display default may accompany a controlled Value. Named Form/Bind
		// still use the existing exclusive field-source contract.
		if p.Value.IsSet() && !p.Bind.IsSet() && control.FieldRoot(ctx) == nil {
			displayDefault = option.Value[string]{}
		}
		valueSource := p.Value
		if p.Value.IsNull() && !p.Bind.IsSet() && control.FieldRoot(ctx) == nil {
			valueSource = option.Some("")
		}
		current, controlled, binding, err := control.Resolve(ctx, valueSource, displayDefault, p.Bind, "")
		if err != nil {
			return err
		}
		condition, initialCondition, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		rawID := p.ID
		stateKey := render.StateKey(p.ID, p.Key)
		if stateKey != "" {
			stateKey += ":otp"
		}
		p.ID, err = scope.InstanceID(ctx, p.ID, "otp", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "otp", p.PrefixCls)
		if err != nil {
			return err
		}
		innerPrefix, err := config.Prefix(ctx, "otp", "")
		if err != nil {
			return err
		}
		defaults := settings.OTP
		componentVariant := config.Variant("")
		if defaults != nil {
			componentVariant = defaults.Variant
		}
		if componentVariant == "" && settings.Input != nil {
			componentVariant = settings.Input.Variant
		}
		variant := variantcontext.Resolve(ctx, p.Variant, option.Value[bool]{}, componentVariant, settings.Variant)
		variants := []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined}
		if p.Variant != "" {
			variants = []config.Variant{p.Variant}
		}
		states := []protocol.SemanticState{}
		var selected protocol.SemanticState
		base := semantic.Config{}
		if defaults != nil {
			base = defaults.Config
		}
		for _, candidate := range variants {
			raw := cloneOTP(p)
			raw.ID = rawID
			raw.Length = option.Some(length)
			raw.Variant = candidate
			provider, local := semantic.Slots{}, semantic.Slots{}
			if base.Resolve.IsSet() {
				provider, err = semanticstyles.Registry(ctx).Resolve(base.Resolve, semantic.Info{Props: cloneOTP(raw)})
				if err != nil {
					return err
				}
			}
			if p.ResolveSemantic != nil {
				local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneOTP(raw)}))
			}
			for _, slots := range []semantic.Slots{{ClassNames: base.ClassNames, Styles: base.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
				if err = semanticstyles.ValidateSlots(slots, otpParts...); err != nil {
					return err
				}
			}
			styles := []protocol.SemanticStyle{}
			for _, part := range otpParts {
				layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
				if part == "root" {
					layers = append(layers, base.Style)
				}
				layers = append(layers, p.Styles[part], local.Styles[part])
				if part == "root" {
					layers = append(layers, p.Style)
				}
				styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
			}
			item := protocol.SemanticState{Key: string(candidate), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles}
			states = append(states, item)
			if candidate == variant {
				selected = item
			}
		}
		if err = semanticstyles.Validate(states, otpParts...); err != nil {
			return err
		}
		rawFormatter, err := p.Formatter.JSON(false)
		if err != nil {
			return err
		}
		var formatter *protocol.Expression
		if rawFormatter != nil {
			x, e := protocol.Decode[protocol.Expression]("Expression", rawFormatter)
			if e != nil {
				return e
			}
			formatter = &x
		}
		initial, err := inputeval.OTP(ctx, p.DefaultValue.Or(""), formatter)
		if err != nil {
			return err
		}
		mask, maskText, err := otpMask(p.Mask)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		if _, isString := p.Mask.(string); isString && len(utf16.Encode([]rune(maskText))) > 1 {
			strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
			warnings = append(warnings, devwarning.Add(ctx, "Input.OTP", "usage", "`mask` prop should be a single character.", strict)...)
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		onInput, err := control.Event(ctx, p.OnInput)
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		ids := make([]string, count)
		for i := range ids {
			ids[i] = p.ID + "-cell-" + strconv.Itoa(i)
		}
		wire := protocol.InputOTP{ValueNull: p.Value.IsNull(), Status: p.Status, Length: length, Value: current, DefaultValue: p.DefaultValue.Or(""), Controlled: controlled, Binding: binding, Formatter: formatter, Mask: mask, MaskText: maskText, InnerPrefix: innerPrefix, Variant: string(variant), VariantSource: variantcontext.Source(ctx, p.Variant, option.Value[bool]{}), CallerClass: strings.TrimSpace(p.Class + " " + p.RootClass + " " + base.Class), CellIDs: ids, Semantics: states, Events: listeners, Warnings: warnings, OnInput: onInput, OnChange: onChange, DisabledWhen: condition}
		encoded, err := protocol.Marshal("InputOTP", wire)
		if err != nil {
			return err
		}
		size := p.Size
		if size == "" {
			size = string(settings.ComponentSize)
		}
		v := otpView{Props: p, ID: p.ID, Prefix: prefix, InnerPrefix: innerPrefix, Theme: themeID, StateKey: stateKey, CSSVar: settings.CSSVar.Key, CallerClass: wire.CallerClass, Config: string(encoded), Size: size, Direction: string(settings.Direction), States: states, Selected: selected, Initial: initial, Length: length, Variant: variant, Disabled: p.Disabled.Or(settings.ComponentDisabled) || initialCondition, Mask: mask, MaskText: maskText, Field: control.FieldRoot(ctx), Attrs: control.FieldAttrs(ctx, p.Attrs)}
		v.Separators = make([]content.Node, count)
		for index := range v.Separators {
			if float64(index) < length-1 {
				v.Separators[index], err = v.separator(index)
				if err != nil {
					return err
				}
			}
		}
		scope.Require("input")
		// Input declarations own the input-part style; this root owns only its root
		// and separators, so both layers remain in the ordinary Input merge order.
		rootStates := append([]protocol.SemanticState(nil), states...)
		for i := range rootStates {
			rootStates[i].Styles = append([]protocol.SemanticStyle(nil), states[i].Styles...)
			rootStates[i].Styles[1] = semanticstyles.OrderedStyle("input")
		}
		css, err := semanticstyles.OwnedCSSPriority(p.ID, rootStates, 3)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(p.ID), p.ID, css); err != nil {
			return err
		}
		if err = scope.RequireSharedStyle(inputstyles.OTPID(prefix), func() string { return inputstyles.OTPCSS(prefix) }); err != nil {
			return err
		}
		renderCtx := control.WithoutField(ctx)
		proxy := control.Status{Initial: p.Status, FeedbackProxy: p.ID}
		if old := control.CurrentStatus(ctx); old != nil {
			proxy = *old
			proxy.HasFeedback = false
			proxy.RenderFeedback = nil
			proxy.FeedbackProxy = p.ID
			if p.Status != "" || p.HasStatus {
				proxy.Initial = p.Status
			}
		}
		renderCtx = control.WithStatus(renderCtx, &proxy)
		return otpTemplate(v).Render(templ.ClearChildren(renderCtx), w)
	})
}
func validVariant(v config.Variant) bool { return v == "" || variantcontext.Valid(v) }
func validSize(v string) bool {
	return v == "" || v == "small" || v == "middle" || v == "medium" || v == "large"
}
func validStatus(v string) bool { return v == "" || v == "error" || v == "warning" }
func (v otpView) attributes() templ.Attributes {
	a := maps.Clone(v.Props.Attrs)
	if a == nil {
		a = templ.Attributes{}
	}
	for k, x := range v.Attrs {
		a[k] = x
	}
	for k, x := range v.Field {
		a[k] = x
	}
	delete(a, "aria-invalid")
	if _, explicit := v.Props.Attrs["aria-invalid"]; !explicit && !v.Props.HasStatus && v.Props.Status == "" {
		a["data-antgo-otp-auto-invalid"] = "true"
	}
	class := templ.Classes(v.CallerClass, v.Prefix, v.CSSVar, v.Selected.ClassNames["root"], templ.KV(v.Prefix+"-sm", v.Size == "small"), templ.KV(v.Prefix+"-lg", v.Size == "large"), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl")).String()
	a["id"], a["class"], a["role"] = v.ID, class, "group"
	a["data-antgo-component"], a["data-antgo-input-otp"], a["data-antgo-reset"] = "input", "true", "false"
	a["data-antgo-prefix"], a["data-antgo-props"], a["data-antgo-theme"] = v.Prefix, v.Config, v.Theme
	a["data-antgo-otp-size"], a["data-antgo-otp-direction"] = v.Size, v.Direction
	a["data-antgo-state-key"], a["data-antgo-semantic-owner"], a["data-antgo-semantic-state"] = v.StateKey, v.ID, v.Selected.Key
	a["data-antgo-css-var"], a["data-antgo-css-var-user"], a["data-antgo-css-var-caller"] = v.CSSVar, strings.TrimSpace(class), strings.TrimSpace(v.CallerClass+" "+v.Selected.ClassNames["root"])
	return a
}
func (v otpView) value(index int) string {
	if index >= len(v.Initial) {
		return ""
	}
	return string(utf16.Decode(v.Initial[index]))
}
func (v otpView) separator(index int) (content.Node, error) {
	var raw any = v.Props.Separator
	switch fn := raw.(type) {
	case func(int) content.Node:
		raw = fn(index)
	case func(int) templ.Component:
		raw = fn(index)
	case func(int) string:
		raw = fn(index)
	case func(int) any:
		raw = fn(index)
	}
	switch value := raw.(type) {
	case string:
		return content.Text(value), nil
	case bool:
		return content.Bool(value), nil
	case int:
		return content.Number(float64(value)), nil
	case float64:
		return content.Number(value), nil
	}
	return slot(raw)
}
func (v otpView) separatorAttrs() templ.Attributes {
	return templ.Attributes{"class": templ.Classes(v.Prefix+"-separator", v.Selected.ClassNames["separator"]).String(), "data-antgo-semantic-part": "separator", "data-antgo-semantic-part-owner": v.ID}
}
func (v otpView) cell(index int) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := Props{ID: v.ID + "-cell-" + strconv.Itoa(index), Size: v.Size, Value: option.Some(v.value(index)), Class: v.Prefix + "-input", Status: v.Props.Status, HasStatus: v.Props.HasStatus, Disabled: v.Props.Disabled, DisabledWhen: v.Props.DisabledWhen, AutoComplete: v.Props.AutoComplete, AutoFocus: index == 0 && v.Props.AutoFocus, Attrs: templ.Attributes{"size": 1}}
		if v.Props.InputMode != "" {
			p.Attrs["inputmode"] = v.Props.InputMode
		}
		p.Type = v.Props.Type.Or("text")
		if !v.Props.Type.IsSet() && v.Mask {
			p.Type = "password"
		}
		if v.Mask {
			p.Class += " " + v.InnerPrefix + "-mask-input"
		}
		selectedStatus := v.Props.Status
		statuses := []string{selectedStatus}
		ctx = control.WithoutField(ctx)
		if current := control.CurrentStatus(ctx); current != nil {
			copy := *current
			copy.HasFeedback = false
			copy.RenderFeedback = nil
			ctx = control.WithStatus(ctx, &copy)
			if selectedStatus == "" {
				selectedStatus = current.Initial
				if current.ID != "" {
					statuses = []string{"", "success", "warning", "error", "validating"}
				} else {
					statuses = []string{selectedStatus}
				}
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		label, err := settings.Locale.Text("Input", "otpCell")
		if err != nil {
			return err
		}
		p.Attrs["aria-label"] = strings.NewReplacer("${index}", strconv.Itoa(index+1), "${total}", strconv.FormatFloat(v.Length, 'f', -1, 64)).Replace(label)
		if invalid, ok := v.Props.Attrs["aria-invalid"]; ok {
			p.Attrs["aria-invalid"] = invalid
		} else if selectedStatus == "error" {
			p.Attrs["aria-invalid"] = "true"
		}
		disabled := v.Props.Disabled.Or(settings.ComponentDisabled)
		possibles := []bool{disabled}
		if v.Props.DisabledWhen.IsSet() && !disabled {
			possibles = []bool{false, true}
		}
		cases := []inputSemanticCase{}
		for _, off := range possibles {
			for _, parent := range v.States {
				for _, status := range statuses {
					raw := cloneProps(p)
					raw.Variant = config.Variant(parent.Key)
					raw.Status = status
					raw.Style = maps.Clone(parent.Styles[1].Properties)
					raw.Class = strings.TrimSpace(p.Class + " " + parent.ClassNames["input"])
					cases = append(cases, inputSemanticCase{disabled: off, key: fmt.Sprintf("%t:%s:%s", off, parent.Key, status), props: raw, otpClass: parent.ClassNames["input"]})
				}
			}
		}
		selected := fmt.Sprintf("%t:%s:%s", v.Disabled, v.Variant, selectedStatus)
		cell := &otpCellState{Wire: protocol.InputOTPCell{Owner: v.ID, Index: index}, Cases: cases, Selected: selected, TypeSpecified: v.Props.Type.IsSet(), StateKey: v.StateKey + ":otp-cell:" + strconv.Itoa(index)}
		if v.StateKey == "" {
			cell.StateKey = ""
		}
		p.Variant = v.Variant
		return New(p).Render(context.WithValue(ctx, otpCellKey{}, cell), w)
	})
}
