package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"

	"github.com/a-h/templ"
)

const ColorPickerExample = `blue, err := colorpicker.Parse("#1677ff")
if err != nil { return err }
accent := state.New("accent-color", blue)
colorpicker.New(colorpicker.Props{
    ID: "accent", Bind: state.Bind(accent), ShowText: true,
    Mode: []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode},
    AllowClear: true,
})
// Color 保留单色、渐变及透明状态；ToCSS()/ToRGB() 等方法返回 (value,error)。
// 连续依赖颜色的 Go TextRender 使用显式 NewRenderer；静态 PanelRender 可直接组合 Go 内容。`

type colorpickerFormValues struct {
	Accent colorpicker.Color `json:"accent"`
}

func colorpickerDemoColors() (map[string]colorpicker.Color, error) {
	colors := make(map[string]colorpicker.Color)
	for name, text := range map[string]string{"blue": "#1677ff", "red": "#ff4d4f", "green": "#52c41a", "alpha": "rgba(22,119,255,0.6)"} {
		color, err := colorpicker.Parse(text)
		if err != nil {
			return nil, err
		}
		colors[name] = color
	}
	gradient, err := colorpicker.Gradient([]colorpicker.Stop{{Color: colors["blue"], Percent: 0}, {Color: colors["red"], Percent: 100}})
	if err != nil {
		return nil, err
	}
	colors["gradient"] = gradient
	return colors, nil
}

func colorpickerDemoPresets(colors map[string]colorpicker.Color) []colorpicker.Preset {
	return []colorpicker.Preset{{Key: "brand", Label: content.Text("Brand"), Colors: []colorpicker.Color{colors["blue"], colors["red"], colors["green"]}, DefaultOpen: option.Some(true)}, {Key: "gradient", Label: content.Text("Gradient"), Colors: []colorpicker.Color{colors["gradient"]}, DefaultOpen: option.Some(false)}}
}

func colorpickerGoPanel(ctx context.Context, origin content.Node, _ colorpicker.PanelParts) (content.Node, error) {
	owner := colorpicker.ContentRole(ctx).Owner
	if owner == "" {
		return content.Node{}, fmt.Errorf("colorpicker demo: missing panel owner")
	}
	id := owner + "-panel-note"
	return content.View(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "12px", "max-width": "100%", "min-width": "0"}}, origin.Component(), input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Panel seed"), Attrs: templ.Attributes{"aria-label": "Color panel draft"}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}))), nil
}

func colorpickerGoText(_ context.Context, color colorpicker.Color) (content.Node, error) {
	text, err := color.ToHexString()
	if err != nil {
		return content.Node{}, err
	}
	return content.Text("Go: " + text), nil
}

func ColorPickerScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	colors, err := colorpickerDemoColors()
	if err != nil {
		return nil, err
	}
	makeProps := func(name string) colorpicker.Props {
		id := "colorpicker-normal-" + name
		return colorpicker.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(colors["blue"]), ShowText: true, RootClass: id + "-owner", Style: semantic.Style{"max-width": "100%"}}
	}
	basic, small, disabled := makeProps("basic"), makeProps("small"), makeProps("disabled")
	small.Size, disabled.Disabled = config.Small, option.Some(true)
	channels := makeProps("channels")
	channels.DefaultValue, channels.DefaultFormat, channels.AllowClear = option.Some(colors["alpha"]), option.Some(colorpicker.FormatRGB), true
	presets := makeProps("presets")
	presets.Mode, presets.Presets = []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode}, colorpickerDemoPresets(colors)
	gradient := makeProps("gradient")
	gradient.DefaultValue = option.Value[colorpicker.Color]{}
	gradient.Bind, gradient.Mode = state.Bind(state.New("colorpicker-normal-gradient-model", colors["gradient"])), []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode}
	gradientResult := state.New("colorpicker-normal-gradient-summary", "渐变：蓝色 → 红色")
	gradientChanged, err := event.NewEndpoint[colorpicker.Change]("/events/colorpicker/normal/gradient", func(_ context.Context, data colorpicker.Change) (event.Result, error) {
		css, err := data.Value.ToCSS()
		if err != nil {
			return event.Result{}, err
		}
		if css != data.CSS {
			return event.Result{}, fmt.Errorf("colorpicker demo: typed CSS differs")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(gradientResult, css))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(gradientChanged.Path(), app.EventHandler(gradientChanged))
	gradient.OnChange = gradientChanged.Binding()
	gradientContent := datepickerNormalColumn(colorpicker.New(gradient), input.New(input.Props{ID: "colorpicker-normal-gradient-result", Bind: state.Bind(gradientResult), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Gradient CSS"}, Style: semantic.Style{"width": "100%"}}))

	formRef := form.NewRef("colorpicker-normal-form", option.Some(colorpickerFormValues{Accent: colors["blue"]}))
	finish, err := event.NewEndpoint[form.Submit[colorpickerFormValues]]("/actions/colorpicker/normal/finish", func(_ context.Context, data form.Submit[colorpickerFormValues]) (event.Result, error) {
		css, err := data.Values.Accent.ToCSS()
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("colorpicker-normal-form-result", element.New("output", element.Props{ID: "colorpicker-normal-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("已提交："+css)))}}, nil
	}, event.WithRegions("colorpicker-normal-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := makeProps("form-field")
	field.DefaultValue, field.Presets, field.AllowClear = option.Value[colorpicker.Color]{}, colorpickerDemoPresets(colors)[:1], true
	formContent := datepickerNormalColumn(form.New(form.Props[colorpickerFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("accent"), Label: "主题色", Rules: []form.Rule{{Required: option.Some(true), Message: "请选择主题色"}}}, colorpicker.New(field)), button.New(button.Props{ID: "colorpicker-normal-form-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交颜色"))), antgo.Region("colorpicker-normal-form-result", antgo.Text("尚未提交")))

	custom := makeProps("content")
	custom.DefaultValue, custom.Bind, custom.TextRender, custom.PanelRender, custom.Presets = option.Value[colorpicker.Color]{}, state.Bind(state.New("colorpicker-normal-content-model", colors["blue"])), colorpickerGoText, colorpickerGoPanel, colorpickerDemoPresets(colors)[:1]
	renderer, err := colorpicker.NewRenderer("/actions/colorpicker/normal/render", custom, colorpicker.RendererConfig{Version: "colorpicker-normal@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "colorpicker-normal-revision"}, antgo.Text("内容版本："+revision)), renderer.ColorPicker())
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/colorpicker/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("colorpicker-normal-content-region", body("1"))}}, nil
	}, event.WithRegions("colorpicker-normal-content-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/colorpicker/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("colorpicker-normal-content-region", element.New("span", element.Props{ID: "colorpicker-normal-removed"}, antgo.Text("颜色组件已移除")))}}, nil
	}, event.WithRegions("colorpicker-normal-content-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	customContent := datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "colorpicker-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份颜色内容")), button.New(button.Props{ID: "colorpicker-normal-remove", OnClick: remove.Binding()}, antgo.Text("移除颜色组件"))), antgo.Region("colorpicker-normal-content-region", body("0")))
	return []Scenario{
		{ID: "colorpicker-basic", Title: "基本颜色、尺寸与禁用", Description: "点击色块打开颜色面板。小尺寸和禁用状态沿用局部配置；触发器本身是真实色块，不增加隐藏输入框。", Content: element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "16px", "max-width": "100%"}}, colorpicker.New(basic), colorpicker.New(small), colorpicker.New(disabled))},
		{ID: "colorpicker-channels", Title: "格式、透明度与清空", Description: "切换 HEX、RGB、HSB 格式，直接输入通道或拖动透明度滑块。清空后保留颜色的透明状态。", Content: colorpicker.New(channels)},
		{ID: "colorpicker-presets", Title: "单色和渐变预设", Description: "Brand 提供常用颜色，展开 Gradient 可选择渐变预设；预设由真实 Collapse 分组。", Content: colorpicker.New(presets)},
		{ID: "colorpicker-gradient", Title: "渐变色与模型绑定", Description: "调整色标位置、添加或删除色标，或切换单色模式；变化写入同一 Color 模型并经 typed Go 回调输出 CSS。", Wide: true, Content: gradientContent},
		{ID: "colorpicker-form", Title: "表单中的 typed Color", Description: "从预设选择主题色后提交，Go Form 接收完整 Color 值，不把渐变或透明状态降成字符串。", Content: formContent},
		{ID: "colorpicker-content", Title: "Go 内容、显式 Renderer 与 Region", Description: "Go TextRender 随实际颜色通过 HTTP 更新；PanelRender 组合真实调色面板和 Input。关闭重开及同身份 Region 刷新可继续编辑明确 key 的草稿，移除时释放组件。", Wide: true, Content: customContent},
	}, nil
}
