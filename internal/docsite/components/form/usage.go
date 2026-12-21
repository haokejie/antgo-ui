package formdemo

const formExample = `ref := form.NewRef[Profile]("profile", option.Value[Profile]{})
form.New(form.Props[Profile]{Ref: ref, OnFinish: save.Binding()},
    form.Item(form.ItemProps{
        Name: form.Path("name"), Label: "姓名",
        Rules: []form.Rule{form.Required("请输入姓名")},
    }, input.New(input.Props{})),
    button.New(button.Props{HTMLType: button.Submit}, antgo.Text("提交")),
)
// save uses event.NewEndpoint[form.Submit[Profile]] and explicit routing.
// Missing fields stay absent until assigned. Ref.Values shares the state model.`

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
