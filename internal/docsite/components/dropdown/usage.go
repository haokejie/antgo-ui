package dropdowndemo

const DropdownExample = `dropdown.New(dropdown.Props{
    Trigger: []dropdown.Trigger{dropdown.Click},
    Arrow: option.Some(true),
    RenderTrigger: dropdown.ButtonTrigger(button.Props{}),
    Child: content.Text("操作菜单"),
    Menu: &menu.Props{Items: []menu.Item{
        {Key: key.String("edit"), Label: content.Text("编辑")},
        {Key: key.String("copy"), Label: content.Text("复制")},
    }},
})`
