// Package switcher provides the Switch boolean input.
package switcher

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/schema/switcherstyles"
	"io"
	"maps"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Size string

const (
	Medium Size = "medium"
	// Middle is the deprecated SizeContext spelling of Medium.
	Middle Size = "middle"
	Small  Size = "small"
	// Default is the deprecated upstream spelling of Medium.
	Default Size = "default"
)

// Interaction is a serializable snapshot of the originating browser event.
// It cannot expose DOM event methods across the Go/browser boundary.
type Interaction struct {
	Type     string `json:"type"`
	Key      string `json:"key"`
	Button   int    `json:"button"`
	AltKey   bool   `json:"altKey"`
	CtrlKey  bool   `json:"ctrlKey"`
	MetaKey  bool   `json:"metaKey"`
	ShiftKey bool   `json:"shiftKey"`
	TargetID string `json:"targetID"`
}
type Change struct {
	Checked bool        `json:"checked"`
	Event   Interaction `json:"event"`
}
type Props struct {
	Events                             event.DOMEvents
	ID, Class, RootClass, PrefixCls    string
	Key                                key.Value
	Ref                                Ref
	Attrs                              templ.Attributes
	Checked, DefaultChecked            option.Value[bool]
	Value, DefaultValue                option.Value[bool]
	Bind                               state.Binding[bool]
	Disabled                           option.Value[bool]
	DisabledWhen                       state.Condition
	Loading, AutoFocus                 bool
	Size                               Size
	CheckedChildren, UncheckedChildren templ.Component
	ClassNames                         semantic.ClassNames
	Styles                             semantic.Styles
	Style                              semantic.Style
	ResolveSemantic                    semantic.Resolver
	OnChange, OnClick                  event.Binding[Change]
}
type view struct {
	Hash                                                     string
	CSSVar                                                   string
	Props                                                    Props
	RootID, Prefix, Direction, Lang, Theme, StateKey, Config string
	Attrs, FieldRoot                                         templ.Attributes
	Checked, Disabled                                        bool
	Semantics                                                protocol.SemanticState
	CheckedContent, UncheckedContent                         templ.Component
}

