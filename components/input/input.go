// Package input provides text input with explicit ownership and local model bindings.
package input

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/autocompleteinput"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/contents"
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
	"io"
	"maps"
	"slices"
	"strconv"
	"strings"
)

type Change struct {
	Value string `json:"value"`
}
type Clear struct{}

// PressEnter is a serializable native keyboard snapshot, not a live DOM event.
type PressEnter = event.DOMEvent

type PressEnterOptions struct{ PreventDefault, StopPropagation bool }

type ClearOptions = config.InputClearOptions

type Props struct {
	Ref                                                Ref
	Events                                             event.DOMEvents
	OnPressEnter                                       event.Binding[PressEnter]
	PressEnterOptions                                  PressEnterOptions
	Key                                                key.Value
	ID, Class, RootClass, Name, Placeholder, PrefixCls string
	Attrs                                              templ.Attributes
	Value, DefaultValue                                option.Value[string]
	Bind                                               state.Binding[string]
	Disabled                                           option.Value[bool]
	Variant                                            config.Variant
	Bordered                                           option.Value[bool]
	Status                                             string
	ReadOnly, AutoFocus                                bool
	// AllowClear accepts bool or ClearOptions. Nil inherits the Provider setting.
	AllowClear   any
	AutoComplete option.Value[string]
	ShowCount    any
	Count        *CountConfig
	DisabledWhen state.Condition
	Type         string
	Size         string
	MaxLength    option.Value[int]
	// Prefix and Suffix accept content.Node or the original templ.Component slots.
	// Both forms use the same content.Node presence and rendering implementation.
	Prefix, Suffix  any
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
	OnChange        event.Binding[Change]
	OnClear         event.Binding[Clear]
}
type view struct {
	AutoComplete                                           *autocompleteinput.Override
	Password                                               bool
	TextArea                                               *protocol.InputTextArea
	OTPCell                                                *protocol.InputOTPCell
	CSSVar                                                 string
	FieldRoot                                              templ.Attributes
	Prefix, Direction                                      string
	Theme                                                  string
	StateKey                                               string
	Props                                                  Props
	RootID                                                 string
	Attrs                                                  templ.Attributes
	Config, Value                                          string
	Disabled                                               bool
	ClearLabel                                             string
	Feedback                                               templ.Component
	StatusRoot                                             templ.Attributes
	CompactAttrs                                           templ.Attributes
	CompactClasses                                         string
	Status                                                 string
	Affix, HasPrefix, HasSuffix, AllowClear, ClearDisabled bool
	PrefixContent, SuffixContent, ClearIcon                templ.Component
	CallerClass, ProviderClass                             string
	ShowCount                                              bool
	CountView                                              inputeval.View
	Semantics                                              protocol.SemanticState
}

