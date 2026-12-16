package demos

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type formComponentValues struct {
	Name string `json:"name"`
}

type formComponentMember struct {
	Name string `json:"name"`
}

type formComponentListValues struct {
	Members []formComponentMember `json:"members"`
}

const FormComponentExample = `ref := form.NewRef("project", option.Some(Project{Name: "项目示例"}))
form.New(form.Props[Project]{
    Ref: ref, Component: "section", Layout: "vertical", OnFinish: save.Binding(),
}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "项目名称"},
    input.New(input.Props{})))
button.New(button.Props{OnClick: event.Do[button.Click](ref.Submit())}, antgo.Text("提交"))
button.New(button.Props{OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置"))
// Component 也可用 element.HTML("section") 等 element.Renderer。
// Component:false 只渲染控制器标记与原 children，Ref 仍工作，不创建原生 form 元素。
// NewListRenderer 同样保留 Component:false，列表变更仍通过显式 Go 端点。`

func FormComponentScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	local := func(id, label string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
	}
	result := func(id, label string, model state.Ref[string]) templ.Component {
		return input.New(input.Props{ID: id, ReadOnly: true, Bind: state.Bind(model), Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}})
	}
	frame := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "520px", "min-width": "0"}}, datepickerNormalColumn(children...))
	}
	finish := func(profile, label string, model state.Ref[string]) (event.Binding[form.Submit[formComponentValues]], error) {
		endpoint, err := event.NewEndpoint[form.Submit[formComponentValues]]("/events/form-component/"+profile+"/finish", func(_ context.Context, e form.Submit[formComponentValues]) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(model, label+"："+e.Values.Name))}}, nil
		})
		if err != nil {
			return event.Binding[form.Submit[formComponentValues]]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	field := func(id, label string, noStyle bool) templ.Component {
		return form.Item(form.ItemProps{ID: id + "-item", Name: form.Path("name"), Label: label, NoStyle: noStyle, Rules: []form.Rule{form.Required("请填写" + label)}}, input.New(input.Props{ID: id, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}}))
	}
	customRef := form.NewRef("form-component-custom-form", option.Some(formComponentValues{Name: "项目示例"}))
	customResult := state.New("form-component-custom-result", "尚未提交项目")
	customFinish, err := finish("custom", "项目提交", customResult)
	if err != nil {
		return nil, err
	}
	custom := frame(form.New(form.Props[formComponentValues]{Ref: customRef, Component: element.HTML("section"), Layout: "vertical", OnFinish: customFinish, Attrs: templ.Attributes{"aria-label": "项目设置"}}, field("form-component-custom-name", "项目名称", false)),
		local("form-component-custom-submit", "提交项目", customRef.Submit()), local("form-component-custom-reset", "重置项目", customRef.Reset()), result("form-component-custom-result", "项目提交结果", customResult))
	transparentRef := form.NewRef("form-component-transparent-form", option.Some(formComponentValues{Name: "简要资料"}))
	transparentResult := state.New("form-component-transparent-result", "尚未提交资料")
	transparentFinish, err := finish("transparent", "资料提交", transparentResult)
	if err != nil {
		return nil, err
	}
	transparent := config.Provider(config.Props{ID: "form-component-transparent-config", PrefixCls: "sample", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("form-component"), Key: "form-component-theme"}, Token: theme.Token{"colorPrimary": "#722ed1"}, Components: map[string]theme.Component{"Form": {Token: theme.Token{"labelColor": "#59338a"}}}}},
		element.New("div", element.Props{ID: "form-component-transparent-host", Style: semantic.Style{"width": "100%", "max-width": "520px", "min-width": "0"}},
			element.New("p", element.Props{ID: "form-component-transparent-before"}, antgo.Text("简要资料")),
			form.New(form.Props[formComponentValues]{Ref: transparentRef, Component: false, Class: "form-component-unused-root", Layout: "horizontal", Size: config.Small, Variant: config.Filled, OnFinish: transparentFinish}, field("form-component-transparent-name", "姓名", false)),
			element.New("p", element.Props{ID: "form-component-transparent-after"}, antgo.Text("以上字段使用独立表单状态")),
			local("form-component-transparent-submit", "提交资料", transparentRef.Submit()), local("form-component-transparent-reset", "重置资料", transparentRef.Reset()), local("form-component-transparent-set", "填入 Go 声明的姓名", transparentRef.SetFieldsValue(formComponentValues{Name: "来自 Go 的姓名"})), result("form-component-transparent-result", "资料提交结果", transparentResult)))
	outerRef := form.NewRef("form-component-outer-form", option.Some(formComponentValues{Name: "主项目"}))
	innerRef := form.NewRef("form-component-inner-form", option.Some(formComponentValues{Name: "联系人甲"}))
	sectionRef := form.NewRef("form-component-section-form", option.Some(formComponentValues{Name: "负责人乙"}))
	outerResult, innerResult, sectionResult := state.New("form-component-outer-result", "尚未提交外层"), state.New("form-component-inner-result", "尚未提交联系人"), state.New("form-component-section-result", "尚未提交负责人")
	outerFinish, err := finish("nested/outer", "外层提交", outerResult)
	if err != nil {
		return nil, err
	}
	innerFinish, err := finish("nested/inner", "联系人提交", innerResult)
	if err != nil {
		return nil, err
	}
	sectionFinish, err := finish("nested/section", "负责人提交", sectionResult)
	if err != nil {
		return nil, err
	}
	listRef := form.NewRef("form-component-list-form", option.Some(formComponentListValues{Members: []formComponentMember{{Name: "甲"}, {Name: "乙"}}}))
	listResult := state.New("form-component-list-result", "尚未提交成员")
	listFinish, err := event.NewEndpoint[form.Submit[formComponentListValues]]("/events/form-component/nested/list/finish", func(_ context.Context, e form.Submit[formComponentListValues]) (event.Result, error) {
		names := make([]string, len(e.Values.Members))
		for i, member := range e.Values.Members {
			names[i] = member.Name
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(listResult, "成员提交："+strings.Join(names, ",")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(listFinish.Path(), app.EventHandler(listFinish))
	list, err := form.NewListRenderer("/actions/form-component/nested/list", "form-component-list-region", form.Props[formComponentListValues]{Ref: listRef, Component: false, Layout: "vertical", OnFinish: listFinish.Binding()}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("members")}, func(fields []form.ListField, ops form.ListOperations) templ.Component {
			rows := make([]templ.Component, 0, len(fields)+1)
			for _, member := range fields {
				children := []templ.Component{form.Item(form.ItemProps{Name: member.Path("name"), Label: fmt.Sprintf("成员 %d", member.Index+1), Rules: []form.Rule{form.Required("请填写成员姓名")}}, input.New(input.Props{ID: "form-component-member-" + member.Key, Attrs: templ.Attributes{"aria-label": fmt.Sprintf("成员姓名 %d", member.Index+1)}})), local("form-component-member-remove-"+member.Key, "删除成员", ops.Remove(member.Index))}
				if member.Index > 0 {
					children = append(children, local("form-component-member-first-"+member.Key, "移至首项", ops.Move(member.Index, 0)))
				}
				rows = append(rows, element.New("div", element.Props{Attrs: templ.Attributes{"data-form-component-list-key": member.Key}}, datepickerNormalColumn(children...)))
			}
			rows = append(rows, local("form-component-member-add", "新增成员", ops.Add(formComponentMember{Name: "新增成员"})))
			return datepickerNormalColumn(rows...)
		})
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(list.Path(), app.EventHandler(list))
	workspace := frame(form.New(form.Props[formComponentValues]{Ref: outerRef, Layout: "vertical", OnFinish: outerFinish},
		field("form-component-outer-name", "外层项目", false),
		form.Item(form.ItemProps{ID: "form-component-outer-shell", Label: "独立联系人", HasFeedback: option.Some(true)}, form.New(form.Props[formComponentValues]{Ref: innerRef, Component: false, OnFinish: innerFinish}, field("form-component-inner-name", "联系人", true), local("form-component-inner-submit", "提交联系人", innerRef.Submit()), local("form-component-inner-reset", "重置联系人", innerRef.Reset()))),
		form.Item(form.ItemProps{ID: "form-component-section-shell", Label: "独立负责人"}, form.New(form.Props[formComponentValues]{Ref: sectionRef, Component: "section", Layout: "vertical", OnFinish: sectionFinish}, field("form-component-section-name", "负责人", false), local("form-component-section-submit", "提交负责人", sectionRef.Submit()))),
		local("form-component-outer-submit", "提交外层项目", outerRef.Submit())), result("form-component-outer-result", "外层提交结果", outerResult), result("form-component-inner-result", "联系人提交结果", innerResult), result("form-component-section-result", "负责人提交结果", sectionResult),
		element.New("strong", element.Props{}, antgo.Text("独立成员名单")), antgo.Region("form-component-list-region", list.Form()), local("form-component-list-refresh", "刷新成员名单", list.Refresh()), local("form-component-list-submit", "提交成员名单", listRef.Submit()), result("form-component-list-result", "成员名单提交结果", listResult))
	remove, err := event.NewEndpoint[button.Click]("/actions/form-component/nested/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("form-component-workspace", element.New("span", element.Props{ID: "form-component-workspace-removed"}, antgo.Text("工作区已移除")))}}, nil
	}, event.WithRegions("form-component-workspace"))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), app.EventHandler(remove))
	contact, err := contactForm(mux, app)
	if err != nil {
		return nil, err
	}
	return []Scenario{
		{ID: "form-component-custom", Title: "自定义 section 容器", Description: "使用实际 section 组织项目设置，通过 Ref 提交或重置字段，继续使用同一套校验与 Go 业务端点。容器由公开 element.Renderer 提供。", Content: custom},
		contact,
		{ID: "form-component-transparent", Title: "普通布局中的透明表单", Description: "字段直接放在普通布局中，保留局部主题、小尺寸与 filled 输入外观。表单不添加可见包装；提交、重置和程序赋值通过显式 Ref 完成。", Content: transparent},
		{ID: "form-component-nested", Title: "嵌套独立状态与透明成员名单", Description: "外层项目、联系人和负责人分别使用独立状态，即使字段名称相同也分别提交。成员名单由真实 Go ListRenderer 更新，新增、移动、刷新后保留当前姓名；移除工作区时清理对应控制器。", Wide: true, Content: datepickerNormalColumn(antgo.Region("form-component-workspace", workspace), button.New(button.Props{ID: "form-component-workspace-remove", OnClick: remove.Binding()}, antgo.Text("移除工作区")))},
	}, nil
}
