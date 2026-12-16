package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/option"
	"time"
)

type TimingValues struct {
	Inherited string `json:"inherited,omitempty"`
	Filtered  string `json:"filtered,omitempty"`
	Quiet     string `json:"quiet,omitempty"`
	Debounced string `json:"debounced,omitempty"`
	Parallel  string `json:"parallel,omitempty"`
	Warning   string `json:"warning,omitempty"`
	Serial    string `json:"serial,omitempty"`
}

func TimingForm(slow, fast form.ValidatorRef) Scenario {
	ref := form.NewRef[TimingValues]("timing-form", option.Value[TimingValues]{})
	return Scenario{ID: "form-timing", Title: "触发范围与校验时序", Description: "Form 默认在 blur 校验；Item 和 Rule 可分别限定触发器。空数组关闭自动校验，提交仍检查全部规则。debounce 可被输入、重置或销毁取消；并行首错按实际完成顺序选择，warningOnly 不阻止提交。", Wide: true, Content: form.New(form.Props[TimingValues]{Ref: ref, Class: "docs-form", Layout: "vertical", ValidateTriggers: []string{"blur"}},
		form.Item(form.ItemProps{Name: form.Path("inherited"), Label: "继承 blur", Rules: []form.Rule{form.Required("继承字段必填")}}, input.New(input.Props{ID: "timing-inherited"})),
		form.Item(form.ItemProps{Name: form.Path("filtered"), Label: "规则触发子集", ValidateTriggers: []string{"change", "blur"}, Rules: []form.Rule{{Required: option.Some(true), Message: "失焦必填", ValidateTriggers: []string{"blur"}}, {Pattern: "^[a-z]+$", Message: "输入时仅允许小写", ValidateTriggers: []string{"change"}}}}, input.New(input.Props{ID: "timing-filtered"})),
		form.Item(form.ItemProps{Name: form.Path("quiet"), Label: "关闭自动校验", ValidateTriggers: []string{}, Rules: []form.Rule{form.Required("只在提交时校验")}}, input.New(input.Props{ID: "timing-quiet"})),
		form.Item(form.ItemProps{Name: form.Path("debounced"), Label: "200 ms debounce", ValidateTriggers: []string{"change"}, ValidateDebounce: 200 * time.Millisecond, Rules: []form.Rule{{Validator: slow}}}, input.New(input.Props{ID: "timing-debounced"})),
		form.Item(form.ItemProps{Name: form.Path("parallel"), Label: "并行首错", ValidateTriggers: []string{"change"}, ValidateParallel: true, Rules: []form.Rule{{Validator: slow}, {Validator: fast}}}, input.New(input.Props{ID: "timing-parallel"})),
		form.Item(form.ItemProps{Name: form.Path("warning"), Label: "并行 warningOnly", ValidateTriggers: []string{"change"}, ValidateParallel: true, Rules: []form.Rule{{Validator: slow}, {Validator: fast, WarningOnly: option.Some(true)}}}, input.New(input.Props{ID: "timing-warning"})),
		form.Item(form.ItemProps{Name: form.Path("serial"), Label: "串行警告首错", ValidateTriggers: []string{"change"}, ValidateFirst: true, Rules: []form.Rule{{Min: option.Some(5.0), Message: "第一条警告", WarningOnly: option.Some(true)}, {Pattern: "^[a-z]+$", Message: "第二条警告", WarningOnly: option.Some(true)}}}, input.New(input.Props{ID: "timing-serial"})),
		button.New(button.Props{ID: "timing-submit", HTMLType: button.Submit}, antgo.Text("提交时立即校验")), button.New(button.Props{ID: "timing-reset", HTMLType: button.Reset}, antgo.Text("重置校验时序")),
	)}
}
