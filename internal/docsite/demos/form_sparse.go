package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

type SparseValues struct {
	Names state.Sparse[*string] `json:"names"`
	Flags state.Sparse[bool]    `json:"flags"`
}

func sparseRef() form.Ref[SparseValues] {
	tail := "tail"
	return form.NewRef("sparse-form", option.Some(SparseValues{
		Names: state.NewSparse(option.Value[*string]{}, option.Null[*string](), option.Some(&tail), option.Value[*string]{}),
		Flags: state.NewSparse(option.Some(false), option.Value[bool]{}, option.Some(true)),
	}))
}
func SparseForm(finish event.Binding[form.Submit[SparseValues]], update event.Binding[input.Change], validator form.ValidatorRef) Scenario {
	ref := sparseRef()
	replace := "replacement"
	return Scenario{ID: "form-sparse", Title: "数组空位、null 与零值", Description: "Sparse 使用明确的无损数组 codec。names[0] 和 names[3] 是空位，names[1] 为 null，flags[0] 为 false。输入 compact 移除字段，full 重新显示；非保留字段恢复初值，兄弟索引保持不动。", Wide: true, Content: antgo.Group(
		input.New(input.Props{ID: "sparse-version", Placeholder: "full / compact", OnChange: update}),
		antgo.Region("sparse-editor", sparseBody("full", ref, finish, validator)),
		input.New(input.Props{ID: "sparse-mirror-zero", Bind: state.Field[string](ref.Values(), form.Path("names", 0)), ReadOnly: true, Placeholder: "names[0] 模型"}),
		input.New(input.Props{ID: "sparse-mirror-tail", Bind: state.Field[string](ref.Values(), form.Path("names", 2)), ReadOnly: true, Placeholder: "names[2] 模型"}),
		button.New(button.Props{ID: "sparse-set-zero", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("names", 0), "local value"))}, antgo.Text("本地设置空位")),
		button.New(button.Props{ID: "sparse-replace", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("names"), state.NewSparse(option.Some(&replace))))}, antgo.Text("替换整个数组")),
	)}
}
func SparseRegionBody(version string, finish event.Binding[form.Submit[SparseValues]], validator form.ValidatorRef) templ.Component {
	return sparseBody(version, sparseRef(), finish, validator)
}
func sparseBody(version string, ref form.Ref[SparseValues], finish event.Binding[form.Submit[SparseValues]], validator form.ValidatorRef) templ.Component {
	fields := []templ.Component{}
	for index, label := range []string{"空位 names[0]", "null names[1]", "值 names[2]", "末尾空位 names[3]"} {
		if version == "compact" && index != 2 {
			continue
		}
		props := form.ItemProps{Name: form.Path("names", index), Label: label}
		if index == 0 {
			props.Rules = []form.Rule{{Min: option.Some(3.0), Message: "至少三个字符"}}
		}
		if index == 2 {
			props.Rules = []form.Rule{{Validator: validator}}
		}
		fields = append(fields, form.Item(props, input.New(input.Props{ID: []string{"sparse-name-zero", "sparse-name-null", "sparse-name-tail", "sparse-name-last"}[index]})))
	}
	for index, label := range []string{"false flags[0]", "空位 flags[1]", "true flags[2]"} {
		if version == "compact" && index != 2 {
			continue
		}
		fields = append(fields, form.Item(form.ItemProps{Name: form.Path("flags", index), Label: label}, checkbox.New(checkbox.Props{ID: []string{"sparse-flag-zero", "sparse-flag-hole", "sparse-flag-tail"}[index]}, antgo.Text(label))))
	}
	fields = append(fields, button.New(button.Props{ID: "sparse-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交无损值")), button.New(button.Props{ID: "sparse-reset", HTMLType: button.Reset}, antgo.Text("恢复初值")))
	return form.New(form.Props[SparseValues]{Ref: ref, Preserve: option.Some(false), Layout: "vertical", Class: "docs-form", OnFinish: finish, Attrs: templ.Attributes{"data-form-generation": version}}, fields...)
}