func semanticKey(checked, disabled bool) string { return fmt.Sprintf("%t-%t", checked, disabled) }
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		if len(children) > 0 {
			return fmt.Errorf("switcher: use CheckedChildren and UncheckedChildren slots")
		}
		props := props
		if err := render.Attributes(props.Attrs, "id", "class", "type", "role", "disabled", "aria-checked", "autofocus", "style"); err != nil {
			return err
		}
		for _, value := range []option.Value[bool]{props.Checked, props.Value, props.DefaultChecked, props.DefaultValue, props.Disabled} {
			if value.IsNull() {
				return fmt.Errorf("switcher: boolean props cannot be null")
			}
		}
		if props.Size != "" && props.Size != Small && props.Size != Medium && props.Size != Middle && props.Size != Default {
			return fmt.Errorf("switcher: invalid size %q", props.Size)
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "switch", props.PrefixCls)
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
		if props.Ref.id != "" {
			if props.ID != "" && props.ID != props.Ref.id {
				return fmt.Errorf("switcher: ID and Ref disagree")
			}
			props.ID = props.Ref.id
		}
		props.ID, err = control.FieldID(ctx, props.ID)
		if err != nil {
			return err
		}
		stateKey := render.StateKey(props.ID, props.Key)
		id, err := scope.InstanceID(ctx, props.ID, "switch", props.Key)
		if err != nil {
			return err
		}
		checkedProp, defaultProp := props.Checked, props.DefaultChecked
		if !checkedProp.IsSet() {
			checkedProp = props.Value
		}
		if !defaultProp.IsSet() {
			defaultProp = props.DefaultValue
		}
		// Controlled aliases win over defaults; binding/Form ownership remains exclusive.
		if checkedProp.IsSet() && !props.Bind.IsSet() {
			defaultProp = option.Value[bool]{}
		}
		checked, controlled, binding, err := control.Resolve(ctx, checkedProp, defaultProp, props.Bind, false)
		if err != nil {
			return err
		}
		condition, conditionalDisabled, err := control.Condition(ctx, props.DisabledWhen)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, props.OnClick)
		if err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		baseDisabled := props.Disabled.Or(settings.ComponentDisabled) || props.Loading
		actualDisabled := baseDisabled || conditionalDisabled
		size := props.Size
		if size == "" {
			size = Size(settings.ComponentSize)
		}
		defaults := settings.Switch
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		states := []protocol.SemanticState{}
		type resolvedPair struct{ provider, local semantic.Slots }
		semanticCache := map[string]resolvedPair{}
		for _, stateChecked := range []bool{false, true} {
			for _, disabled := range []bool{false, true} {

				info := props
				info.Size = size
				info.Disabled = option.Some(baseDisabled || condition != nil && disabled)
				semanticChecked := false
				if binding != nil {
					info.Checked = option.Some(stateChecked)
					semanticChecked = stateChecked
				}
				cacheKey := semanticKey(semanticChecked, info.Disabled.Or(false))
				resolved, exists := semanticCache[cacheKey]
				if !exists {
					if defaults.Resolve.IsSet() {
						resolved.provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneSemanticProps(info)})
						if err != nil {
							return err
						}
						if err = semanticstyles.ValidateSlots(resolved.provider, "root", "content", "indicator"); err != nil {
							return err
						}
					}
					if props.ResolveSemantic != nil {
						resolved.local = semantic.Clone(props.ResolveSemantic(semantic.Info{Props: cloneSemanticProps(info)}))
						if err = semanticstyles.ValidateSlots(resolved.local, "root", "content", "indicator"); err != nil {
							return err
						}
					}
					semanticCache[cacheKey] = resolved
				}
				classes := semanticstyles.MergeClasses(defaults.ClassNames, resolved.provider.ClassNames, props.ClassNames, resolved.local.ClassNames)
				styles := semantic.Styles{}
				for _, part := range []string{"root", "content", "indicator"} {
					styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], resolved.provider.Styles[part], props.Styles[part], resolved.local.Styles[part])
				}
				// Ordinary root style has the same final precedence as the upstream component.
				styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], resolved.provider.Styles["root"], defaults.Style, props.Styles["root"], resolved.local.Styles["root"], props.Style)
				// Reject unknown parts instead of silently dropping them.
				for _, source := range []semantic.Styles{defaults.Styles, resolved.provider.Styles, props.Styles, resolved.local.Styles} {
					for part, style := range source {
						if part != "root" && part != "content" && part != "indicator" {
							styles[part] = style
						}
					}
				}
				states = append(states, protocol.SemanticState{Key: semanticKey(stateChecked, disabled), ClassNames: classes, Styles: semanticstyles.EncodeStyles(styles)})
			}
		}
		if err := semanticstyles.Validate(states, "root", "content", "indicator"); err != nil {
			return err
		}
		css, err := semanticstyles.CSS(id, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		descriptor := protocol.SwitchConfig{Checked: checked, Controlled: controlled, Binding: binding, Disabled: baseDisabled, DisabledWhen: condition, Loading: props.Loading, OnChange: change, OnClick: click, Semantics: states, Events: listeners, AutoFocus: props.AutoFocus}
		if props.Size == Default {
			current, err := configuration.CurrentSettings(ctx)
			if err != nil {
				return err
			}
			strict := current.Warning == nil || current.Warning.Strict == nil || *current.Warning.Strict
			descriptor.Warnings = devwarning.Add(ctx, "Switch", "deprecated", "`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead.", strict)
		}
		encoded, err := protocol.Marshal("SwitchConfig", descriptor)
		if err != nil {
			return err
		}
		selected := states[0]
		for _, state := range states {
			if state.Key == semanticKey(checked, actualDisabled) {
				selected = state
			}
		}
		attrs := templ.Attributes{}
		for k, v := range props.Attrs {
			attrs[k] = v
		}
		for k, v := range control.FieldAttrs(ctx, attrs) {
			attrs[k] = v
		}
		props.Class = strings.TrimSpace(defaults.Class + " " + props.Class)
		props.Size = size
		fieldRoot := control.FieldRoot(ctx)
		ctx = control.WithoutStatus(control.WithoutField(ctx))
		checkedContent := props.CheckedChildren
		if checkedContent == nil {
			checkedContent = render.Group()
		}
		uncheckedContent := props.UncheckedChildren
		if uncheckedContent == nil {
			uncheckedContent = render.Group()
		}
		scope.Require("switcher")
		hash, err := switcherstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return template(view{Hash: hash, CSSVar: settings.CSSVar.Key, Props: props, RootID: id, Prefix: prefix, Direction: string(settings.Direction), Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Theme: theme, StateKey: stateKey, Config: string(encoded), Attrs: attrs, FieldRoot: fieldRoot, Checked: checked, Disabled: actualDisabled, Semantics: selected, CheckedContent: checkedContent, UncheckedContent: uncheckedContent}).Render(ctx, w)
	})
}

// Every resolver sees an independent snapshot of the same component declaration.
func cloneSemanticProps(props Props) Props {
	props.Attrs = maps.Clone(props.Attrs)
	props.Events = append(event.DOMEvents{}, props.Events...)
	cloned := semantic.Clone(semantic.Slots{ClassNames: props.ClassNames, Styles: props.Styles})
	props.ClassNames = cloned.ClassNames
	props.Styles = cloned.Styles
	props.Style = semanticstyles.MergeStyle(props.Style)
	return props
}

func (v view) rootClasses() string {
	return templ.Classes(v.Prefix, v.Props.Class, v.Props.RootClass, v.Semantics.ClassNames["root"], templ.KV(v.Prefix+"-checked", v.Checked), templ.KV(v.Prefix+"-disabled", v.Disabled), templ.KV(v.Prefix+"-loading", v.Props.Loading), templ.KV(v.Prefix+"-small", v.Props.Size == Small), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl")).String()
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return switcherstyles.Sheet.Styles(prefixes...)
}
