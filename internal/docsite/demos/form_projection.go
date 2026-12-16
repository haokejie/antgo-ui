package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
)

type ProjectionRow struct {
	Name    string `json:"name"`
	Private string `json:"private"`
}
type ProjectionValues struct {
	Names []*string       `json:"names"`
	Flags []bool          `json:"flags"`
	Rows  []ProjectionRow `json:"rows"`
	Grid  [][]string      `json:"grid"`
}

func ProjectionForm(finish event.Binding[form.Submit[ProjectionValues]], failed event.Binding[form.Failed[ProjectionValues]], validator form.ValidatorRef) Scenario {
	first, tail := "first", "tail"
	ref := form.NewRef("projection-form", option.Some(ProjectionValues{
		Names: []*string{&first, nil, &tail}, Flags: []bool{true, false},
		Rows: []ProjectionRow{{Name: "first row", Private: "unregistered"}, {Name: "second row", Private: "unregistered"}},
		Grid: [][]string{{"unregistered"}, {"unregistered", "nested"}},
	}))
	return Scenario{ID: "form-projection", Title: "连续数组的部分字段投影", Description: "names 按 2、0、1 注册；flags、rows 与嵌套 grid 只选择后面的项。提交不会带上未注册字段；空位与 null、false 分别保留。Go 校验器仍读取完整表单快照。", Wide: true, Content: form.New(form.Props[ProjectionValues]{Ref: ref, Layout: "vertical", Class: "docs-form", OnFinish: finish, OnFinishFailed: failed},
		form.Item(form.ItemProps{Name: form.Path("names", 2), Label: "names[2]", Rules: []form.Rule{form.Required("末项必填"), {Validator: validator}}}, input.New(input.Props{ID: "projection-tail"})),
		form.Item(form.ItemProps{Name: form.Path("names", 0), Label: "names[0]"}, input.New(input.Props{ID: "projection-first"})),
		form.Item(form.ItemProps{Name: form.Path("names", 1), Label: "names[1] = null"}, input.New(input.Props{ID: "projection-null"})),
		form.Item(form.ItemProps{Name: form.Path("flags", 1), Label: "flags[1] = false"}, checkbox.New(checkbox.Props{ID: "projection-flag"}, antgo.Text("第二项"))),
		form.Item(form.ItemProps{Name: form.Path("rows", 1, "name"), Label: "rows[1].name"}, input.New(input.Props{ID: "projection-row"})),
		form.Item(form.ItemProps{Name: form.Path("grid", 1, 1), Label: "grid[1][1]"}, input.New(input.Props{ID: "projection-grid"})),
		button.New(button.Props{ID: "projection-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交选中字段")),
		button.New(button.Props{ID: "projection-reset", HTMLType: button.Reset}, antgo.Text("重置数组")),
	)}
}
