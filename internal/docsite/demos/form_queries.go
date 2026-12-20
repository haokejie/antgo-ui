package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
)

type QueryValues struct {
	Name     string `json:"name,omitempty"`
	Retained string `json:"retained,omitempty"`
	Profile  struct {
		City string `json:"city,omitempty"`
	} `json:"profile,omitempty"`
}

func QueriesForm(change event.Binding[value.Value], update event.Binding[button.Click], validator form.ValidatorRef) Scenario {
	return Scenario{ID: "form-queries", Title: "实例查询与本地 watch", Description: "watch 在浏览器内读取同一 Form 模型，保留未注册值需显式 Preserve。查询可捕获到类型化输出模型；selector 用同步表达式投影，OnChange 显式调用 Go 端点。", Wide: true, Content: config.Provider(config.Props{ID: "query-theme"}, themePanel("query-panel", "查询与监听",
		themeButton("query-default", "默认", config.SetTheme("query-theme", theme.Config{})), themeButton("query-dark", "暗色", config.SetTheme("query-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("query-compact", "紧凑", config.SetTheme("query-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		button.New(button.Props{ID: "query-region", OnClick: update}, antgo.Text("重新渲染表单")),
		antgo.Region("query-editor", QueriesBody(change, validator)),
		input.New(input.Props{ID: "query-reply", ReadOnly: true, Bind: state.Bind(state.New("query-reply", "")), Placeholder: "watch OnChange 的 Go 响应"}),
	))}
}
func QueriesBody(change event.Binding[value.Value], validator form.ValidatorRef) templ.Component {
	ref := form.NewRef("query-form", option.Some(QueryValues{Name: "Ada", Retained: "kept"}))
	captured := state.New("query-touched", false)
	watch := func(id, label string, q form.Query[value.Value], preserve bool) templ.Component {
		return queryLine(label, form.Watch(form.WatchProps[value.Value]{ID: id, Query: q, Preserve: preserve, Placeholder: "未定义", Format: "json"}))
	}
	return antgo.Group(
		// Forward registration deliberately demonstrates a watcher before its Form.
		queryLine("名称（本地监听 + 显式 OnChange）", form.Watch(form.WatchProps[value.Value]{ID: "query-name-watch", Query: ref.GetFieldValue(form.Path("name")), Placeholder: "未定义", OnChange: change})),
		form.New(form.Props[QueryValues]{Ref: ref, Layout: "vertical", Class: "demo-query-form"},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "监听名称", Rules: []form.Rule{form.Required("请输入名称"), {Validator: validator}}}, input.New(input.Props{ID: "query-name", AllowClear: true})),
			form.Item(form.ItemProps{Name: form.Path("profile", "city"), Label: "城市"}, input.New(input.Props{ID: "query-city"})),
			button.New(button.Props{ID: "query-metadata", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"手工错误"}, Warnings: []string{"手工警告"}, Touched: option.Some(true), Validating: option.Some(true)}))}, antgo.Text("设置字段 metadata")),
			button.New(button.Props{ID: "query-capture", OnClick: event.Do[button.Click](form.Capture(ref.IsFieldTouched(form.Path("name")), captured))}, antgo.Text("捕获名称触碰状态")),
			button.New(button.Props{ID: "query-compose", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Touched: option.Some(true)}), form.Capture(ref.IsFieldTouched(form.Path("name")), captured), state.Toggle(captured))}, antgo.Text("设置 → 捕获 → 反转")),
			button.New(button.Props{ID: "query-external", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("retained"), "updated"))}, antgo.Text("更新未注册值")),
			button.New(button.Props{ID: "query-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置查询表单")),
		),
		checkbox.New(checkbox.Props{ID: "query-captured", Bind: state.Bind(captured), Disabled: option.Some(true)}, antgo.Text("捕获的名称 touched")),
		watch("query-values", "已注册值", ref.GetFieldsValue(), false),
		watch("query-all", "完整 store", ref.GetFieldsValue(form.ValuesOptions{All: true}), true),
		watch("query-filtered", "仅 touched 字段", ref.GetFieldsValue(form.ValuesOptions{Filter: expr.Get(expr.Value(), expr.Literal("touched"))}), false),
		watch("query-retained", "未注册字段（默认）", ref.GetFieldValue(form.Path("retained")), false),
		watch("query-preserve", "未注册字段（Preserve）", ref.GetFieldValue(form.Path("retained")), true),
		watch("query-selected", "selector：名称字符数", form.Select(ref.GetFieldsValue(), expr.Call("length", expr.Get(expr.Value(), expr.Literal("name")))), false),
		queryLine("错误与警告", form.Watch(form.WatchProps[[]form.FieldErrors]{ID: "query-errors", Query: ref.GetFieldsError(nil), Format: "json"})),
		queryLine("任一字段 validating", form.Watch(form.WatchProps[bool]{ID: "query-validating", Query: ref.IsFieldsValidating(nil)})),
		watch("query-instance", "名称控件实例描述", ref.GetFieldInstance(form.Path("name")), false),
	)
}
