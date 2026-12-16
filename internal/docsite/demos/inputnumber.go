package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const InputNumberExample = `initial := 3.0
number := state.New("quantity", &initial)
inputnumber.New(inputnumber.Props[*float64]{
    ID: "quantity-input", Bind: state.Bind(number),
    Min: 0, Max: 10, Step: 0.1,
})`

func InputNumberScenarios() []Scenario {
	number := func(value float64) *float64 { return &value }
	text := func(value string) *string { return &value }
	initial := 3.0
	quantity := state.New("inputnumber-quantity", &initial)
	ref := inputnumber.NewRef("inputnumber-normal-ref")
	return []Scenario{
		{ID: "inputnumber-basic", Title: "基本输入", Description: "使用方向键或步进按钮调整数值，也可直接输入并清空。模型保留空值。", Content: inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-basic", Bind: state.Bind(quantity), Min: 0, Max: 10, Step: 0.1})},
		{ID: "inputnumber-precision", Title: "高精度小数", Description: "stringMode 使用十进制字符串，逐位保留精度。步长为 0.0000000000000001。", Content: inputnumber.New(inputnumber.Props[*string]{ID: "inputnumber-normal-precision", StringMode: true, DefaultValue: option.Some(text("1.0000000000000001")), Step: "0.0000000000000001", Style: semantic.Style{"width": "260px"}})},
		{ID: "inputnumber-spinner", Title: "横向步进", Description: "spinner 模式使用真实的加减按钮，达到最小或最大值时停止步进。", Content: inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-spinner", Mode: inputnumber.Spinner, DefaultValue: option.Some(number(3)), Min: 0, Max: 9})},
		{ID: "inputnumber-variants", Title: "外观与状态", Description: "四种外观共用数值行为；禁用、只读和状态提示可分别设置。", Content: antgo.Group(
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-outlined", Variant: config.Outlined, DefaultValue: option.Some(number(2)), Style: semantic.Style{"margin-inline-end": "12px", "margin-block-end": "12px"}}),
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-filled", Variant: config.Filled, DefaultValue: option.Some(number(2)), Style: semantic.Style{"margin-inline-end": "12px", "margin-block-end": "12px"}}),
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-underlined", Variant: config.Underlined, DefaultValue: option.Some(number(2)), Style: semantic.Style{"margin-inline-end": "12px", "margin-block-end": "12px"}}),
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-borderless", Variant: config.Borderless, DefaultValue: option.Some(number(2)), Style: semantic.Style{"margin-inline-end": "12px", "margin-block-end": "12px"}}),
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-disabled", Disabled: option.Some(true), DefaultValue: option.Some(number(4)), Style: semantic.Style{"margin-inline-end": "12px", "margin-block-end": "12px"}}),
			inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-normal-readonly", ReadOnly: true, DefaultValue: option.Some(number(4)), Style: semantic.Style{"margin-block-end": "12px"}}),
		)},
		{ID: "inputnumber-content", Title: "前后内容与焦点", Description: "前后内容使用真实 Go 节点；Ref 的选区和焦点落在实际输入框上。", Content: antgo.Group(
			inputnumber.New(inputnumber.Props[*float64]{Ref: ref, DefaultValue: option.Some(number(12.5)), Prefix: content.Text("¥"), Suffix: content.Text("元"), Style: semantic.Style{"width": "180px", "margin-inline-end": "12px", "margin-block-end": "12px"}}),
			button.New(button.Props{ID: "inputnumber-normal-focus", OnClick: event.Do[button.Click](ref.Focus(inputnumber.FocusOptions{Cursor: "all", PreventScroll: true}))}, antgo.Text("全选数值")),
		)},
	}
}
