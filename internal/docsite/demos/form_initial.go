package demos

import (
	"fmt"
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

type InitialRow struct {
	Name   string              `json:"name,omitempty"`
	Groups map[string][]string `json:"groups,omitempty"`
}
type InitialValues struct {
	Name     string       `json:"name,omitempty"`
	Flag     bool         `json:"flag,omitempty"`
	Nullable *string      `json:"nullable,omitempty"`
	Rows     []InitialRow `json:"rows,omitempty"`
}

func InitialForm(finish event.Binding[form.Submit[InitialValues]]) (*form.ListRenderer[InitialValues], Scenario, error) {
	ref := form.NewRef[InitialValues]("defaults-form", option.Value[InitialValues]{})
	initial := []InitialRow{{Name: "初值行"}, {Name: "null 标签", Groups: map[string][]string{"tags": nil}}}
	renderer, err := form.NewListRenderer("/actions/form-defaults", "defaults-editor", form.Props[InitialValues]{Ref: ref, Layout: "vertical", Class: "docs-form", ClearOnDestroy: true, OnFinish: finish}, func() templ.Component {
		return antgo.Group(
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "字段初值", InitialValue: option.Some[any]("字段默认值"), Rules: []form.Rule{form.Required("字段不可为空")}}, input.New(input.Props{ID: "defaults-name"})),
			form.Item(form.ItemProps{Name: form.Path("flag"), Label: "false 初值", InitialValue: option.Some[any](false)}, checkbox.New(checkbox.Props{ID: "defaults-flag"}, antgo.Text("显式 false"))),
			form.Item(form.ItemProps{Name: form.Path("nullable"), Label: "null 初值", InitialValue: option.Null[any]()}, input.New(input.Props{ID: "defaults-nullable"})),
			form.List(form.ListProps{Name: form.Path("rows"), InitialValue: option.Some[any](initial)}, func(rows []form.ListField, ops form.ListOperations) templ.Component {
				content := make([]templ.Component, 0, len(rows)+1)
				for _, row := range rows {
					content = append(content, initialRow(row, antgo.Group(
						form.Item(form.ItemProps{Name: row.Path("name"), Label: fmt.Sprintf("行名 %d", row.Index+1)}, input.New(input.Props{})),
						form.List(form.ListProps{Name: row.Path("groups", "tags"), InitialValue: option.Some[any]([]string{"嵌套默认值"})}, func(tags []form.ListField, _ form.ListOperations) templ.Component {
							fields := make([]templ.Component, len(tags))
							for i, tag := range tags {
								fields[i] = form.Item(form.ItemProps{Name: tag.Path(), Label: "初值标签"}, input.New(input.Props{}))
							}
							return antgo.Group(fields...)
						}),
					)))
				}
				content = append(content, button.New(button.Props{ID: "defaults-add", OnClick: event.Do[button.Click](ops.Add(InitialRow{Name: "新增行"}))}, antgo.Text("新增并补嵌套初值")))
				return antgo.Group(content...)
			}),
			button.New(button.Props{ID: "defaults-reset", HTMLType: button.Reset}, antgo.Text("重置初值")), button.New(button.Props{ID: "defaults-submit", HTMLType: button.Submit}, antgo.Text("提交初值")),
		)
	})
	if err != nil {
		return nil, Scenario{}, err
	}
	return renderer, Scenario{ID: "form-defaults", Title: "字段与列表初值", Description: "Item 与 List 的显式初值只填缺失路径。空数组、null、false 和空字符串保留自身语义；新增行补齐新嵌套列表初值，重置重建原始结构。", Wide: true, Content: antgo.Group(antgo.Region("defaults-editor", renderer.Form()),
		button.New(button.Props{ID: "defaults-clear", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("rows"), []InitialRow{}))}, antgo.Text("显式空数组")),
		button.New(button.Props{ID: "defaults-refresh", OnClick: event.Do[button.Click](renderer.Refresh())}, antgo.Text("刷新初值表单")),
		input.New(input.Props{ID: "defaults-mirror", Bind: state.Field[string](ref.Values(), form.Path("name")), ReadOnly: true}),
		localInitialForm(),
	)}, nil
}

func localInitialForm() templ.Component {
	type values struct {
		Name     string  `json:"name"`
		Missing  string  `json:"missing,omitempty"`
		Flag     bool    `json:"flag"`
		Nullable *string `json:"nullable"`
	}
	ref := form.NewRef("defaults-local", option.Some(values{Name: "Form 优先"}))
	return antgo.Group(form.New(form.Props[values]{Ref: ref, Layout: "vertical", Class: "docs-form"},
		form.Item(form.ItemProps{Name: form.Path("missing"), Label: "普通 Item 补初值", Preserve: option.Some(false), InitialValue: option.Some[any]("本地默认值")}, input.New(input.Props{ID: "defaults-local-missing"})),
		form.Item(form.ItemProps{Name: form.Path("name"), Label: "Form 初值优先", InitialValue: option.Some[any]("不能覆盖")}, input.New(input.Props{ID: "defaults-local-name"})),
		form.Item(form.ItemProps{Name: form.Path("flag"), Label: "保留已有 false", InitialValue: option.Some[any](true)}, checkbox.New(checkbox.Props{ID: "defaults-local-flag"}, antgo.Text("false 优先"))),
		form.Item(form.ItemProps{Name: form.Path("nullable"), Label: "保留已有 null", InitialValue: option.Some[any]("不能覆盖 null")}, input.New(input.Props{ID: "defaults-local-nullable"})),
		button.New(button.Props{ID: "defaults-local-reset", HTMLType: button.Reset}, antgo.Text("本地重置")), button.New(button.Props{ID: "defaults-local-ref-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("本地 Ref 重置")),
	), input.New(input.Props{ID: "defaults-local-missing-mirror", Bind: state.Field[string](ref.Values(), form.Path("missing")), ReadOnly: true}))
}
