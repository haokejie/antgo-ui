package colorpicker

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/collapse"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"strconv"
	"strings"
)

func (v view) childContext(ctx context.Context, part string, index int) context.Context {
	return context.WithValue(control.WithoutStatus(control.WithoutField(ctx)), roleKey{}, Role{Owner: v.ID, Part: part, Index: index})
}
func (v view) slider(kind string, values []float64, min, max float64, rail string, point *string) templ.Component {
	styles := semantic.Styles{"rail": {"background": rail}, "handle": {}}
	if point != nil {
		styles["handle"]["background"] = *point
	}
	p := slider.Props[[]float64]{RenderMode: rendering.Mode(v.RenderMode), ID: v.ID + "-" + kind, Class: v.Prefix + "-slider", Value: option.Some(values), Min: option.Some(min), Max: option.Some(max), Disabled: false, Track: option.Some(false), Range: slider.RangeConfig{Editable: kind == "gradient", MinCount: option.Some(2.0)}, Tooltip: &slider.TooltipConfig{Props: tooltip.Props{Open: option.Some(false)}}, Styles: styles, ClassNames: semantic.ClassNames{"rail": v.Prefix + "-slider-rail", "handle": v.Prefix + "-slider-handle"}}
	if kind == "gradient" {
		p.Class += " " + v.Prefix + "-gradient-slider"
	}
	return config.Provider(config.Props{Direction: config.LTR}, slider.New(p))
}
func sliderRail(s nativeSlider) string {
	out := "linear-gradient(90deg, "
	for i, stop := range s.Colors {
		if i > 0 {
			out += ", "
		}
		out += stop.Color + " " + strconv.FormatFloat(stop.Percent, 'f', -1, 64) + "%"
	}
	return out + ")"
}
func controls(v view, formats map[string]nativeInput, capture func(string, templ.Component) (templ.Component, error)) (map[string]templ.Component, error) {
	out := map[string]templ.Component{}
	for _, kind := range []string{"hex", "rgb", "hsb"} {
		format, ok := formats[kind]
		if !ok {
			return nil, fmt.Errorf("colorpicker: missing %s input preparation", kind)
		}
		var child templ.Component
		if kind == "hex" {
			text := ""
			if format.Hex != nil {
				text = *format.Hex
			}
			child = input.New(input.Props{ID: v.ID + "-hex", Value: option.Some(text), Prefix: content.Text("#"), Class: v.Prefix + "-hex-input", Size: "small"})
		} else {
			fields := []templ.Component{}
			for _, step := range format.Steppers {
				if strings.HasPrefix(step.Slot, "alpha:") {
					continue
				}
				value := step.Value
				p := inputnumber.Props[*float64]{ID: v.ID + "-" + step.Slot, Value: option.Some(&value), Min: step.Min, Max: step.Max, Class: v.Prefix + "-steppers " + v.Prefix + "-" + kind + "-input", Size: config.Small}
				if kind == "hsb" {
					p.Formatter = expr.Literal(step.Text)
				}
				fields = append(fields, inputnumber.New(p))
			}
			child = inputGroup(v.Prefix, kind, fields)
		}
		prepared, e := capture("input-"+kind, child)
		if e != nil {
			return nil, e
		}
		out["input-"+kind] = prepared
	}
	alphaInput := formats["hex"]
	for _, step := range alphaInput.Steppers {
		if !strings.HasPrefix(step.Slot, "alpha:") {
			continue
		}
		value := step.Value
		prepared, e := capture("input-alpha", inputnumber.New(inputnumber.Props[*float64]{ID: v.ID + "-alpha-input", Value: option.Some(&value), Min: step.Min, Max: step.Max, Class: v.Prefix + "-steppers " + v.Prefix + "-alpha-input", Size: config.Small, Formatter: expr.Literal(step.Text)}))
		if e != nil {
			return nil, e
		}
		out["input-alpha"] = prepared
	}
	options := []selectbox.Option{{Value: "hex", Label: content.Text("HEX")}, {Value: "hsb", Label: content.Text("HSB")}, {Value: "rgb", Label: content.Text("RGB")}}
	formatControl, e := capture("format", config.Provider(config.Props{PopupContainer: v.ID + "-format-root"}, selectbox.New(selectbox.Props[string]{RenderMode: rendering.Mode(v.RenderMode), ID: v.ID + "-format", Value: option.Some(v.UI.Panel.Input.Format), Options: options, Variant: config.Borderless, Size: config.Small, Class: v.Prefix + "-format-select", PopupMatchSelectWidth: 68, Placement: "bottomRight"})))
	if e != nil {
		return nil, e
	}
	out["format"] = formatControl
	modeOptions := []segmented.Option[string]{}
	for _, mode := range v.UI.ModeOptions {
		modeOptions = append(modeOptions, segmented.Option[string]{Value: mode.Value, Label: content.Text(mode.Label)})
	}
	if len(modeOptions) > 1 {
		prepared, e := capture("mode", segmented.New(segmented.Props[string]{ID: v.ID + "-mode", Options: modeOptions, Value: option.Some(v.UI.Mode), Size: config.Small}))
		if e != nil {
			return nil, e
		}
		out["mode"] = prepared
	}
	hue := v.UI.Panel.Hue
	child, e := capture("hue", v.slider("hue", []float64{hue.Value}, hue.Min, hue.Max, sliderRail(hue), hue.PointColor))
	if e != nil {
		return nil, e
	}
	out["hue"] = child
	if alpha := v.UI.Panel.Alpha; alpha != nil {
		child, e := capture("alpha", v.slider("alpha", []float64{alpha.Value}, alpha.Min, alpha.Max, sliderRail(*alpha), alpha.PointColor))
		if e != nil {
			return nil, e
		}
		out["alpha"] = child
	}
	gradient := v.UI.Panel.Gradient
	child, e = capture("gradient", v.slider("gradient", gradient.Values, 0, 100, gradient.Rail, nil))
	if e != nil {
		return nil, e
	}
	out["gradient"] = child
	return out, nil
}
func presetContent(ctx context.Context, p Props, v view, capture func(string, templ.Component) (templ.Component, error)) (templ.Component, error) {
	items := []collapse.Item{}
	active := []string{}
	for i, group := range p.Presets {
		if i >= len(v.UI.Panel.Presets) {
			return nil, fmt.Errorf("colorpicker: missing preset projection")
		}
		plan := v.UI.Panel.Presets[i]
		if plan.DefaultOpen {
			active = append(active, plan.Key)
		}
		ctx := context.WithValue(ctx, roleKey{}, Role{Owner: v.ID, Part: "preset-label", PresetKey: plan.Key, Index: i})
		label, e := capture("preset-label-"+strconv.Itoa(i), templ.ComponentFunc(func(_ context.Context, w io.Writer) error { return contents.Render(group.Label, nil).Render(ctx, w) }))
		if e != nil {
			return nil, e
		}
		colors := []presetBlock{}
		for index, color := range plan.Colors {
			class := v.Prefix + "-presets-color"
			if color.Checked {
				class += " " + v.Prefix + "-presets-color-checked"
			}
			if color.Bright {
				class += " " + v.Prefix + "-presets-color-bright"
			}
			colors = append(colors, presetBlock{CSS: color.CSS, Class: class, Group: i, Index: index})
		}
		items = append(items, collapse.Item{Key: key.String(plan.Key), Label: content.View(presetLabel(v.Prefix, label)), Body: content.View(presetItems(presetView{Owner: v.ID, Prefix: v.Prefix, Group: i, Colors: colors, Empty: v.EmptyPreset}))})
	}
	return presetsContainer(v.Prefix, collapse.New(collapse.Props{ID: v.ID + "-presets", Items: items, DefaultActiveKey: active, Ghost: true})), nil
}
