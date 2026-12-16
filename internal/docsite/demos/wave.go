package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/wave"
	"time"
)

// The expressions run in the actual capture-triggered RAF, using its current
// GlobalToken, target geometry and native event snapshot.
func WaveEffect(loop bool) *wave.Effect {
	return &wave.Effect{Layers: []wave.Layer{{Class: "wave-pulse", Style: semantic.Style{"border": "2px solid", "background": "transparent", "pointer-events": "none"}, Styles: map[string]expr.Expression{"border-color": wave.Token("colorPrimary"), "width": wave.Pixels(wave.Node("width")), "transform-origin": expr.Call("concat", wave.Pixels(expr.Call("subtract", wave.Event("clientX"), expr.Get(wave.Node("rect"), expr.Literal("left")))), expr.Literal(" "), wave.Pixels(expr.Call("subtract", wave.Event("clientY"), expr.Get(wave.Node("rect"), expr.Literal("top")))))}, Duration: 1800 * time.Millisecond, Easing: "ease-out", Loop: loop, Keyframes: []wave.Keyframe{{Offset: 0, Style: semantic.Style{"opacity": "0.9", "transform": "scale(1)"}}, {Offset: 1, Style: semantic.Style{"opacity": "0", "transform": "scale(1.8)"}}}}}}
}
func WaveRegion(mode string, dom event.Binding[event.DOMEvent]) templ.Component {
	return antgo.Group(
		switcher.New(switcher.Props{ID: "wave-region-control", Disabled: option.Some(mode == "disabled"), Attrs: templ.Attributes{"aria-label": "区域 Wave 开关", "title": mode}, Events: event.DOMEvents{{Type: "antgo:wave", Binding: dom}}}),
		checkbox.Group(checkbox.GroupProps[string]{ID: "wave-region-group", Options: []checkbox.GroupOption[string]{{ID: "wave-option-a", Value: "a", Label: antgo.Text("选项 A")}, {ID: "wave-option-b", Value: "b", Label: antgo.Text("选项 B")}}}),
	)
}
func WaveDemos(dom event.Binding[event.DOMEvent], update event.Binding[input.Change]) []Scenario {
	listeners := event.DOMEvents{{Type: "antgo:wave", Binding: dom}}
	toggle := state.New("wave-control-disabled", false)
	effect := wave.Config{ShowEffect: WaveEffect(false)}
	controls := []templ.Component{
		themeButton("wave-default", "默认波纹", wave.Set("wave-lab", wave.Config{})),
		themeButton("wave-custom", "自定义效果", wave.Set("wave-lab", effect)),
		themeButton("wave-none", "空效果", wave.Set("wave-lab", wave.Config{ShowEffect: &wave.Effect{}})),
		themeButton("wave-disabled", "关闭 Wave", wave.Set("wave-lab", wave.Config{Disabled: true})),
		themeButton("wave-loop", "循环效果", wave.Set("wave-lab", wave.Config{ShowEffect: WaveEffect(true)})),
		themeButton("wave-theme", "动态主题", config.SetTheme("wave-lab", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}, Token: theme.Token{"colorPrimary": "#7b2cbf", "fontSize": 19}, Components: map[string]theme.Component{"Switch": {Token: theme.Token{"trackHeight": 40}}}})),
		button.New(button.Props{ID: "wave-toggle-control", OnClick: event.Do[button.Click](state.Toggle(toggle))}, antgo.Text("切换控件禁用")),
		switcher.New(switcher.Props{ID: "wave-control", Bind: state.Bind(toggle), DisabledWhen: state.Truth(toggle), Events: listeners, Attrs: templ.Attributes{"aria-label": "自禁用 Wave 开关"}}),
		switcher.New(switcher.Props{ID: "wave-target-control", CheckedChildren: waveTarget(), UncheckedChildren: waveTarget(), Events: listeners, Attrs: templ.Attributes{"aria-label": "指定目标 Wave 开关"}}),
		button.New(button.Props{ID: "wave-button", Type: button.Primary}, antgo.Text("Button")),
		button.New(button.Props{ID: "wave-button-text", Type: button.Text}, antgo.Text("Text 无波纹")),
		checkbox.New(checkbox.Props{ID: "wave-checkbox"}, antgo.Text("Checkbox")),
		input.New(input.Props{ID: "wave-region-update", OnChange: update, Attrs: templ.Attributes{"aria-label": "更新 Wave 区域：normal、disabled"}}),
		antgo.Region("wave-editor", WaveRegion("normal", dom)),
	}
	first := Scenario{ID: "wave-demo", Title: "全局 Wave 与实时效果", Description: "自定义效果完全替换默认波纹。颜色、几何和指针位置在触发帧求值；切换主题后使用当前 token。空效果不绘制，关闭 Wave 只阻止新效果，循环效果在组件卸载时释放。Button、Checkbox 与 Switch 复用同一配置。", Wide: true, Content: config.Provider(config.Props{ID: "wave-lab", PrefixCls: "demo", Wave: &effect}, themePanel("wave-panel", "Wave", controls...))}
	var matrix []templ.Component
	for _, trigger := range []wave.Trigger{wave.Click, wave.MouseDown, wave.MouseUp, wave.PointerDown, wave.PointerUp} {
		id := "wave-trigger-" + string(trigger)
		matrix = append(matrix, config.Provider(config.Props{ID: id + "-scope", Wave: &wave.Config{TriggerType: trigger, ShowEffect: WaveEffect(false)}}, switcher.New(switcher.Props{ID: id, Events: listeners, Attrs: templ.Attributes{"aria-label": string(trigger)}, CheckedChildren: antgo.Text(string(trigger)), UncheckedChildren: antgo.Text(string(trigger))})))
	}
	matrix = append(matrix, config.Provider(config.Props{ID: "wave-parent", Wave: &wave.Config{Disabled: true, TriggerType: wave.PointerDown, ShowEffect: WaveEffect(false)}},
		config.Provider(config.Props{ID: "wave-inherited"}, switcher.New(switcher.Props{ID: "wave-inherit-control", Attrs: templ.Attributes{"aria-label": "继承关闭"}})),
		config.Provider(config.Props{ID: "wave-empty", Wave: &wave.Config{}}, switcher.New(switcher.Props{ID: "wave-empty-control", Attrs: templ.Attributes{"aria-label": "空配置重置"}})),
		config.Provider(config.Props{ID: "wave-partial", Wave: &wave.Config{TriggerType: wave.MouseUp}}, switcher.New(switcher.Props{ID: "wave-partial-control", Attrs: templ.Attributes{"aria-label": "局部对象整体替换"}})),
	))
	return []Scenario{first, {ID: "wave-triggers-demo", Title: "触发与配置继承", Description: "五种原生事件均在 capture 阶段排队，同帧只保留最后一次触发。省略 Wave 继承父对象；空对象或只指定 TriggerType 均整体替换父配置。", Wide: true, Content: config.Provider(config.Props{ID: "wave-triggers"}, themePanel("wave-trigger-panel", "触发类型", matrix...))}}
}
