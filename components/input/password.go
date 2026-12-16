package input

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

// VisibilityChange is the proposed visibility, independent of the password value.
type VisibilityChange struct {
	Visible bool `json:"visible"`
}

// VisibilityToggle enables the icon and optionally controls visibility. Bind uses
// a separate boolean model; named Form ownership remains on the string input.
type VisibilityToggle struct {
	Visible         option.Value[bool]
	Bind            state.Binding[bool]
	OnVisibleChange event.Binding[VisibilityChange]
	TabIndex        option.Value[int]
}

// PasswordProps retains Input's value/Ref/Form contract. IconRender is pure and
// evaluated once for each boolean state; its prepared children mount on demand.
type PasswordProps struct {
	Props
	InputPrefixCls   string
	Action           string
	VisibilityToggle any
	IconRender       func(bool) content.Node
}
type passwordKey struct{}
type passwordState struct {
	Raw      PasswordProps
	Wire     *protocol.InputPassword
	Cases    []inputSemanticCase
	Selected string
	View     *passwordView
}
type passwordView struct {
	ID               string
	Wire             *protocol.InputPassword
	Disabled, Styled bool
	Hidden, Visible  templ.Component
}

func clonePasswordProps(p PasswordProps) PasswordProps {
	p.Props = cloneProps(p.Props)
	if v, ok := p.VisibilityToggle.(*VisibilityToggle); ok && v != nil {
		copy := *v
		p.VisibilityToggle = &copy
	}
	return p
}
func passwordOptions(value any) (bool, VisibilityToggle, error) {
	switch v := value.(type) {
	case nil:
		return true, VisibilityToggle{}, nil
	case bool:
		return v, VisibilityToggle{}, nil
	case VisibilityToggle:
		return true, v, nil
	case *VisibilityToggle:
		if v == nil {
			return true, VisibilityToggle{}, nil
		}
		return true, *v, nil
	default:
		return false, VisibilityToggle{}, fmt.Errorf("input.Password: visibilityToggle requires bool or VisibilityToggle")
	}
}
func passwordSemanticKey(disabled bool, variant string, visible bool) string {
	return strconv.FormatBool(disabled) + ":" + variant + ":" + strconv.FormatBool(visible)
}
func Password(p PasswordProps) templ.Component {
	p = clonePasswordProps(p)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clonePasswordProps(p)
		raw := clonePasswordProps(p)
		enabled, toggle, err := passwordOptions(p.VisibilityToggle)
		if err != nil {
			return err
		}
		if toggle.TabIndex.IsNull() {
			return fmt.Errorf("input.Password: tabIndex cannot be null")
		}
		visible, controlled, binding, err := control.Resolve(control.WithoutField(ctx), toggle.Visible, option.Value[bool]{}, toggle.Bind, false)
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, toggle.OnVisibleChange)
		if err != nil {
			return err
		}
		if p.Action == "" {
			p.Action = "click"
		}
		if p.Action != "click" && p.Action != "hover" {
			return fmt.Errorf("input.Password: invalid action")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "input-password", p.PrefixCls)
		if err != nil {
			return err
		}
		inputPrefix, err := config.Prefix(ctx, "input", p.InputPrefixCls)
		if err != nil {
			return err
		}
		showLabel, err := settings.Locale.Text("global", "show")
		if err != nil {
			return err
		}
		hideLabel, err := settings.Locale.Text("global", "hide")
		if err != nil {
			return err
		}
		wire := &protocol.InputPassword{Prefix: prefix, Enabled: enabled, Visible: visible, Controlled: controlled, Binding: binding, Action: p.Action, TabIndex: toggle.TabIndex.Or(0), OnVisibleChange: onChange, ShowLabel: showLabel, HideLabel: hideLabel}
		var component config.Variant
		if settings.Input != nil {
			component = settings.Input.Variant
		}
		if settings.InputPassword != nil && settings.InputPassword.Variant != "" {
			component = settings.InputPassword.Variant
		}
		variant := variantcontext.Resolve(ctx, p.Variant, p.Bordered, component, settings.Variant)
		baseDisabled := p.Disabled.Or(settings.ComponentDisabled)
		_, initialDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		cases, err := passwordSemanticCases(ctx, raw, settings, baseDisabled)
		if err != nil {
			return err
		}
		selectedVariant := string(variant)
		selected := passwordSemanticKey(baseDisabled || initialDisabled, selectedVariant, visible)
		renderer := p.IconRender
		if renderer == nil && settings.InputPassword != nil {
			renderer = settings.InputPassword.IconRender
		}
		var hiddenIcon, visibleIcon templ.Component
		if enabled {
			renderIcon := func(show bool) (templ.Component, error) {
				var node content.Node
				if renderer == nil {
					name := "eye-invisible"
					if show {
						name = "eye"
					}
					node = content.View(icons.Builtin(name, nil))
				} else {
					node = renderer(show)
				}
				if err := node.Validate(); err != nil {
					return nil, err
				}
				var output bytes.Buffer
				scope, err := render.FromContext(ctx)
				if err != nil {
					return nil, err
				}
				end := func() {}
				if show != visible {
					end = scope.DeferStyles()
				}
				err = contents.Render(node, nil).Render(templ.ClearChildren(control.WithoutField(ctx)), &output)
				end()
				if err != nil {
					return nil, err
				}
				return templ.Raw(output.String()), nil
			}
			hiddenIcon, err = renderIcon(false)
			if err != nil {
				return err
			}
			visibleIcon, err = renderIcon(true)
			if err != nil {
				return err
			}
		}
		suffix, err := slot(raw.Suffix)
		if err != nil {
			return err
		}
		view := &passwordView{Wire: wire, Disabled: baseDisabled || initialDisabled, Styled: prefix == inputPrefix+"-password", Hidden: hiddenIcon, Visible: visibleIcon}
		p.Props.Type = "password"
		if visible {
			p.Props.Type = "text"
		}
		p.Props.PrefixCls = p.InputPrefixCls
		p.Props.Class = strings.TrimSpace(prefix + " " + p.Class)
		if raw.Size != "" {
			p.Props.Class += " " + prefix + "-" + raw.Size
		}
		if settings.InputPassword != nil {
			p.Props.Class = strings.TrimSpace(p.Props.Class + " " + settings.InputPassword.Class)
		}
		p.Props.Suffix = content.View(passwordSuffixTemplate(view, contents.Render(suffix, nil)))
		p.Props.Style, p.Props.Styles, p.Props.ClassNames, p.Props.ResolveSemantic = nil, nil, nil, nil
		for i := range cases {
			cases[i].props.Class = p.Props.Class
			cases[i].props.PrefixCls = p.Props.PrefixCls
			cases[i].props.Suffix = p.Props.Suffix
		}
		return New(p.Props).Render(context.WithValue(ctx, passwordKey{}, &passwordState{Raw: raw, Wire: wire, Cases: cases, Selected: selected, View: view}), w)
	})
}

