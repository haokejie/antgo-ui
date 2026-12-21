package colorpicker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/colorpickerstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"strconv"
	"strings"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("colorpicker-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		if e := render.Attributes(p.Attrs, "id", "class", "style"); e != nil {
			return e
		}
		for _, bad := range []bool{p.Disabled.IsNull(), p.Open.IsNull(), p.Format.IsNull(), p.DefaultFormat.IsNull(), p.Arrow.IsNull(), p.PointAtCenter.IsNull(), p.AutoAdjustOverflow.IsNull(), p.DestroyOnHidden.IsNull(), p.DestroyTooltipOnHide.IsNull()} {
			if bad {
				return fmt.Errorf("colorpicker: non-color options cannot be null")
			}
		}
		if p.TextRender != nil && p.renderer == nil {
			return fmt.Errorf("colorpicker: TextRender requires NewRenderer")
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		stable := p.ID
		p.ID, e = control.FieldID(ctx, p.ID)
		if e != nil {
			return e
		}
		id := scope.Identity(ctx, p.ID, "colorpicker", p.Key)
		if e = scope.ClaimID(id + "-root"); e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "color-picker", p.PrefixCls)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		value, controlled, binding, e := control.Resolve(ctx, colorOption(p.Value), colorOption(p.DefaultValue), p.Bind, Undefined())
		if e != nil {
			return e
		}
		open, openControlled, openBinding, e := control.Resolve(control.WithoutField(ctx), p.Open, option.Value[bool]{}, p.BindOpen, false)
		if e != nil {
			return e
		}
		defaults := settings.ColorPicker
		if defaults == nil {
			defaults = &config.ColorPickerConfig{}
		}
		for _, f := range []option.Value[Format]{p.Format, p.DefaultFormat} {
			if v, ok := f.Get(); ok && v != FormatHex && v != FormatRGB && v != FormatHSB {
				return fmt.Errorf("colorpicker: invalid format %q", v)
			}
		}
		if p.Format.IsSet() && p.DefaultFormat.IsSet() {
			return fmt.Errorf("colorpicker: Format and DefaultFormat are mutually exclusive")
		}
		mode, e := modes(p.Mode)
		if e != nil {
			return e
		}
		states, legacy, e := semanticStates(ctx, p, &defaults.Config)
		if e != nil {
			return e
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		condition, initialOff, e := control.Condition(ctx, p.DisabledWhen)
		if e != nil {
			return e
		}
		size := p.Size
		if size == "" {
			size = settings.ComponentSize
		}
		if size == "medium" {
			size = config.Middle
		}
		if size != "" && size != config.Small && size != config.Middle && size != config.Large {
			return fmt.Errorf("colorpicker: invalid size")
		}
		resolved, e := configuration.CurrentStyle(ctx)
		if e != nil {
			return e
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		consumer, e := configuration.TokenConsumer(ctx, "ColorPicker")
		if e != nil {
			return e
		}
		scope.Require("colorpicker")
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RequireSharedStyle(colorpickerstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return colorpickerstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); e != nil {
				return e
			}
		}
		valueWire, e := encoded(value)
		if e != nil {
			return e
		}
		defaultValue := Undefined()
		if p.DefaultValue.IsNull() {
			defaultValue = Null()
		} else if v, ok := p.DefaultValue.Get(); ok {
			defaultValue = v
		}
		defaultWire, e := encoded(defaultValue)
		if e != nil {
			return e
		}
		formatWire := protocol.ComputedValue{Kind: "undefined"}
		if f, ok := p.Format.Get(); ok {
			formatWire, e = computed(f)
			if e != nil {
				return e
			}
		}
		defaultFormatWire := protocol.ComputedValue{Kind: "undefined"}
		if f, ok := p.DefaultFormat.Get(); ok {
			defaultFormatWire, e = computed(f)
			if e != nil {
				return e
			}
		}
		background, ok := resolved.Token["colorBgElevated"].(string)
		if !ok {
			return fmt.Errorf("colorpicker: missing colorBgElevated token")
		}
		language, ok := settings.Locale.Data()["ColorPicker"].(map[string]any)
		if !ok {
			return fmt.Errorf("colorpicker: missing ColorPicker locale")
		}
		wire := map[string]any{"prefix": prefix, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "callerClass": strings.TrimSpace(p.Class), "rootClass": p.RootClass, "value": valueWire, "defaultValue": defaultWire, "valueCodec": map[string]any{"kind": "value"}, "controlled": controlled, "format": formatWire, "defaultFormat": defaultFormatWire, "formatControlled": p.Format.IsSet(), "mode": mode, "open": open, "openControlled": openControlled, "allowClear": p.AllowClear, "disabled": disabled, "disabledAlpha": p.DisabledAlpha, "destroyOnHidden": p.DestroyOnHidden.Or(p.DestroyTooltipOnHide.Or(false)), "disabledFormat": p.DisabledFormat, "showText": p.ShowText || p.TextRender != nil, "size": size, "rtl": settings.Direction == config.RTL, "zeroRuntime": zero, "semantics": states, "popoverId": id + "-popover", "triggerId": id, "background": background, "locale": language}
		if legacy {
			strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
			if warnings := devwarning.Add(ctx, "ColorPicker", "deprecated", "`styles.popupOverlayInner` is deprecated. Please use `styles.popup.container` instead.", strict); len(warnings) != 0 {
				wire["warnings"] = warnings
			}
		}
		if condition != nil {
			wire["disabledWhen"] = condition
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if openBinding != nil {
			wire["openBinding"] = openBinding
		}
		if e = bindings(ctx, p, wire); e != nil {
			return e
		}
		if p.Presets != nil {
			groups := []map[string]any{}
			for i, group := range p.Presets {
				if group.DefaultOpen.IsNull() {
					return fmt.Errorf("colorpicker: preset DefaultOpen cannot be null")
				}
				key := group.Key
				if key == nil {
					key = i
				}
				switch key.(type) {
				case string, int, int64, float64, json.Number:
				default:
					return fmt.Errorf("colorpicker: preset key requires string or number")
				}
				colors := []protocol.ComputedValue{}
				for _, c := range group.Colors {
					wire, e := encoded(c)
					if e != nil {
						return e
					}
					colors = append(colors, wire)
				}
				item := map[string]any{"key": key, "colors": colors, "labelSource": "preset-label-" + strconv.Itoa(i)}
				if open, ok := group.DefaultOpen.Get(); ok {
					item["defaultOpen"] = open
				}
				groups = append(groups, item)
			}
			wire["presets"] = groups
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
			if p.renderer.request != nil {
				raw, e := p.renderer.request.State.JSON()
				if e != nil {
					return e
				}
				wire["renderState"] = raw
				raw, e = p.renderer.request.RenderContext.JSON()
				if e != nil {
					return e
				}
				wire["renderContext"] = raw
			}
		}
		simple := p.renderer == nil && p.TextRender == nil && p.PanelRender == nil && p.Presets == nil && p.RenderTrigger == nil && (len(mode) == 0 || len(mode) == 1 && mode[0] == "single")
		renderMode, e := render.ResolveMode(p.RenderMode, settings.RenderMode, render.BrowserIf(simple))
		if e != nil {
			return fmt.Errorf("colorpicker: %w (custom Go content, presets and gradient modes require Server)", e)
		}
		var initial initialView
		if renderMode == rendering.Browser {
			initial = browserControls(p, states, open, disabled || initialOff)
		} else if e = evaluation.Call(evaluation.ForRender(ctx), "prepare", map[string]any{"config": wire, "disabled": disabled || initialOff}, &initial); e != nil {
			return e
		}
		raw, e := json.Marshal(wire)
		if e != nil {
			return e
		}
		if _, e = protocol.Decode[protocol.ColorPickerConfig]("ColorPickerConfig", raw); e != nil {
			return e
		}
		emptyPreset, e := settings.Locale.Text("ColorPicker", "presetEmpty")
		if e != nil {
			return e
		}
		state := initial.Semantic
		v := view{RenderMode: string(renderMode), ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Config: string(raw), StateKey: render.StateKey(stable, p.Key), State: state, States: states, UI: initial.UI, ShowText: p.ShowText || p.TextRender != nil, CustomText: p.TextRender != nil, RTL: settings.Direction == config.RTL, Consumer: consumer, Rendered: p.renderer != nil && p.renderer.request != nil, TriggerID: id, PopupID: id + "-popover", Field: control.FieldRoot(ctx), Attrs: p.Attrs, EmptyPreset: emptyPreset}
		if renderMode == rendering.Server {
			v.TriggerGradient, e = initial.UI.EncodedColor.IsGradient()
			if e != nil {
				return e
			}
		}
		capture := func(name string, child templ.Component) (templ.Component, error) {
			var b bytes.Buffer
			if e := child.Render(v.childContext(ctx, name, 0), &b); e != nil {
				return nil, e
			}
			out := rawComponent(b.String())
			v.Sources = append(v.Sources, sourceView{Name: name, Content: out})
			return out, nil
		}
		bank, e := controls(v, initial.Formats, capture)
		if e != nil {
			return e
		}
		pv := pickerView{Owner: id, Prefix: prefix, UI: initial.UI, ModeControl: bank["mode"], FormatControl: bank["format"], Hue: bank["hue"], Alpha: bank["alpha"], Gradient: bank["gradient"], Input: inputContainer(v, bank["input-"+initial.UI.Panel.Input.Field], bank["input-alpha"])}
		picker := pickerTemplate(pv)
		presets := templ.Component(nil)
		if p.Presets != nil {
			presets, e = presetContent(v.childContext(ctx, "presets", 0), p, v, capture)
			if e != nil {
				return e
			}
		}
		panelContent := innerContent(v, picker, presets, divider.New(divider.Props{}))
		panel := panelOuter(v, panelContent)
		if p.PanelRender != nil {
			node, e := p.PanelRender(v.childContext(ctx, "panel", 0), content.View(panelContent), PanelParts{Picker: content.View(picker), Presets: content.View(presets)})
			if e != nil {
				return e
			}
			panel = panelOuter(v, contents.Render(node, nil))
		}
		panel, e = capture("panel", panel)
		if e != nil {
			return e
		}
		v.Panel = panel
		if p.TextRender != nil {
			node, e := p.TextRender(v.childContext(ctx, "text", 0), initial.UI.EncodedColor)
			if e != nil {
				return e
			}
			v.Text, e = capture("text", contents.Render(node, nil))
			if e != nil {
				return e
			}
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id+"-root"), id+"-root", initial.StyleCSS); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id+"-root")+"-motion-colorpicker", id+"-root:motion:colorpicker", initial.GeometryCSS); e != nil {
			return e
		}
		arrow := p.Arrow
		if !arrow.IsSet() {
			arrow = defaults.Arrow
		}
		center := p.PointAtCenter
		if !center.IsSet() {
			center = defaults.PointAtCenter
		}
		arrow = option.Some(arrow.Or(true))
		center = option.Some(center.Or(false))
		pp := popover.Props{ID: v.PopupID, TriggerID: v.TriggerID, Content: content.View(panel), Disabled: option.Some(false), Open: option.Some(initial.UI.Open), Trigger: []string{"click"}, Placement: popover.BottomLeft, Arrow: arrow, PointAtCenter: center, AutoAdjustOverflow: option.Some(p.AutoAdjustOverflow.Or(true)), DestroyOnHidden: option.Some(p.DestroyOnHidden.Or(p.DestroyTooltipOnHide.Or(false))), PopupContainer: p.PopupContainer, RootClass: p.RootClass, ClassNames: semantic.ClassNames{"root": templ.Classes(prefix, p.RootClass, v.CSSVar, prefix+"-css-var", templ.KV(prefix+"-rtl", v.RTL)).String()}}
		if p.Trigger != "" {
			if p.Trigger != "click" && p.Trigger != "hover" {
				return fmt.Errorf("colorpicker: invalid trigger")
			}
			pp.Trigger = []string{p.Trigger}
		}
		if p.Placement != "" {
			pp.Placement = p.Placement
		}
		if p.RenderTrigger != nil {
			pp.RenderTrigger = func(attrs templ.Attributes, child templ.Component) templ.Component {
				for name, value := range v.Field {
					attrs[name] = value
				}
				return p.RenderTrigger(attrs, child)
			}
		} else {
			pp.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
				for name, value := range v.Field {
					attrs[name] = value
				}
				classes := []string{prefix + "-trigger"}
				attrs["data-antgo-prefix"] = prefix
				attrs["data-antgo-colorpicker-provider-class"] = defaults.Class
				if status := control.CurrentStatus(ctx); status != nil {
					attrs["data-antgo-status-owner"] = status.ID
					attrs["data-antgo-field-status"] = status.Initial
					attrs["data-antgo-has-feedback"] = "false"
					if status.Initial != "" {
						classes = append(classes, prefix+"-status-"+status.Initial)
					}
				}
				attrs["class"] = templ.Classes(classes, templ.KV(prefix+"-sm", size == config.Small), templ.KV(prefix+"-lg", size == config.Large), defaults.Class, p.RootClass, v.CSSVar, prefix+"-css-var", templ.KV(prefix+"-rtl", v.RTL), p.Class, hash, state.ClassNames["root"], templ.KV(prefix+"-trigger-active", initial.UI.Open), templ.KV(prefix+"-trigger-disabled", disabled || initialOff)).String()
				for name, value := range p.Attrs {
					attrs[name] = value
				}
				for name, value := range control.FieldAttrs(ctx, p.Attrs) {
					attrs[name] = value
				}
				v.Attrs = attrs
				return triggerTemplate(v)
			}
		}
		v.Popover = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return popover.New(pp).Render(control.WithoutField(ctx), w)
		})
		return componentTemplate(v).Render(ctx, w)
	})
}
