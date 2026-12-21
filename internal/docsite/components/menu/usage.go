package menudemo

const MenuExample = `menu.New(menu.Props{
    Mode: menu.Inline,
    DefaultSelectedKeys: option.Some([]string{"overview"}),
    DefaultOpenKeys: option.Some([]string{"workspace"}),
    Items: []menu.Item{
        {Key: key.String("overview"), Label: content.Text("概览")},
        {Key: key.String("workspace"), Label: content.Text("工作空间"),
         Children: []menu.Item{
             {Key: key.String("projects"), Label: content.Text("项目")},
             {Key: key.String("members"), Label: content.Text("成员")},
         }},
    },
})`