func renderInput(props Props) templ.Component {
	props = cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, presentation := autocompleteinput.Consume(ctx)
		props := cloneProps(props)
		if props.Ref.id != "" {
			if props.ID != "" && props.ID != props.Ref.id {
				return fmt.Errorf("input: ID and Ref disagree")
			}
			props.ID = props.Ref.id
		}
		rawProps := cloneProps(props)
		password, _ := ctx.Value(passwordKey{}).(*passwordState)
		textArea, _ := ctx.Value(textAreaKey{}).(*textAreaState)
		otpCell, _ := ctx.Value(otpCellKey{}).(*otpCellState)
		if otpCell == nil && !slices.Contains([]string{"", "text", "password", "email", "url", "tel", "search"}, props.Type) {
			return fmt.Errorf("input: unsupported type")
		}
		if !slices.Contains([]string{"", "small", "medium", "middle", "large"}, props.Size) {
			return fmt.Errorf("input: invalid size")
		}
		if props.MaxLength.IsNull() {
			return fmt.Errorf("input: maxLength cannot be null")
		}
		for name, value := range props.Attrs {
			if name != "autocomplete" && strings.EqualFold(name, "autocomplete") {
				if _, duplicate := props.Attrs["autocomplete"]; duplicate {
					return fmt.Errorf("input: duplicate autocomplete attribute")
				}
				delete(props.Attrs, name)
				props.Attrs["autocomplete"] = value
			}
		}
		if props.AutoComplete.IsNull() {
			return fmt.Errorf("input: autoComplete cannot be null")
		}
		if props.AutoComplete.IsSet() && props.Attrs["autocomplete"] != nil {
			return fmt.Errorf("input: autoComplete and autocomplete attribute are mutually exclusive")
		}
		if err := render.Attributes(props.Attrs, "id", "class", "type", "value", "disabled", "name", "placeholder", "readonly", "autofocus", "maxlength", "style"); err != nil {
			return err
		}
		if props.Variant != "" && !variantcontext.Valid(props.Variant) {
			return fmt.Errorf("input: invalid variant")
		}
		if props.Bordered.IsNull() {
			return fmt.Errorf("input: bordered cannot be null")
		}
		if props.Status != "" && props.Status != "error" && props.Status != "warning" {
			return fmt.Errorf("input: invalid status")
		}
		if props.Disabled.IsNull() {
			return fmt.Errorf("input: disabled cannot be null")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		inputDefaults := settings.Input
		if textArea != nil {
			inputDefaults = settings.TextArea
		}
		prefix, err := config.Prefix(ctx, "input", props.PrefixCls)
		if err != nil {
			return err
		}
		baseDisabled := props.Disabled.Or(settings.ComponentDisabled)
		prefixContent, err := slot(props.Prefix)
		if err != nil {
			return err
		}
		suffixContent, err := slot(props.Suffix)
		if err != nil {
			return err
		}
		allowClear, clearIcon, clearDisabled, err := resolveClear(props.AllowClear, inputDefaults)
		if err != nil {
			return err
		}
		componentVariant := config.Variant("")
		if inputDefaults != nil {
			componentVariant = inputDefaults.Variant
		}
		if search, _ := ctx.Value(searchKey{}).(*searchState); search != nil && settings.InputSearch != nil && settings.InputSearch.Variant != "" {
			componentVariant = settings.InputSearch.Variant
		}
		if password != nil && settings.InputPassword != nil && settings.InputPassword.Variant != "" {
			componentVariant = settings.InputPassword.Variant
		}
		variantSource := variantcontext.Source(ctx, props.Variant, props.Bordered)
		props.Variant = variantcontext.Resolve(ctx, props.Variant, props.Bordered, componentVariant, settings.Variant)
		if props.Size == "" {
			props.Size = string(settings.ComponentSize)
			if state := compact.Current(ctx); state != nil {
				props.Size = state.Size
			}
		}
		clearLabel, err := settings.Locale.Text("DatePicker", "lang", "clear")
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
		props.ID, err = control.FieldID(ctx, props.ID)
		if err != nil {
			return err
		}
		rawProps.ID = props.ID
		if search, _ := ctx.Value(searchKey{}).(*searchState); search != nil {
			rawProps.ID = search.RawID
		}
		stateKey := render.StateKey(props.ID, props.Key)
		if otpCell != nil {
			stateKey = otpCell.StateKey
		}
		if textArea != nil && stateKey != "" {
			stateKey += ":textarea"
		}
		if search, ok := ctx.Value(searchKey{}).(*searchState); ok && search != nil {
			stateKey = search.StateKey
		}
		props.ID, err = scope.InstanceID(ctx, props.ID, "input", props.Key)
		if err != nil {
			return err
		}
		if password != nil && password.Wire.Enabled {
			password.View.ID = props.ID + "-password-toggle"
			if err = scope.ClaimID(password.View.ID); err != nil {
				return err
			}
		}
		initial := props.DefaultValue
		if presentation != nil && !presentation.ValueOwned {
			initial = option.Value[string]{}
		}
		value, controlled, model, err := control.Resolve(ctx, props.Value, initial, props.Bind, "")
		if err != nil {
			return err
		}
		condition, initialDisabled, err := control.Condition(ctx, props.DisabledWhen)
		if err != nil {
			return err
		}
		binding, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		clearBinding, err := control.Event(ctx, props.OnClear)
		if err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		pressEnter, err := control.Event(ctx, props.OnPressEnter)
		if err != nil {
			return err
		}
		if pressEnter == nil && (props.PressEnterOptions.PreventDefault || props.PressEnterOptions.StopPropagation) {
			return fmt.Errorf("input: press Enter options require OnPressEnter")
		}
		var warnings []protocol.DevWarning
		if props.Bordered.IsSet() {
			strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
			componentName := "Input"
			if textArea != nil {
				componentName = "TextArea"
			}
			warnings = devwarning.Add(ctx, componentName, "deprecated", "`bordered` is deprecated. Please use `variant` instead.", strict)
		}
		scope.Require("input")
		if textArea == nil {
			if err = scope.RegisterSharedStyle(inputstyles.ID(prefix), inputstyles.CSS(prefix)); err != nil {
				return err
			}
		} else if err = scope.RegisterSharedStyle(inputstyles.TextAreaID(prefix), inputstyles.TextAreaCSS(prefix)); err != nil {
			return err
		}
		attrs := templ.Attributes{}
		for k, v := range props.Attrs {
			attrs[k] = v
		}
		if n, ok := props.MaxLength.Get(); ok {
			attrs["maxlength"] = fmt.Sprint(n)
		}
		if v, ok := props.AutoComplete.Get(); ok {
			attrs["autocomplete"] = v
		} else if otpCell == nil && inputDefaults != nil && attrs["autocomplete"] == nil {
			if v, ok := inputDefaults.AutoComplete.Get(); ok {
				attrs["autocomplete"] = v
			}
		}
		if props.Type == "" && (otpCell == nil || !otpCell.TypeSpecified) {
			props.Type = "text"
		}
		for key, value := range control.FieldAttrs(ctx, attrs) {
			attrs[key] = value
		}
		fieldRoot := control.FieldRoot(ctx)
		var feedback templ.Component
		var statusRoot templ.Attributes
		fieldStatus := props.Status
		if status := control.CurrentStatus(ctx); status != nil {
			if fieldStatus == "" {
				fieldStatus = status.Initial
			}
			statusRoot = templ.Attributes{"data-antgo-field-status": fieldStatus, "data-antgo-has-feedback": fmt.Sprint(status.HasFeedback)}
			if status.ID != "" {
				statusRoot["data-antgo-status-owner"] = status.ID
				if status.FeedbackProxy != "" {
					statusRoot["data-antgo-otp-feedback-suppressed"] = status.FeedbackProxy
				}
			}
			if status.HasFeedback {
				feedback = feedbackTemplate(status.ID, status.IconInitial, status.RenderFeedback(ctx))
			}
		}
		if statusRoot == nil && fieldStatus != "" {
			statusRoot = templ.Attributes{"data-antgo-field-status": fieldStatus}
		}
		hasPrefix := truthy(prefixContent)
		// AntD builds a fragment when suffix is truthy or feedback is enabled;
		// even a boolean/empty fragment therefore retains the suffix wrapper.
		hasSuffix := truthy(suffixContent) || feedback != nil
		count, showCount, err := resolveCount(props)
		if err != nil {
			return err
		}
		var maxLength *int
		if n, ok := props.MaxLength.Get(); ok {
			maxLength = &n
		}
		countView, err := inputeval.Evaluate(ctx, count, showCount, value, maxLength)
		if err != nil {
			return err
		}
		affix := hasPrefix || hasSuffix || allowClear || showCount
		rootID := props.ID
		if affix {
			rootID += "-root"
			if presentation != nil {
				rootID = presentation.Root
			}
			if err = scope.ClaimID(rootID); err != nil {
				return err
			}
		}
		if presentation != nil {
			if err = presentation.OnRender(autocompleteinput.Descriptor{ID: props.ID, Root: rootID, ValueOwned: presentation.ValueOwned, OwnedAttrs: slices.Clone(presentation.OwnedAttrs)}); err != nil {
				return err
			}
		}
		parentDisabled := presentation != nil && !slices.Contains(presentation.OwnedAttrs, "disabled")
		var states []protocol.SemanticState
		var selected protocol.SemanticState
		if textArea != nil {
			states, selected, err = resolveTextAreaSemantics(ctx, textArea.Raw, settings.TextArea, baseDisabled, condition != nil, baseDisabled || initialDisabled, affix, parentDisabled)
		} else {
			states, selected, err = resolveSemantics(ctx, rawProps, inputDefaults, props.Size, baseDisabled, condition != nil, baseDisabled || initialDisabled, affix, props.Variant, parentDisabled)
		}
		if err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSSPriority(rootID, states, 3)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(rootID), rootID, css); err != nil {
			return err
		}
		var providerClass string
		if inputDefaults != nil {
			providerClass = inputDefaults.Class
		}
		callerClass := templ.Classes(props.Class, props.RootClass, providerClass).String()
		wire := protocol.InputConfig{Events: listeners, OnPressEnter: pressEnter, PressEnterPreventDefault: props.PressEnterOptions.PreventDefault, PressEnterStopPropagation: props.PressEnterOptions.StopPropagation, CallerClass: callerClass, Affix: affix, HasPrefix: hasPrefix, HasSuffix: hasSuffix, ClearDisabled: clearDisabled, Count: count, ShowCount: showCount, Semantics: states, OnClear: clearBinding, VariantSource: variantSource, Status: props.Status, Variant: string(props.Variant), Warnings: warnings, Value: value, Controlled: controlled, Binding: model, Disabled: baseDisabled, DisabledWhen: condition, ReadOnly: props.ReadOnly, AllowClear: allowClear, OnChange: binding}
		if parentDisabled {
			enabled := true
			wire.TransientDisabled = &enabled
		}
		if otpCell != nil {
			wire.OtpCell = &otpCell.Wire
		}
		if search, ok := ctx.Value(searchKey{}).(*searchState); ok && search != nil {
			copy := *search.Wire
			wire.Search = &copy
		}
		if password != nil {
			wire.Password = password.Wire
		}
		if textArea != nil {
			wire.TextArea = textArea.Wire
		}
		if n, ok := props.MaxLength.Get(); ok {
			wire.MaxLength = &n
		}
		encoded, err := protocol.Marshal("InputConfig", wire)
		if err != nil {
			return err
		}
		ctx = context.WithValue(ctx, otpCellKey{}, (*otpCellState)(nil))
		ctx = control.WithoutField(ctx)
		ctx = context.WithValue(ctx, searchKey{}, (*searchState)(nil))
		ctx = context.WithValue(ctx, passwordKey{}, (*passwordState)(nil))
		ctx = context.WithValue(ctx, textAreaKey{}, (*textAreaState)(nil))
		ctx = templ.ClearChildren(ctx)
		var textAreaWire *protocol.InputTextArea
		if textArea != nil {
			textAreaWire = textArea.Wire
		}
		return template(view{AutoComplete: presentation, OTPCell: wire.OtpCell, TextArea: textAreaWire, Password: password != nil, ShowCount: showCount, CountView: countView, Affix: affix, HasPrefix: hasPrefix, HasSuffix: hasSuffix, AllowClear: allowClear, ClearDisabled: clearDisabled, PrefixContent: contents.Render(prefixContent, nil), SuffixContent: contents.Render(suffixContent, nil), ClearIcon: clearIcon, CallerClass: callerClass, ProviderClass: providerClass, Semantics: selected, CompactAttrs: compact.Attributes(compact.Current(ctx)), CompactClasses: compact.Classes(prefix, compact.Current(ctx), string(settings.Direction) == "rtl"), CSSVar: settings.CSSVar.Key, FieldRoot: fieldRoot, StatusRoot: statusRoot, Status: fieldStatus, Feedback: feedback, Prefix: prefix, Direction: string(settings.Direction), Props: props, RootID: rootID, StateKey: stateKey, Attrs: attrs, Config: string(encoded), Value: value, Disabled: baseDisabled || initialDisabled, Theme: themeID, ClearLabel: clearLabel}).Render(ctx, w)
	})
}