func passwordSemanticCases(ctx context.Context, raw PasswordProps, settings config.Resolved, baseDisabled bool) ([]inputSemanticCase, error) {
	defaults := &semantic.Config{}
	if settings.InputPassword != nil {
		defaults = &settings.InputPassword.Config
	}
	disabledStates := []bool{baseDisabled}
	if !baseDisabled && raw.DisabledWhen.IsSet() {
		disabledStates = []bool{false, true}
	}
	variants := []string{"outlined", "borderless", "filled", "underlined"}
	if raw.Variant != "" {
		variants = []string{string(raw.Variant)}
	} else if raw.Bordered.IsSet() && !raw.Bordered.Or(true) {
		variants = []string{"borderless"}
	}
	result := []inputSemanticCase{}
	for _, disabled := range disabledStates {
		for _, variant := range variants {
			for _, visible := range []bool{false, true} {
				info := clonePasswordProps(raw)
				info.Disabled = option.Some(disabled)
				info.Variant = config.Variant(variant)
				_, toggle, err := passwordOptions(info.VisibilityToggle)
				if err != nil {
					return nil, err
				}
				if toggle.Bind.IsSet() {
					toggle.Visible = option.Some(visible)
					toggle.Bind = state.Binding[bool]{}
					info.VisibilityToggle = toggle
				}
				provider, local := semantic.Slots{}, semantic.Slots{}
				if defaults.Resolve.IsSet() {
					registry := semanticstyles.Registry(ctx)
					if err := registry.Validate(defaults.Resolve, "InputPassword"); err != nil {
						return nil, err
					}
					provider, err = registry.Resolve(defaults.Resolve, semantic.Info{Props: clonePasswordProps(info)})
					if err != nil {
						return nil, err
					}
				}
				if raw.ResolveSemantic != nil {
					local = semantic.Clone(raw.ResolveSemantic(semantic.Info{Props: clonePasswordProps(info)}))
				}
				for _, layer := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: raw.ClassNames, Styles: raw.Styles}, local} {
					if err := semanticstyles.ValidateSlots(layer, parts...); err != nil {
						return nil, err
					}
				}
				inner := cloneProps(raw.Props)
				inner.ResolveSemantic = nil
				inner.Style = nil
				inner.Type = "password"
				if visible {
					inner.Type = "text"
				}
				inner.Variant = config.Variant(variant)
				inner.ClassNames = semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, raw.ClassNames, local.ClassNames)
				inner.Styles = semantic.Styles{}
				for _, part := range parts {
					layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
					if part == "root" {
						layers = append(layers, defaults.Style)
					}
					layers = append(layers, raw.Styles[part], local.Styles[part])
					if part == "root" {
						layers = append(layers, raw.Style)
					}
					inner.Styles[part] = semanticstyles.MergeStyle(layers...)
				}
				result = append(result, inputSemanticCase{disabled: disabled, key: passwordSemanticKey(disabled, variant, visible), props: inner})
			}
		}
	}
	return result, nil
}
func passwordTabIndex(v *passwordView) int {
	if v.Disabled {
		return -1
	}
	return v.Wire.TabIndex
}
func passwordLabel(v *passwordView) string {
	if v.Wire.Visible {
		return v.Wire.HideLabel
	}
	return v.Wire.ShowLabel
}
