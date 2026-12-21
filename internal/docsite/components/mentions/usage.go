package mentionsdemo

const MentionsExample = `message := state.New("message", "")
mentions.New(mentions.Props{
    Ref: mentions.NewRef("message-input"),
    Bind: state.Bind(message),
    Placeholder: "输入 @ 选择成员",
    Options: []mentions.Option{
        {Value: option.Some("alice"), Label: content.Text("Alice · 设计")},
        {Value: option.Some("bob"), Label: content.Text("Bob · 开发")},
    },
})`
