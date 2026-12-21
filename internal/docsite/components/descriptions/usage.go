package descriptionsdemo

const DescriptionsExample = `descriptions.New(descriptions.Props{
    Title: content.Text("账户信息"),
    Bordered: true,
    Column: descriptions.Responsive[int]{
        descriptions.XS: 1, descriptions.MD: 2, descriptions.LG: 3,
    },
    Items: []descriptions.Item{
        {Label: content.Text("姓名"), Content: content.Text("陈小明")},
        {Label: content.Text("邮箱"), Content: content.Text("xiaoming@example.com")},
        {Label: content.Text("地址"), Content: content.Text("上海市"), Span: descriptions.Filled},
    },
})`
