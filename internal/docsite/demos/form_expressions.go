package demos

import (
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
)

type ExpressionValues struct {
	Name    string   `json:"name"`
	Locked  bool     `json:"locked"`
	Amount  string   `json:"amount"`
	Choices []string `json:"choices"`
}

func ExpressionForm(validator form.ValidatorRef, finish event.Binding[form.Submit[ExpressionValues]]) Scenario {
	ref := form.NewRef[ExpressionValues]("expression-form", option.Value[ExpressionValues]{})
	name := expr.If(expr.Get(expr.Values(), expr.Literal("locked")), expr.Previous(), expr.Upper(expr.Trim(expr.Value())))
	return Scenario{ID: "form-expressions", Title: "同步 normalize 与规则 transform", Description: "normalize 同步更新模型，读取旧字段值和完整旧模型；transform 仅转换本条规则的校验副本。Go 校验可分别读取转换后的数值与原始字符串，提交仍保留原值。", Wide: true, Content: config.Provider(config.Props{ID: "expression-theme"}, themePanel("expression-panel", "同步值转换",
		themeButton("expression-default", "默认", config.SetTheme("expression-theme", theme.Config{})), themeButton("expression-dark", "暗色", config.SetTheme("expression-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("expression-compact", "紧凑", config.SetTheme("expression-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		form.New(form.Props[ExpressionValues]{Ref: ref, Class: "demo-expression-form", Layout: "vertical", OnFinish: finish},
			form.Item(form.ItemProps{Name: form.Path("locked"), Label: "冻结名称", NormalizeExpr: expr.Boolean(expr.Value())}, checkbox.New(checkbox.Props{ID: "expression-locked"}, antgo.Text("保留上一次名称"))),
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称（去空白并大写）", NormalizeExpr: name}, input.New(input.Props{ID: "expression-name"})),
			form.Item(form.ItemProps{Name: form.Path("amount"), Label: "额度（字符串模型，按数字校验）", Rules: []form.Rule{{Transform: expr.Number(expr.Trim(expr.Call("coalesce", expr.Value(), expr.Literal("")))), Type: "number", Min: option.Some(10.0), Message: "额度至少为 10"}, {Transform: expr.Number(expr.Trim(expr.Call("coalesce", expr.Value(), expr.Literal("")))), Validator: validator}}}, input.New(input.Props{ID: "expression-amount", Placeholder: "10 或更大；99 由 Go 校验拒绝"})),
			form.Item(form.ItemProps{Name: form.Path("choices"), Label: "自动筛选可选项", NormalizeExpr: expr.Filter(expr.Value(), expr.Call("not", expr.Call("equal", expr.Item(), expr.Literal("blocked"))))}, checkbox.Group(checkbox.GroupProps[string]{ID: "expression-choices", Options: []checkbox.GroupOption[string]{{Value: "go", Label: antgo.Text("Go")}, {Value: "templ", Label: antgo.Text("templ")}, {Value: "blocked", Label: antgo.Text("过滤项")}}})),
			button.New(button.Props{ID: "expression-submit", HTMLType: button.Submit}, antgo.Text("提交原始模型")), button.New(button.Props{ID: "expression-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置转换表单")),
			button.New(button.Props{ID: "expression-external", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("name"), "  external  "))}, antgo.Text("外部赋值（保留空白）")),
		),
		input.New(input.Props{ID: "expression-name-mirror", ReadOnly: true, Bind: state.Field[string](ref.Values(), form.Path("name")), Placeholder: "normalize 后的模型名称"}),
		input.New(input.Props{ID: "expression-reply", ReadOnly: true, Bind: state.Bind(state.New("expression-reply", "")), Placeholder: "提交结果"}),
	))}
}