func (v view) rootClasses(scope string) string {
	if v.TextArea == nil && v.OTPCell == nil {
		status := v.Status == "success" || v.Status == "warning" || v.Status == "error" || v.Status == "validating"
		if v.Affix {
			base := v.Prefix + "-affix-wrapper"
			return templ.Classes(
				base, templ.KV(v.Prefix+"-disabled", v.Disabled), templ.KV(base+"-disabled", v.Disabled),
				templ.KV(base+"-readonly", v.Props.ReadOnly),
				templ.KV(base+"-input-with-clear-btn", (v.HasSuffix || v.ShowCount) && v.AllowClear && v.Value != ""),
				templ.KV(base+"-sm", v.Props.Size == "small"), templ.KV(base+"-lg", v.Props.Size == "large"),
				templ.KV(base+"-rtl", v.Direction == "rtl"),
				v.Prefix+"-"+string(v.Props.Variant), templ.KV(v.Prefix+"-status-"+v.Status, status),
				v.Props.Class, v.Props.RootClass, scope, templ.KV(v.Prefix+"-css-var", v.CSSVar != ""),
				v.CompactClasses, v.ProviderClass, v.Semantics.ClassNames["root"],
				templ.KV(v.Prefix+"-out-of-range", v.outOfRange()),
			).String()
		}
		return templ.Classes(
			v.Prefix, templ.KV(v.Prefix+"-disabled", v.Disabled),
			templ.KV(v.Prefix+"-sm", v.Props.Size == "small"), templ.KV(v.Prefix+"-lg", v.Props.Size == "large"),
			templ.KV(v.Prefix+"-rtl", v.Direction == "rtl"), v.Semantics.ClassNames["input"],
			v.Prefix+"-"+string(v.Props.Variant), templ.KV(v.Prefix+"-status-"+v.Status, status),
			v.Props.Class, v.Props.RootClass, scope, templ.KV(v.Prefix+"-css-var", v.CSSVar != ""),
			v.CompactClasses, v.ProviderClass, v.Semantics.ClassNames["root"],
			templ.KV(v.Prefix+"-out-of-range", v.outOfRange()),
		).String()
	}
	extra := ""
	if v.TextArea != nil || v.OTPCell != nil {
		extra = v.Prefix + "-css-var"
	}
	if v.TextArea != nil && v.Affix {
		extra = templ.Classes(extra, v.Prefix+"-textarea-affix-wrapper", templ.KV(v.Prefix+"-textarea-show-count", v.TextArea.CountClass), templ.KV(v.Prefix+"-show-count", v.TextArea.LegacyShowCount), templ.KV(v.Prefix+"-textarea-allow-clear", v.AllowClear)).String()
	}
	base := v.Prefix
	if v.Affix {
		base += "-affix-wrapper"
	}
	scopeBefore, scopeAfter := scope, ""
	if v.TextArea != nil && v.AutoComplete != nil && !v.Affix {
		scopeBefore, scopeAfter = "", scope
	}
	return templ.Classes(scopeBefore, base, v.Prefix+"-"+string(v.Props.Variant), scopeAfter, extra, v.CallerClass, v.CompactClasses, v.Semantics.ClassNames["root"],
		templ.KV(v.Prefix+"-status-success", v.Status == "success"),
		templ.KV(v.Prefix+"-status-warning", v.Status == "warning"),
		templ.KV(v.Prefix+"-status-error", v.Status == "error"),
		templ.KV(v.Prefix+"-status-validating", v.Status == "validating"),
		templ.KV(base+"-rtl", v.Direction == "rtl" && (v.TextArea == nil || v.Affix)),
		templ.KV(v.Prefix+"-disabled", v.Disabled),
		templ.KV(base+"-disabled", v.Disabled),
		templ.KV(base+"-sm", v.Props.Size == "small"),
		templ.KV(base+"-lg", v.Props.Size == "large"),
		templ.KV(base+"-readonly", v.Affix && v.Props.ReadOnly),
		templ.KV(base+"-input-with-clear-btn", v.Affix && (v.HasSuffix || v.ShowCount) && v.AllowClear && v.Value != ""),
		templ.KV(v.Prefix+"-out-of-range", v.outOfRange()),
		templ.KV(v.Semantics.ClassNames[v.nativePart()], !v.Affix),
	).String()
}

