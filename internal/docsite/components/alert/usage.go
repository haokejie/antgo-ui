package alertdemo

const alertExample = `alert.New(alert.Props{
    Type: alert.Success,
    Title: content.Text("保存成功"),
    Description: content.Text("变更已保存。"),
    ShowIcon: option.Some(true),
    Close: &alert.CloseConfig{Attrs: templ.Attributes{"aria-label": "关闭提示"}},
})`
