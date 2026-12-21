package radiodemo

const radioExample = `selected := state.New[*string]("selected", nil)
radio.Group(radio.GroupProps[string]{
    Bind: state.Bind(selected),
    Options: []radio.GroupOption[string]{
        {Value: "a", Label: antgo.Text("选项 A")},
        {Value: "b", Label: antgo.Text("选项 B")},
    },
})`
