package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
)

type ResetValues struct {
	Name    string `json:"name,omitempty"`
	Code    string `json:"code,omitempty"`
	Profile struct {
		City string `json:"city,omitempty"`
	} `json:"profile,omitempty"`
	Default  string                `json:"default,omitempty"`
	Flag     bool                  `json:"flag"`
	Slots    state.Sparse[*string] `json:"slots"`
	Retained string                `json:"retained,omitempty"`
	Literal  string                `json:"literal.key,omitempty"`
}

func ResetForm(validator form.ValidatorRef) Scenario {
	messageRef := message.NewRef("reset-field-message-holder")
	initial := ResetValues{Name: "初始名称", Code: "初始代码", Retained: "保留值", Literal: "初始字面键", Slots: state.NewSparse[*string](option.Value[*string]{}, option.Null[*string]())}
	initial.Profile.City = "初始城市"
	ref := form.NewRef("reset-form", option.Some(initial))
	local := func(id, text string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(text))
	}
	touched := state.New("reset-captured", false)
	return Scenario{ID: "form-reset-fields", Title: "局部重置与控件生命周期", Description: "按精确名称恢复 Form/Item 初值并清理对应字段状态。未选控件保持节点、焦点和消息；父路径只重置其值，未注册的父路径不冒充对子字段的显式重置。NoStyle 与字段插槽中的本地状态使用相同边界。", Wide: true, Content: config.Provider(config.Props{ID: "reset-theme"}, themePanel("reset-panel", "局部重置",
		themeButton("reset-default", "默认", config.SetTheme("reset-theme", theme.Config{})), themeButton("reset-dark", "暗色", config.SetTheme("reset-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("reset-compact", "紧凑", config.SetTheme("reset-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		form.New(form.Props[ResetValues]{Ref: ref, Layout: "vertical", Class: "demo-reset-form"},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称（含本地草稿与字段按钮）", HasFeedback: option.Some(true), Rules: []form.Rule{{Validator: validator}}},
				input.New(input.Props{ID: "reset-name", Suffix: input.New(input.Props{ID: "reset-local", Class: "demo-reset-local", DefaultValue: option.Some("本地初稿"), Attrs: templ.Attributes{"aria-label": "名称内的本地草稿"}})}),
				message.NewHolder(message.HolderProps{Ref: messageRef}), local("reset-child-message", "字段提示", messageRef.Success("局部字段提示"))),
			form.Item(form.ItemProps{Label: "NoStyle 代码"}, form.Item(form.ItemProps{Name: form.Path("code"), NoStyle: true}, input.New(input.Props{ID: "reset-code"}))),
			form.Item(form.ItemProps{Name: form.Path("profile", "city"), Label: "城市"}, input.New(input.Props{ID: "reset-city"})),
			form.Item(form.ItemProps{Name: form.Path("default"), Label: "Item 专属初值", InitialValue: option.Some[any]("Item 默认值")}, input.New(input.Props{ID: "reset-item-default"})),
			form.Item(form.ItemProps{Name: form.Path("flag"), Label: "显式 false"}, checkbox.New(checkbox.Props{ID: "reset-flag"}, antgo.Text("选中后局部恢复 false"))),
			form.Item(form.ItemProps{Name: form.Path("slots", 0), Label: "Sparse 初始空位"}, input.New(input.Props{ID: "reset-slot"})),
			form.Item(form.ItemProps{Name: form.Path("literal.key"), Label: "字面路径"}, input.New(input.Props{ID: "reset-literal"})),
			local("reset-name-only", "重置名称", ref.ResetFields([]form.NamePath{form.Path("name")})), local("reset-code-only", "重置 NoStyle", ref.ResetFields([]form.NamePath{form.Path("code")})),
			local("reset-parent", "重置 profile 值", ref.ResetFields([]form.NamePath{form.Path("profile")})), local("reset-city-only", "重置城市状态", ref.ResetFields([]form.NamePath{form.Path("profile", "city")})),
			local("reset-default-only", "重置 Item 初值", ref.ResetFields([]form.NamePath{form.Path("default")})), local("reset-flag-only", "重置 false", ref.ResetFields([]form.NamePath{form.Path("flag")})),
			local("reset-slot-only", "恢复 Sparse 空位", ref.ResetFields([]form.NamePath{form.Path("slots", 0)})), local("reset-empty", "空名称集", ref.ResetFields([]form.NamePath{})),
			local("reset-retained", "重置未注册保留值", ref.ResetFields([]form.NamePath{form.Path("retained")})), local("reset-all", "重置全部", ref.ResetFields(nil)),
			local("reset-metadata", "设置消息与 touched", ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"名称消息"}, Touched: option.Some(true), Validating: option.Some(false)}, form.FieldData{Name: form.Path("code"), Errors: []string{"代码消息"}, Touched: option.Some(true)}, form.FieldData{Name: form.Path("profile", "city"), Errors: []string{"城市消息"}, Touched: option.Some(true)})),
			local("reset-assign", "外部赋值", ref.SetFieldsValue(ResetValues{Name: "外部名称", Code: "外部代码", Default: "外部 Item", Retained: "外部保留值", Slots: initial.Slots, Literal: "外部字面键"})),
			local("reset-capture", "重置后捕获名称状态", ref.ResetFields([]form.NamePath{form.Path("name")}), form.Capture(ref.IsFieldTouched(form.Path("name")), touched)),
		),
		checkbox.New(checkbox.Props{ID: "reset-captured", Bind: state.Bind(touched), Disabled: option.Some(true)}, antgo.Text("捕获的名称 touched")),
		queryLine("完整 store", form.Watch(form.WatchProps[value.Value]{ID: "reset-values", Query: ref.GetFieldsValue(form.ValuesOptions{All: true}), Preserve: true, Format: "json"})),
		queryLine("名称 touched", form.Watch(form.WatchProps[bool]{ID: "reset-name-touched", Query: ref.IsFieldTouched(form.Path("name"))})),
		queryLine("城市 touched", form.Watch(form.WatchProps[bool]{ID: "reset-city-touched", Query: ref.IsFieldTouched(form.Path("profile", "city"))})),
		queryLine("Sparse 第 0 槽存在", form.Watch(form.WatchProps[value.Value]{ID: "reset-slot-present", Query: form.Select(ref.GetFieldsValue(form.ValuesOptions{All: true}), expr.Call("has", expr.Get(expr.Value(), expr.Literal("slots")), expr.Literal(0))), Preserve: true})),

		queryLine("字段消息", form.Watch(form.WatchProps[[]form.FieldErrors]{ID: "reset-errors", Query: ref.GetFieldsError(nil), Format: "json"})),
	))}
}
