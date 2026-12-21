package carddemo

const cardExample = `card.New(card.Props{
    Title: content.Text("项目概览"),
    Extra: content.Text("更多"),
    Actions: []content.Node{content.Text("编辑"), content.Text("分享")},
}, card.Meta(card.MetaProps{
    Title: content.Text("AntGo UI"),
    Description: content.Text("Go 与 templ 内容"),
}))`

const cardTabsExample = `card.New(card.Props{
    ID: "project-card",
    TabList: []card.TabItem{
        {Key: "overview", Label: content.Text("概览"), Body: content.Text("概览内容")},
        {Key: "details", Label: content.Text("详情"), Body: content.Text("详情内容")},
    },
    DefaultActiveTabKey: option.Some("overview"),
    TabBarExtraContent: tabs.Extra{Right: content.Text("操作")},
    TabProps: &tabs.Props{Size: config.Small},
}, antgo.Text("独立卡片正文"))`
