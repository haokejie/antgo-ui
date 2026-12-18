package floatbutton

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/layoutfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/floatbuttonstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
)

var groupParts = []string{"root", "list", "item", "itemIcon", "itemContent", "trigger", "triggerIcon", "triggerContent"}

func groupSemantic(ctx context.Context, p GroupProps, defaults *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneGroup(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneGroup(p)}))
	}
	for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slot, groupParts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)}
	for _, part := range groupParts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		state.Styles = append(state.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, groupParts...)
}

type groupView struct {
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, Classes, CallerClass, TriggerID, ButtonPrefix, TriggerPrefix, Alternate string
	Open, Menu, AlternateIcon                                                                                                  bool
	List, Trigger                                                                                                              templ.Component
	OtherIcon                                                                                                                  content.Node
	Semantics                                                                                                                  protocol.SemanticState
}

func Group(props GroupProps, children ...templ.Component) templ.Component {
	frozen := cloneGroup(props)
	children = slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneGroup(frozen)
		if err := validateProps(p.Props); err != nil {
			return err
		}
		dynamic := p.Bind.IsSet() || p.OpenWhen.IsSet()
		if p.Open.IsNull() || (dynamic && p.Open.IsSet()) || (p.Bind.IsSet() && p.OpenWhen.IsSet()) {
			return fmt.Errorf("floatbutton: Group Open, OpenWhen and Bind are mutually exclusive and cannot be null")
		}
		if p.Trigger != "" && p.Trigger != ClickTrigger && p.Trigger != HoverTrigger {
			return fmt.Errorf("floatbutton: invalid Group trigger")
		}
		if err := p.CloseIcon.Validate(); err != nil {
			return err
		}
		if p.Type == "" {
			p.Type = Default
		}
		if p.Shape == "" {
			p.Shape = Circle
		}
		if p.Placement != Top && p.Placement != Bottom && p.Placement != Left && p.Placement != Right {
			p.Placement = Top
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := &semantic.Config{}
		closeIcon := p.CloseIcon
		if settings.FloatButtonGroup != nil {
			defaults = &settings.FloatButtonGroup.Semantic
			if closeIcon.IsNullish() {
				closeIcon = settings.FloatButtonGroup.CloseIcon
			}
		}
		if closeIcon.IsNullish() {
			closeIcon = content.View(icons.Builtin("close", nil))
		}
		if dynamic && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("floatbutton: Group Bind and OpenWhen cannot execute Go semantic callbacks; use Open with a Go Region")
		}
		openWhen, open, err := control.Condition(ctx, p.OpenWhen)
		if err != nil {
			return err
		}
		open = p.Open.Or(open)
		var binding *protocol.ValueBinding
		if p.Bind.IsSet() {
			raw, value, err := p.Bind.Source(ctx)
			if err != nil {
				return err
			}
			parsed, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if err != nil {
				return err
			}
			binding = &parsed
			if err = control.ValidateBooleanBinding(ctx, binding, "floatbutton"); err != nil {
				return err
			}
			open = value
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		semanticProps := cloneGroup(p)
		semanticProps.Disabled = option.Some(disabled)
		state, err := groupSemantic(ctx, semanticProps, defaults)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "float-btn", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("floatbutton: Group ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, "floatgroup", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		menu := p.Trigger != ""
		individual := p.Shape == Circle
		change, err := control.Event(ctx, p.OnOpenChange)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		controlled := p.Open.IsSet() || dynamic
		if !menu && controlled {
			warnings = devwarning.Add(ctx, "FloatButton.Group", "usage", "`open` need to be used together with `trigger`", true)
		}
		triggerID := ""
		if menu {
			triggerID = id + "-trigger"
		}
		wire := protocol.FloatGroupConfig{Prefix: prefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, Shape: string(p.Shape), Type: string(p.Type), Placement: string(p.Placement), Trigger: string(p.Trigger), Disabled: disabled, Controlled: controlled, Open: open, OpenWhen: openWhen, Binding: binding, OnOpenChange: change, OnClick: click, Semantics: []protocol.SemanticState{state}, Warnings: warnings, TriggerID: stringPointer(triggerID)}
		encoded, err := protocol.Marshal("FloatGroupConfig", wire)
		if err != nil {
			return err
		}
		rootState := protocol.SemanticState{Key: "static", ClassNames: map[string]string{"root": state.ClassNames["root"]}, Styles: []protocol.SemanticStyle{partStyle(state.Styles, "root")}}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{rootState}, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		// Let Compact collect the templ slot separately. An absent slot is a
		// no-op component and must not displace the last explicit button.
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		listID := id + "-list"
		vertical := p.Placement == Top || p.Placement == Bottom
		listClass := templ.Classes(prefix+"-group-list", state.ClassNames["list"]).String()
		var list templ.Component
		if individual {
			list = flex.New(flex.Props{ID: listID, Class: listClass, Vertical: option.Some(vertical)}, children...)
		} else {
			list = space.Compact(space.CompactProps{ID: listID, Class: listClass, Vertical: option.Some(vertical)}, children...)
		}
		listPlan := partStyle(state.Styles, "list")
		listPlan.Part = "root"
		listBase := listClass
		if individual && settings.Flex != nil {
			listBase = templ.Classes(listBase, settings.Flex.Class).String()
		}
		listBody := list
		list = templ.ComponentFunc(func(call context.Context, out io.Writer) error {
			if menu && !open {
				defer scope.DeferStyles()()
			}
			call = withGroup(templ.WithChildren(call, slot), childFrame(p.Shape, individual, state, false))
			return listBody.Render(layoutfamily.With(call, layoutfamily.Frame{OrderedStyles: []protocol.SemanticStyle{listPlan}, Attributes: templ.Attributes{"data-antgo-float-list-base": listBase}}), out)
		})
		v := groupView{ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), Classes: templ.Classes(prefix+"-group", defaults.Class, state.ClassNames["root"], p.Class, p.RootClass, templ.KV(prefix+"-group-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-group-individual", individual), templ.KV(prefix+"-group-menu-mode", menu), templ.KV(prefix+"-group-"+string(p.Placement), menu)).String(), Menu: menu, Open: open, List: list, TriggerID: triggerID, Semantics: state}
		v.CallerClass = templ.Classes(defaults.Class, p.Class, p.RootClass, state.ClassNames["root"]).String()
		if menu {
			triggerProps := cloneProps(p.Props)
			triggerProps.ID = triggerID
			triggerProps.Ref = Ref{}
			triggerProps.Key = key.Value{}
			triggerProps.Class = prefix + "-group-trigger"
			triggerProps.RootClass = ""
			triggerProps.PrefixCls = ""
			triggerProps.Style = nil
			triggerProps.ClassNames = nil
			triggerProps.Styles = nil
			triggerProps.ResolveSemantic = nil
			triggerProps.OnClick = event.Binding[Click]{}
			triggerProps.Disabled = option.Some(disabled)
			closed := p.Icon
			if !closed.IsSet() {
				closed = content.View(icons.Builtin("file-text", nil))
			}
			triggerProps.Icon = closed
			v.OtherIcon = closeIcon
			v.Alternate = "open"
			if open {
				triggerProps.Icon = closeIcon
				v.OtherIcon = closed
				v.Alternate = "closed"
			}
			otherProps := triggerProps
			otherProps.Icon = v.OtherIcon
			v.OtherIcon = mergedIcon(otherProps)
			v.AlternateIcon = v.OtherIcon.Truthy()
			v.ButtonPrefix, err = config.Prefix(ctx, "btn", "")
			if err != nil {
				return err
			}
			v.TriggerPrefix, err = config.Prefix(ctx, "float-btn", "")
			if err != nil {
				return err
			}
			buttonBody := newButton(triggerProps, buttonControl{TriggerOwner: id})
			v.Trigger = templ.ComponentFunc(func(call context.Context, out io.Writer) error {
				return buttonBody.Render(withGroup(call, childFrame(p.Shape, true, state, true)), out)
			})
		}
		scope.Require("floatbutton")
		if err = groupTemplate(v).Render(ctx, w); err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" {
			return scope.RegisterSharedStyle(floatbuttonstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), floatbuttonstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls))
		}
		return nil
	})
}

func (v groupView) otherIcon() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		defer scope.DeferStyles()()
		return alternateIconTemplate(v).Render(ctx, w)
	})
}
