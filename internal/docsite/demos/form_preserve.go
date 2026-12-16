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

type PreserveValues struct {
	Keep     string              `json:"keep,omitempty"`
	Reset    string              `json:"reset,omitempty"`
	Absent   string              `json:"absent,omitempty"`
	Nullable *string             `json:"nullable"`
	Flag     bool                `json:"flag"`
	Nested   map[string]string   `json:"nested,omitempty"`
	Rows     []map[string]string `json:"rows,omitempty"`
}

func preserveRef(id string) form.Ref[PreserveValues] {
	return form.NewRef(id, option.Some(PreserveValues{Reset: "初始值", Nested: map[string]string{"reset": "嵌套初值", "sibling": "保留兄弟"}, Rows: []map[string]string{{"sibling": "数组兄弟"}}}))
}
func preserveForm(update event.Binding[input.Change]) Scenario {
	ref, clear := preserveRef("preserve-form"), preserveRef("clear-form")
	mirror := func(id string, path form.NamePath) templ.Component {
		return input.New(input.Props{ID: "preserve-mirror-" + id, Bind: state.Field[string](ref.Values(), path), ReadOnly: true, Placeholder: "模型：" + id})
	}
	return Scenario{ID: "form-preserve", Title: "字段移除与表单卸载", Description: "输入 full、compact 或 hidden 更新区域。表单默认不保留移除的字段；姓名显式保留，其余恢复初值或删除。整表单卸载时也先清理字段，ClearOnDestroy 进一步清空 store。", Wide: true, Content: antgo.Group(
		input.New(input.Props{ID: "preserve-version", Placeholder: "full / compact / hidden", OnChange: update}),
		antgo.Region("preserve-editor", preserveRegionBody("full", ref, clear)),
		mirror("keep", form.Path("keep")), mirror("reset", form.Path("reset")), mirror("absent", form.Path("absent")), mirror("nullable", form.Path("nullable")), mirror("nested", form.Path("nested", "reset")), mirror("sibling", form.Path("nested", "sibling")), mirror("row", form.Path("rows", 0, "reset")), mirror("row-sibling", form.Path("rows", 0, "sibling")),
		checkbox.New(checkbox.Props{ID: "preserve-mirror-flag", Bind: state.Field[bool](ref.Values(), form.Path("flag")), Disabled: option.Some(true)}, antgo.Text("模型布尔值")),
		input.New(input.Props{ID: "clear-mirror", Bind: state.Field[string](clear.Values(), form.Path("reset")), ReadOnly: true, Placeholder: "ClearOnDestroy 模型"}),
		button.New(button.Props{ID: "preserve-assign", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("reset"), "卸载后赋值"))}, antgo.Text("显式设置模型字段")),
	)}
}
func PreserveRegionBody(version string) templ.Component {
	return preserveRegionBody(version, preserveRef("preserve-form"), preserveRef("clear-form"))
}
func preserveRegionBody(version string, ref, clear form.Ref[PreserveValues]) templ.Component {
	if version == "hidden" {
		return antgo.Text("表单已卸载；输入 full 重新挂载")
	}
	children := []templ.Component{form.Item(form.ItemProps{Name: form.Path("keep"), Label: "保留字段", Preserve: option.Some(true)}, input.New(input.Props{ID: "preserve-keep"}))}
	if version != "compact" && version != "fail" && version != "preserve-all" {
		children = append(children,
			form.Item(form.ItemProps{Name: form.Path("reset"), Label: "恢复初值", Rules: []form.Rule{form.Required("此字段必填")}}, input.New(input.Props{ID: "preserve-reset"})),
			form.Item(form.ItemProps{ID: "preserve-absent-layout", Label: "删除无初值字段"}, form.Item(form.ItemProps{Name: form.Path("absent"), NoStyle: true}, input.New(input.Props{ID: "preserve-absent"}))),
			form.Item(form.ItemProps{Name: form.Path("nullable"), Label: "恢复 null", Preserve: option.Some(false)}, input.New(input.Props{ID: "preserve-nullable"})),
			form.Item(form.ItemProps{Name: form.Path("flag"), Label: "恢复 false"}, checkbox.New(checkbox.Props{ID: "preserve-flag"}, antgo.Text("布尔字段"))),
			form.Item(form.ItemProps{Name: form.Path("nested", "reset"), Label: "嵌套对象"}, input.New(input.Props{ID: "preserve-nested"})),
			form.Item(form.ItemProps{Name: form.Path("rows", 0, "reset"), Label: "数组内属性"}, input.New(input.Props{ID: "preserve-row"})),
		)
	}
	children = append(children, button.New(button.Props{ID: "preserve-reset-all", HTMLType: button.Reset}, antgo.Text("重置表单")))
	return antgo.Group(
		form.New(form.Props[PreserveValues]{Ref: ref, Preserve: option.Some(version == "preserve-all"), Class: "docs-form", Layout: "vertical", Attrs: templ.Attributes{"data-form-generation": version}}, children...),
		form.New(form.Props[PreserveValues]{Ref: clear, ClearOnDestroy: true, Class: "docs-form", Layout: "vertical"}, form.Item(form.ItemProps{Name: form.Path("reset"), Label: "整表单清空"}, input.New(input.Props{ID: "clear-reset"}))),
	)
}
