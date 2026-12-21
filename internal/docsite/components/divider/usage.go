package dividerdemo

const dividerExample = `import "example.com/shop/internal/antgo/components/divider"

divider.New(divider.Props{
    TitlePlacement: divider.Start,
    Variant: divider.Dashed,
    Size: config.Medium,
    Styles: semantic.Styles{"content": {"margin-inline-start": "12px"}},
}, antgo.Text("章节标题"))

// templ 同样通过 children 传递标题：
// @divider.New(divider.Props{Plain: true}) { 正文标题 }
`
