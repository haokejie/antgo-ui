package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

type ListMember struct {
	Name    string   `json:"name,omitempty"`
	Tags    []string `json:"tags,omitempty"`
	Private string   `json:"private,omitempty"`
}
type ListValues struct {
	Members []ListMember `json:"members"`
	Note    string       `json:"note,omitempty"`
}

func ListForm(finish event.Binding[form.Submit[ListValues]], validator form.ValidatorRef, values event.Binding[form.ValuesChange], fields event.Binding[form.FieldsChange]) (*form.ListRenderer[ListValues], Scenario, error) {
	ref := form.NewRef("list-form", option.Some(ListValues{Members: []ListMember{{Name: "甲", Tags: []string{"A"}, Private: "完整 List 值"}, {Name: "乙", Tags: []string{"B"}}}, Note: "列表外字段"}))
	click := func(text string, command event.Command) templ.Component {
		return button.New(button.Props{OnClick: event.Do[button.Click](command)}, antgo.Text(text))
	}
	renderer, err := form.NewListRenderer("/actions/form-list", "list-editor", form.Props[ListValues]{Ref: ref, Class: "docs-form", Layout: "vertical", Preserve: option.Some(false), OnFinish: finish, OnValuesChange: values, OnFieldsChange: fields}, func() templ.Component {
		return antgo.Group(
			form.Item(form.ItemProps{Name: form.Path("note"), Label: "列表外字段"}, input.New(input.Props{ID: "list-note"})),
			form.List(form.ListProps{Name: form.Path("members"), Rules: []form.Rule{{Validator: validator}}}, func(fields []form.ListField, operations form.ListOperations) templ.Component {
				rows := make([]templ.Component, 0, len(fields)+3)
				for _, field := range fields {
					rows = append(rows, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						var value ListMember
						if err := json.Unmarshal(field.Value, &value); err != nil {
							return err
						}
						return listRow(field, antgo.Group(
							antgo.Text("Go 内容："+value.Name),
							form.Item(form.ItemProps{Name: field.Path("name"), Label: fmt.Sprintf("成员 %d", field.Index+1), Rules: []form.Rule{form.Required("请输入成员姓名")}}, input.New(input.Props{})),
							click("删除成员", operations.Remove(field.Index)),
							click("设置成员消息", ref.SetFields(form.FieldData{Name: field.Path("name"), Errors: []string{"成员状态消息"}, Touched: option.Some(true)})),
							click("聚焦成员", ref.FocusField(field.Path("name"))),
							click("重置当前名称", ref.ResetFields([]form.NamePath{field.Path("name")})),
							click("重置当前标签", ref.ResetFields([]form.NamePath{field.Path("tags")})),
							click("移至末尾", operations.Move(field.Index, len(fields)-1)),
							form.List(form.ListProps{Name: field.Path("tags")}, func(tags []form.ListField, ops form.ListOperations) templ.Component {
								children := make([]templ.Component, 0, len(tags)+1)
								for _, tag := range tags {
									children = append(children, form.Item(form.ItemProps{Name: tag.Path(), Label: "标签"}, input.New(input.Props{})), click("删除标签", ops.Remove(tag.Index)))
								}
								children = append(children, click("新增标签", ops.Add("新标签")))
								return antgo.Group(children...)
							}),
						)).Render(ctx, w)
					}))
				}
				all := make([]int, len(fields))
				for i := range all {
					all[i] = i
				}
				rows = append(rows, click("新增成员", operations.Add(ListMember{Name: "新增", Tags: []string{}})), click("插入首项", operations.Add(ListMember{Name: "插入", Tags: []string{}}, 0)), click("删除全部", operations.Remove(all...)))
				rows = append(rows, form.ErrorList(form.ErrorListProps{Name: form.Path("members")}))
				return antgo.Group(rows...)
			}),
			button.New(button.Props{HTMLType: button.Submit}, antgo.Text("提交列表")), button.New(button.Props{HTMLType: button.Reset}, antgo.Text("重置列表")),
		)
	})
	if err != nil {
		return nil, Scenario{}, err
	}
	return renderer, Scenario{ID: "form-list", Title: "动态列表与 Go 内容", Description: "add/remove/move 通过显式 Go 端点重新执行内容回调。稳定 key 跟随成员，索引按当前位置更新；嵌套标签、错误、触碰和焦点随同迁移。等待期间继续编辑会使旧响应失效，重置同样通过端点恢复初始结构。", Wide: true, Content: config.Provider(config.Props{ID: "list-config"}, themePanel("list-panel", "动态成员",
		themeButton("list-default", "默认", config.SetTheme("list-config", theme.Config{})), themeButton("list-dark", "暗色", config.SetTheme("list-config", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("list-compact", "紧凑", config.SetTheme("list-config", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		antgo.Region("list-editor", renderer.Form()),
		button.New(button.Props{ID: "list-validate", OnClick: event.Do[button.Click](ref.ValidateFields(form.ValidateOptions{Names: []form.NamePath{form.Path("members")}}))}, antgo.Text("校验列表")),
		button.New(button.Props{ID: "list-reset-members", OnClick: event.Do[button.Click](ref.ResetFields([]form.NamePath{form.Path("members")}))}, antgo.Text("仅重置成员列表")),
		button.New(button.Props{ID: "list-reset-note", OnClick: event.Do[button.Click](ref.ResetFields([]form.NamePath{form.Path("note")}))}, antgo.Text("仅重置列表外字段")),
		button.New(button.Props{ID: "list-replace", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("members"), []ListMember{{Name: "外部替换", Tags: []string{}}}))}, antgo.Text("替换数组")),
		button.New(button.Props{ID: "list-refresh", OnClick: event.Do[button.Click](renderer.Refresh())}, antgo.Text("重新渲染 Go 内容")),
		input.New(input.Props{ID: "list-reply", Bind: state.Bind(state.New("list-reply", "")), ReadOnly: true})))}, nil
}