func (v view) outOfRange() bool { return v.CountView.OutOfRange }

func (v view) rootAttributes() templ.Attributes {
	caller := strings.TrimSpace(v.CallerClass + " " + v.Semantics.ClassNames["root"])
	if !v.Affix {
		caller = strings.TrimSpace(caller + " " + v.Semantics.ClassNames[v.nativePart()])
	}
	attrs := templ.Attributes{
		"id": v.RootID, "class": v.rootClasses(v.CSSVar),
		"data-antgo-css-var": v.CSSVar, "data-antgo-css-var-user": v.rootClasses(""), "data-antgo-css-var-caller": caller,
		"data-antgo-component": "input", "data-antgo-reset": "false", "data-antgo-prefix": v.Prefix,
		"data-antgo-input-affix": fmt.Sprint(v.Affix), "data-antgo-input-disabled": fmt.Sprint(v.Disabled), "data-antgo-input-size": v.Props.Size,
		"data-antgo-input-variant": string(v.Props.Variant), "data-antgo-input-status": v.Props.Status, "data-antgo-input-direction": v.Direction,
		"data-antgo-input-out-of-range": fmt.Sprint(v.outOfRange()),
		"data-antgo-theme":              v.Theme, "data-antgo-props": v.Config, "data-antgo-state-key": v.StateKey,
		"data-antgo-semantic-owner": v.RootID, "data-antgo-semantic-state": v.Semantics.Key,
	}
	if v.Password {
		attrs["data-antgo-input-password"] = "true"
	}
	if v.OTPCell != nil {
		attrs["data-antgo-focus-key"] = ""
		if v.StateKey != "" {
			attrs["data-antgo-focus-key"] = v.StateKey + ":native:" + fmt.Sprint(v.Affix)
		}
		attrs["data-antgo-otp-auto-focus"] = fmt.Sprint(v.Props.AutoFocus)
	}
	if v.TextArea != nil {
		attrs["data-antgo-input-textarea"] = "true"
		attrs["data-antgo-focus-key"] = ""
		if v.StateKey != "" {
			attrs["data-antgo-focus-key"] = v.StateKey + ":native:" + fmt.Sprint(v.Affix)
		}
		attrs["data-antgo-textarea-auto-focus"] = fmt.Sprint(v.Props.AutoFocus)
		if hidden, exists := v.Props.Attrs["hidden"]; exists {
			attrs["hidden"] = hidden
		}
		attrs["data-antgo-allow-clear"] = fmt.Sprint(v.AllowClear)
		if v.Affix && v.CountView.DataCount != nil {
			attrs["data-count"] = *v.CountView.DataCount
		}
	}
	for _, source := range []templ.Attributes{v.FieldRoot, v.StatusRoot, v.CompactAttrs} {
		for k, value := range source {
			attrs[k] = value
		}
	}
	return attrs
}

