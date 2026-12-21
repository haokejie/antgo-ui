package griddemo

const gridExample = `import "example.com/shop/internal/antgo/components/grid"

grid.Row(grid.RowProps{Gutter: [2]any{16, 12}},
    grid.Col(grid.ColProps{XS: 24, MD: 12}, antgo.Text("左侧")),
    grid.Col(grid.ColProps{XS: 24, MD: 12}, antgo.Text("右侧")),
)
grid.Row(grid.RowProps{Wrap: option.Some(false)},
    grid.Col(grid.ColProps{Flex: "120px"}, antgo.Text("固定宽度")),
    grid.Col(grid.ColProps{Flex: "auto"}, antgo.Text("弹性宽度")),
)
// templ 使用相同组件，不添加专用子项包装。
// @grid.Row(grid.RowProps{Gutter: 16}) {
//     @grid.Col(grid.ColProps{Span: 12}) { 内容 }
// }
`
