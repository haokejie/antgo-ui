package demos

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type ListFieldsMember struct {
	Name string   `json:"name"`
	Tags []string `json:"tags"`
}
type ListFieldsValues struct {
	Members []ListFieldsMember `json:"members"`
	Note    string             `json:"note,omitempty"`
}
type ListFieldsBindings struct {
	Finish   event.Binding[form.Submit[ListFieldsValues]]
	Values   event.Binding[form.ValuesChange]
	Fields   event.Binding[form.FieldsChange]
	Validate form.ValidatorRef
}

func ListFieldsForm(bindings ListFieldsBindings) (*form.ListRenderer[ListFieldsValues], Scenario, error) {
	ref := form.NewRef("fields-list-form", option.Some(ListFieldsValues{Members: []ListFieldsMember{{Name: "甲", Tags: []string{"A"}}, {Name: "乙", Tags: []string{"B"}}}}))
	click := func(id, text string, action event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
	}
	renderer, err := form.NewListFieldsRenderer("/actions/form-list-fields", "fields-list-editor", form.Props[ListFieldsValues]{Ref: ref, Class: "demo-fields-list-form", Layout: "vertical", Size: config.Small, Preserve: option.Some(false), OnFinish: bindings.Finish, OnValuesChange: bindings.Values, OnFieldsChange: bindings.Fields}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("members")}, func(fields []form.ListField, ops form.ListOperations) templ.Component {
			rows := []templ.Component{}
			for _, field := range fields {
				rows = append(rows, listRow(field, antgo.Group(
					form.Item(form.ItemProps{Name: field.Path("name"), Label: fmt.Sprintf("成员 %d", field.Index+1), HasFeedback: option.Some(true), Rules: []form.Rule{form.Required("请输入局部成员姓名"), {Validator: bindings.Validate}}}, input.New(input.Props{Attrs: templ.Attributes{"data-fields-list-name": field.Key}})),
					click("", "移至末尾", ops.Move(field.Index, len(fields)-1)), click("", "删除", ops.Remove(field.Index)),
					click("", "设置手工校验中", ref.SetFields(form.FieldData{Name: field.Path("name"), Validating: option.Some(true), Touched: option.Some(true), Warnings: []string{"行校验警告"}})),
					form.Item(form.ItemProps{ID: field.Key + "-shell", Label: "NoStyle 标签", HasFeedback: option.Some(true)}, form.List(form.ListProps{Name: field.Path("tags")}, func(tags []form.ListField, tagOps form.ListOperations) templ.Component {
						children := []templ.Component{}
						for _, tag := range tags {
							children = append(children, form.Item(form.ItemProps{Name: tag.Path(), NoStyle: true, Rules: []form.Rule{form.Required("标签必填")}}, input.New(input.Props{Attrs: templ.Attributes{"aria-label": "局部标签"}})), click("", "删除标签", tagOps.Remove(tag.Index)))
						}
						children = append(children, click("", "新增标签", tagOps.Add("新标签")))
						return antgo.Group(children...)
					})),
				)))
			}
			rows = append(rows, click("fields-list-add", "新增成员", ops.Add(ListFieldsMember{Name: "新增", Tags: []string{}})), click("fields-list-insert", "插入首项", ops.Add(ListFieldsMember{Name: "插入", Tags: []string{}}, 0)))
			return antgo.Group(rows...)
		})
	})
	if err != nil {
		return nil, Scenario{}, err
	}
	persistent := []templ.Component{
		form.Item(form.ItemProps{ID: "fields-list-note-item", Name: form.Path("note"), Label: "区域外持久字段", Rules: []form.Rule{{Validator: bindings.Validate}}, InitialValue: option.Some[any]("持久初值")}, input.New(input.Props{ID: "fields-list-note"})),
		button.New(button.Props{ID: "fields-list-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交字段列表")),
		button.New(button.Props{ID: "fields-list-reset", HTMLType: button.Reset}, antgo.Text("重置整表单")),
		click("fields-list-reset-note", "仅重置区域外字段", ref.ResetFields([]form.NamePath{form.Path("note")})),
	}
	return renderer, Scenario{ID: "form-list-fields", Title: "List 字段区域与持久 Form", Description: "ListFieldsRenderer 只更新 Form 内的字段区域，原 Form 实例和区域外控件继续挂载。稳定 key 迁移值、错误、校验和焦点，嵌套 List 与 NoStyle 共享同一快照；重置同时恢复外部字段初值。", Wide: true, Content: config.Provider(config.Props{ID: "fields-list-theme"}, themePanel("fields-list-panel", "局部 List 字段",
		listFieldsToolbar(antgo.Group(themeButton("fields-list-default", "默认", config.SetTheme("fields-list-theme", theme.Config{})), themeButton("fields-list-dark", "暗色", config.SetTheme("fields-list-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("fields-list-compact", "紧凑", config.SetTheme("fields-list-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})))),
		renderer.Form(persistent...),
		listFieldsToolbar(antgo.Group(
			click("fields-list-refresh", "刷新字段 Go 内容", renderer.Refresh()),
			click("fields-list-replace", "替换列表数组", form.SetFieldValue(ref, form.Path("members"), []ListFieldsMember{{Name: "外部替换", Tags: []string{}}})),
			listFieldsTouched(form.Watch(form.WatchProps[bool]{ID: "fields-list-note-touched", Query: ref.IsFieldTouched(form.Path("note"))})),
		)),
		checkbox.New(checkbox.Props{ID: "fields-list-finished", Bind: state.Bind(state.New("fields-list-finished", false)), Disabled: option.Some(true)}, antgo.Text("Go 已接收提交")),
		input.New(input.Props{ID: "fields-list-result", Bind: state.Bind(state.New("fields-list-result", "等待提交")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "字段列表结果"}}),
	))}, nil
}