func (v view) inputAttributes() templ.Attributes {
	attrs := maps.Clone(v.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	attrs["id"], attrs["type"], attrs["value"] = v.Props.ID, v.Props.Type, v.Value
	if v.OTPCell != nil {
		attrs["data-antgo-otp-cell-owner"] = v.OTPCell.Owner
		attrs["data-antgo-otp-cell-index"] = strconv.Itoa(v.OTPCell.Index)
	}
	attrs["disabled"], attrs["readonly"], attrs["autofocus"] = v.Disabled, v.Props.ReadOnly, v.Props.AutoFocus
	if v.OTPCell != nil {
		delete(attrs, "autofocus")
	}
	if v.Props.Name != "" {
		attrs["name"] = v.Props.Name
	}
	if v.Props.Placeholder != "" {
		attrs["placeholder"] = v.Props.Placeholder
	}
	attrs["class"] = templ.Classes(v.Prefix, v.Semantics.ClassNames[v.nativePart()], templ.KV(v.Prefix+"-disabled", v.Disabled), templ.KV(v.Prefix+"-sm", v.Props.Size == "small"), templ.KV(v.Prefix+"-lg", v.Props.Size == "large"), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl" && v.TextArea == nil)).String()
	attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = v.nativePart(), v.RootID
	if !v.Affix {
		for k, value := range v.rootAttributes() {
			attrs[k] = value
		}
	}
	if v.AutoComplete != nil {
		attrs["data-antgo-combobox-owner"] = v.AutoComplete.Owner
		attrs["data-antgo-combobox-input"] = "true"
	}
	return attrs
}
