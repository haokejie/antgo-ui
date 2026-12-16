package floatbutton

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
)

type backTopView struct {
	ID, Theme, StateKey, Config string
	Visible                     bool
	Button                      templ.Component
}

func finiteOption(name string, v option.Value[float64]) error {
	if v.IsNull() {
		return fmt.Errorf("floatbutton: %s cannot be null", name)
	}
	if n, ok := v.Get(); ok && (math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991) {
		return fmt.Errorf("floatbutton: %s must be finite and safe", name)
	}
	return nil
}

func BackTop(props BackTopProps, _ ...templ.Component) templ.Component {
	frozen := props
	frozen.Props = cloneProps(props.Props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := frozen
		p.Props = cloneProps(frozen.Props)
		if err := validateProps(p.Props); err != nil {
			return err
		}
		if err := finiteOption("VisibilityHeight", p.VisibilityHeight); err != nil {
			return err
		}
		if err := finiteOption("Duration", p.Duration); err != nil {
			return err
		}
		if p.ShowProgress && p.ResolveSemantic != nil {
			return fmt.Errorf("floatbutton: BackTop progress cannot execute a continuous Go semantic callback; use static styles or a Go Region")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "float-btn", p.PrefixCls)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("floatbutton: BackTop ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		ownerName := ""
		if p.ID != "" {
			ownerName = p.ID + "-backtop"
		}
		owner, err := scope.InstanceID(ctx, ownerName, "floatbacktop", p.Key)
		if err != nil {
			return err
		}
		buttonID := p.ID
		if buttonID == "" {
			buttonID = owner + "-button"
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
		target, err := configuration.EncodeScrollTarget(p.Target)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		progressName := "--" + settings.PrefixCls + "-float-btn-progress"
		_, hasProgress := p.Style[progressName]
		wire := protocol.FloatBackTopConfig{Prefix: prefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: resolved.Effective.ZeroRuntime.Or(false), VisibilityHeight: p.VisibilityHeight.Or(400), Duration: p.Duration.Or(450), Target: target, ShowProgress: p.ShowProgress, OwnProgress: !hasProgress, ButtonID: buttonID, OnClick: click}
		encoded, err := protocol.Marshal("FloatBackTopConfig", wire)
		if err != nil {
			return err
		}
		icon := p.Icon
		if icon.IsNullish() && settings.FloatButton != nil {
			icon = settings.FloatButton.BackTopIcon
		}
		if icon.IsNullish() {
			icon = content.View(icons.Builtin("vertical-align-top", nil))
		}
		buttonProps := cloneProps(p.Props)
		buttonProps.ID = buttonID
		buttonProps.Ref = Ref{}
		buttonProps.Key = key.Value{}
		buttonProps.Target = ""
		buttonProps.Icon = icon
		buttonProps.OnClick = event.Binding[Click]{}
		if p.ShowProgress {
			buttonProps.Class = templ.Classes(buttonProps.Class, prefix+"-progress").String()
			buttonProps.Style = semanticstyles.MergeStyle(semantic.Style{progressName: "0turn"}, buttonProps.Style)
		}
		visible := wire.VisibilityHeight == 0
		buttonBody := newButton(buttonProps, buttonControl{BackTopOwner: owner})
		prepared := templ.ComponentFunc(func(call context.Context, out io.Writer) error {
			if !visible {
				defer scope.DeferStyles()()
			}
			return buttonBody.Render(call, out)
		})
		scope.Require("floatbutton")
		return backTopTemplate(backTopView{ID: owner, Theme: themeID, StateKey: render.StateKey(ownerName, p.Key), Config: string(encoded), Visible: visible, Button: prepared}).Render(ctx, w)
	})
}
