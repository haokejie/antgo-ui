package listdemo

const ListExample = `list.New(list.Props[string]{
    DataSource: []string{"使用指南", "组件 API", "主题配置"},
    Bordered: true,
    RenderItem: func(title string, index int) templ.Component {
        return list.Item(list.ItemProps{},
            list.Meta(list.MetaProps{
                Title: content.Text(title),
                Description: content.Text("使用普通 Go / templ 内容"),
            }),
        )
    },
})`
