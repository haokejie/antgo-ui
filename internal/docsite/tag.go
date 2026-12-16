package docsite

const tagExample = `selected := state.New[*string]("selected", nil)
tag.New(tag.Props{Color: option.Some("blue"), Closable: option.Some(true)}, antgo.Text("标签"))
tag.Checkable(tag.CheckableProps{Checked: option.Some(false)}, antgo.Text("完全受控"))
tag.Group(tag.GroupProps[string]{
    Bind: state.Bind(selected),
    Options: []tag.GroupOption[string]{{Value: "go", Label: antgo.Text("Go")}, {Value: "templ", Label: antgo.Text("templ")}},
})`
