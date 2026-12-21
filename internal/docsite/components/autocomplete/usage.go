package autocompletedemo

const AutoCompleteExample = `query := state.New("query", "")
autocomplete.New(autocomplete.Props[string]{
    Ref: autocomplete.NewRef("query-input"),
    Bind: state.Bind(query),
    Placeholder: "输入任意文字或选择建议",
    Options: []autocomplete.Option{
        {Value: "Button", Label: content.Text("Button 按钮")},
        {Value: "Select", Label: content.Text("Select 选择器")},
    },
})`
