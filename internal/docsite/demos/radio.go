package demos

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
)

func radioRow(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "demo-radio-row"}, antgo.Group(nodes...))
}
func radioPtr[T any](v T) *T { return &v }
func radioOptions(id string) []radio.GroupOption[string] {
	return []radio.GroupOption[string]{{ID: id + "-a", Value: "a", Label: antgo.Text("选项 A")}, {ID: id + "-b", Value: "b", Label: antgo.Text("选项 B")}, {ID: id + "-c", Value: "c", Label: antgo.Text("选项 C"), Disabled: option.Some(true)}}
}
func demoScalar(kind string, raw string) value.Value {
	var v value.Value
	s := `{"kind":"` + kind + `","scalar":` + raw + `}`
	if kind == "number" {
		s = `{"kind":"number","number":"` + raw + `"}`
	}
	if err := json.Unmarshal([]byte(s), &v); err != nil {
		panic(err)
	}
	return v
}
func radioSemanticDefinition() semantic.Definition {
	return semantic.Definition{Name: "go:radio-provider@1", Component: "Radio", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(radio.Props)
		selected := "off"
		if p.Checked.Or(false) {
			selected = "on"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "radio-provider-" + selected, "icon": "radio-provider-icon"}, Styles: semantic.Styles{"label": {"font-weight": "600"}}}
	}}
}

type RadioFormValues struct {
	Choice  *string `json:"choice"`
	Boolean *bool   `json:"boolean"`
	Agree   bool    `json:"agree"`
}

func RadioRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("区域已卸载")
	}
	opts := radioOptions("radio-region")
	if mode == "reorder" {
		opts[0], opts[1] = opts[1], opts[0]
	}
	if mode == "type-number" {
		return radioRow(radio.Group(radio.GroupProps[int]{ID: "radio-region-group", Key: key.String("group"), DefaultValue: option.Some(radioPtr(1)), Options: []radio.GroupOption[int]{{ID: "radio-region-a", Value: 1, Label: antgo.Text("数字 1")}, {ID: "radio-region-b", Value: 2, Label: antgo.Text("数字 2")}}}), input.New(input.Props{ID: "radio-region-draft", Key: key.String("draft"), DefaultValue: option.Some("区域草稿"), Attrs: templ.Attributes{"aria-label": "Radio 区域草稿"}}))
	}
	p := radio.GroupProps[string]{ID: "radio-region-group", Key: key.String("group"), Options: opts, DefaultValue: option.Some(radioPtr("a"))}
	if mode == "controlled-a" {
		p.Value = option.Some(radioPtr("a"))
	}
	if mode == "controlled-b" {
		p.Value = option.Some(radioPtr("b"))
	}
	if mode == "bad" {
		p.Style = semantic.Style{"color": "red;display:none"}
	}
	if mode == "reset" {
		p.Options[0].AutoFocus = true
	}
	node := radioRow(radio.Group(p), radio.New(radio.Props{ID: "radio-region-single", Key: key.String("single")}, antgo.Text("区域单项")), input.New(input.Props{ID: "radio-region-draft", Key: key.String("draft"), DefaultValue: option.Some("区域草稿"), Attrs: templ.Attributes{"aria-label": "Radio 区域草稿"}}))
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("radio: late demo render failure") }))
	}
	return node
}
func Radios(single event.Binding[radio.Change], group event.Binding[radio.GroupChange[string]], member event.Binding[radio.ChoiceChange[string]], region event.Binding[input.Change]) []Scenario {
	checked := state.New("radio-bound-checked", false)
	selected := state.New[*string]("radio-bound-value", nil)
	cancelReply := state.New("radio-cancel-reply", "等待")
	ref := radio.NewRef("radio-ref")
	registry, err := SwitchSemanticRegistry()
	if err != nil {
		panic(err)
	}
	providerRef, err := registry.Ref("go:radio-provider@1")
	if err != nil {
		panic(err)
	}
	sizes := []templ.Component{}
	for _, s := range []config.Size{config.Small, config.Medium, config.Large} {
		sizes = append(sizes, radio.Group(radio.GroupProps[string]{ID: "radio-size-" + string(s), Size: s, OptionType: radio.ButtonOption, Options: radioOptions("radio-size-" + string(s)), DefaultValue: option.Some(radioPtr("a"))}))
	}
	optionCallbacks := radioOptions("radio-options")
	for i := range optionCallbacks {
		optionCallbacks[i].OnChange = member
	}
	formRef := form.NewRef("radio-form", option.Some(RadioFormValues{}))
	return []Scenario{
		{ID: "radio-basic-demo", Title: "普通单项与默认选中", Description: "原生 input 负责互斥和键盘。DefaultChecked 影响内部状态；外层 wrapper 的 checked 类沿原生契约保留原声明。", Content: radioRow(radio.New(radio.Props{ID: "radio-uncontrolled", Value: option.Some[any]("single"), OnChange: single}, antgo.Text("单项")), radio.New(radio.Props{ID: "radio-default", Name: option.Some("radio-default-name"), DefaultChecked: option.Some(true)}, antgo.Text("默认选中")), radio.New(radio.Props{ID: "radio-disabled", Disabled: option.Some(true)}, antgo.Text("禁用")))},
		{ID: "radio-controlled-demo", Title: "模型与静态受控", Description: "Bind 复用同一 bool 模型。静态 Checked=false 接收选择提议后保持原值。", Content: radioRow(radio.New(radio.Props{ID: "radio-bound", Bind: state.Bind(checked), Value: option.Some[any]("bound"), OnChange: single}, antgo.Text("模型控制")), radio.New(radio.Props{ID: "radio-controlled", Checked: option.Some(false), Value: option.Some[any]("fixed"), OnChange: single}, antgo.Text("静态未选中")), input.New(input.Props{ID: "radio-single-reply", ReadOnly: true, Bind: state.Bind(state.New("radio-single-reply", "等待选择")), Attrs: templ.Attributes{"aria-label": "Radio 单项响应"}}))},
		{ID: "radio-group-demo", Title: "Group 与真实 HTTP 回调", Description: "字符串模型为可空 *string，nil 表示未选择。每次真正的组值变化只发布一次回调。", Content: radioRow(radio.Group(radio.GroupProps[string]{ID: "radio-group", Bind: state.Bind(selected), Options: radioOptions("radio-group"), OnChange: group}), input.New(input.Props{ID: "radio-group-reply", ReadOnly: true, Bind: state.Bind(state.New("radio-group-reply", "等待组选择")), Attrs: templ.Attributes{"aria-label": "Radio 组响应"}}))},
		{ID: "radio-button-demo", Title: "按钮与三种尺寸", Description: "按钮复用同一个 Radio；Group 的 optionType 优先于 Radio.Button 的局部形态。尺寸只影响 Group 按钮。", Content: radioRow(sizes...)},
		{ID: "radio-layout-demo", Title: "实色、纵向与 block", Description: "纵向布局支持直角衔接，block 充满容器；方向与逻辑圆角沿当前 Provider。", Content: radioRow(radio.Group(radio.GroupProps[string]{ID: "radio-solid", OptionType: radio.ButtonOption, ButtonStyle: radio.Solid, Block: true, Style: semantic.Style{"width": "100%"}, Options: radioOptions("radio-solid"), DefaultValue: option.Some(radioPtr("b"))}), radio.Group(radio.GroupProps[string]{ID: "radio-vertical", OptionType: radio.ButtonOption, Orientation: radio.Vertical, Options: radioOptions("radio-vertical"), DefaultValue: option.Some(radioPtr("a"))}), radio.Group(radio.GroupProps[string]{ID: "radio-orientation", Orientation: radio.Horizontal, Vertical: true}, radio.Button(radio.Props{ID: "radio-context-button", Value: option.Some[any]("a")}, antgo.Text("按钮子项"))))},
		{ID: "radio-options-demo", Title: "Options 与子项", Description: "非空 Options 遮蔽 children，空 Options 保留 children。成员先回调，Group 仅在值变化时回调。", Content: radioRow(radio.Group(radio.GroupProps[string]{ID: "radio-options", Options: optionCallbacks, OnChange: group}, antgo.Text("这段被 Options 遮蔽")), radio.Group(radio.GroupProps[string]{ID: "radio-empty-options", Options: []radio.GroupOption[string]{}}, radio.Choice(radio.GroupOption[string]{ID: "radio-child-choice", Value: "child", Label: antgo.Text("来自 children")})), input.New(input.Props{ID: "radio-member-reply", ReadOnly: true, Bind: state.Bind(state.New("radio-member-reply", "等待成员选择")), Attrs: templ.Attributes{"aria-label": "Radio 成员响应"}}))},
		{ID: "radio-values-demo", Title: "值类型严格区分", Description: "number 1、string 1 和 boolean false 分别比较，重复等值选项保留各自原生节点。", Content: radio.Group(radio.GroupProps[value.Value]{ID: "radio-values", Options: []radio.GroupOption[value.Value]{{ID: "radio-number", Value: demoScalar("number", "1"), Label: antgo.Text("数字 1")}, {ID: "radio-string", Value: demoScalar("string", `"1"`), Label: antgo.Text("字符串 1")}, {ID: "radio-false", Value: demoScalar("boolean", "false"), Label: antgo.Text("布尔 false")}}})},
		{ID: "radio-provider-demo", Title: "Provider 与禁用优先级", Description: "Provider.Radio 仅供成员消费，空配置整体替换。显式子项 Disabled=false 可解除 Group 禁用；Options 的 false 不能解除。", Content: config.Provider(config.Props{Radio: &semantic.Config{Class: "radio-provider-class", Resolve: providerRef}}, radioRow(radio.Group(radio.GroupProps[string]{ID: "radio-provider-group", Disabled: option.Some(true)}, radio.New(radio.Props{ID: "radio-child-enabled", Value: option.Some[any]("a"), Disabled: option.Some(false)}, antgo.Text("显式解除禁用")), radio.Button(radio.Props{ID: "radio-child-disabled", Value: option.Some[any]("b")}, antgo.Text("继承禁用"))), radio.Group(radio.GroupProps[string]{ID: "radio-provider-options", Disabled: option.Some(true), Options: []radio.GroupOption[string]{{ID: "radio-option-disabled", Value: "a", Disabled: option.Some(false), Label: antgo.Text("Options 仍禁用")}}}), config.Provider(config.Props{Radio: &semantic.Config{}}, radio.New(radio.Props{ID: "radio-provider-reset"}, antgo.Text("空配置重置")))))},
		{ID: "radio-ref-demo", Title: "Ref、焦点与内容", Description: "Focus / Blur 作用实际 input；NativeElementID 指内部 span。标签内容支持 Go / templ、0 和显式空片段。", Content: radioRow(radio.New(radio.Props{Ref: ref, Label: content.Number(0)}), button.New(button.Props{ID: "radio-ref-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦")), button.New(button.Props{ID: "radio-ref-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移除焦点")))},
		{ID: "radio-native-form-demo", Title: "普通 HTML 表单与同名输入", Description: "普通 form.reset 只重置浏览器 input，不改组件内部 class 或模型；跨 owner 同 name 仍沿浏览器互斥。", Content: element.HTML("form")(templ.Attributes{"id": "radio-native-form"}, radioRow(radio.Group(radio.GroupProps[string]{ID: "radio-native-group", Name: option.Some("radio-native-shared"), DefaultValue: option.Some(radioPtr("a")), Options: radioOptions("radio-native"), OnChange: group}), radio.New(radio.Props{ID: "radio-native-peer", Name: option.Some("radio-native-shared"), Value: option.Some[any]("peer")}, antgo.Text("同名独立项")), button.New(button.Props{ID: "radio-native-reset", HTMLType: "reset"}, antgo.Text("浏览器重置"))))},

		{ID: "radio-tracker-demo", Title: "同名恢复与取消默认行为", Description: "保留组件内部状态与 DOM checked 的区别；重复等值选项重选不发布 Synthetic change。", Wide: true, Content: radioRow(
			radio.New(radio.Props{ID: "radio-tracker-a", Name: option.Some("radio-tracker-name"), DefaultChecked: option.Some(true), OnChange: single}, antgo.Text("同名 A")),
			radio.New(radio.Props{ID: "radio-tracker-b", Name: option.Some("radio-tracker-name"), OnChange: single}, antgo.Text("同名 B")),
			radio.Group(radio.GroupProps[string]{ID: "radio-duplicate", DefaultValue: option.Some(radioPtr("a")), OnChange: group, Options: []radio.GroupOption[string]{{ID: "radio-duplicate-a", Value: "a", Label: antgo.Text("重复 A"), OnChange: member}, {ID: "radio-duplicate-b", Value: "a", Label: antgo.Text("重复 B"), OnChange: member}}}),
			radio.New(radio.Props{ID: "radio-cancel", OnChange: single, Events: event.DOMEvents{{Type: "click", PreventDefault: true, Binding: event.Do[event.DOMEvent](state.Set(cancelReply, "已取消默认行为"))}}}, antgo.Text("取消点击默认行为")),
			input.New(input.Props{ID: "radio-cancel-reply", ReadOnly: true, Bind: state.Bind(cancelReply), Attrs: templ.Attributes{"aria-label": "同步取消结果"}}))},
		{ID: "radio-form-demo", Title: "Form 字段与重置", Description: "*string / *bool Group 和 bool 单项复用同一个 Form store；校验、初值和重置不建立第二份字段值。", Wide: true, Content: form.New(form.Props[RadioFormValues]{ID: "radio-form", Ref: formRef, Layout: "vertical"}, form.Item(form.ItemProps{Name: form.Path("choice"), Label: "选择", Rules: []form.Rule{form.Required("请选择一项")}}, radio.Group(radio.GroupProps[string]{ID: "radio-form-choice", Options: radioOptions("radio-form-choice")})), form.Item(form.ItemProps{Name: form.Path("boolean"), Label: "布尔选择"}, radio.Group(radio.GroupProps[bool]{ID: "radio-form-boolean", Options: []radio.GroupOption[bool]{{ID: "radio-form-true", Value: true, Label: antgo.Text("是")}, {ID: "radio-form-false", Value: false, Label: antgo.Text("否")}}})), form.Item(form.ItemProps{Name: form.Path("agree"), Label: "确认"}, radio.New(radio.Props{ID: "radio-form-agree"}, antgo.Text("已确认"))), button.New(button.Props{ID: "radio-form-reset", OnClick: event.Do[button.Click](formRef.Reset())}, antgo.Text("重置字段")), button.New(button.Props{ID: "radio-form-submit", HTMLType: "submit"}, antgo.Text("校验")))},
		{ID: "radio-region-demo", Title: "Region 身份与回滚", Description: "same / reorder 保留组选择、单项状态和草稿；reset 重新创建；bad / late 保留原区域。", Wide: true, Content: radioRow(input.New(input.Props{ID: "radio-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Radio 区域模式"}}), antgo.Region("radio-region-target", RadioRegion("same")))},
		{ID: "radio-theme-demo", Title: "动态主题", Description: "真实切换默认、暗色、紧凑和组件 token，保留原节点和选择。", Wide: true, Content: config.Provider(config.Props{ID: "radio-theme-scope", Theme: &theme.Config{}}, themePanel("radio-theme-panel", "Radio · 主题", themeButton("radio-theme-default", "默认", config.SetTheme("radio-theme-scope", theme.Config{})), themeButton("radio-theme-dark", "暗色", config.SetTheme("radio-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("radio-theme-compact", "紧凑", config.SetTheme("radio-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("radio-theme-token", "组件 token", config.SetTheme("radio-theme-scope", theme.Config{Components: map[string]theme.Component{"Radio": {Token: theme.Token{"radioSize": 20, "dotSize": 10, "buttonPaddingInline": 22}}}})), radio.Group(radio.GroupProps[string]{ID: "radio-theme-group", Options: radioOptions("radio-theme"), DefaultValue: option.Some(radioPtr("a"))}), radio.Group(radio.GroupProps[string]{ID: "radio-theme-buttons", OptionType: radio.ButtonOption, ButtonStyle: radio.Solid, Options: radioOptions("radio-theme-button"), DefaultValue: option.Some(radioPtr("b"))})))},
	}
}

func RadioPrefixAudit(prefix, ant string) templ.Component {
	return config.Provider(config.Props{PrefixCls: ant}, radioRow(radio.New(radio.Props{ID: "radio-prefix", PrefixCls: prefix}, antgo.Text("前缀")), radio.Group(radio.GroupProps[string]{ID: "radio-prefix-group", PrefixCls: prefix, OptionType: radio.ButtonOption, Options: radioOptions("radio-prefix-option")})))
}
