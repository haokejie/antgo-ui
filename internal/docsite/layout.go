package docsite

const layoutExample = `import "github.com/haokejie/antgo-ui/components/layout"

layout.New(layout.Props{HasSider: option.Some(true)},
    layout.Sider(layout.SiderProps{Collapsible: true, Breakpoint: layout.MD, CollapsedWidth: 0},
        antgo.Text("导航")),
    layout.New(layout.Props{},
        layout.Header(layout.PartProps{}, antgo.Text("标题")),
        layout.Content(layout.PartProps{}, antgo.Text("内容")),
        layout.Footer(layout.PartProps{}, antgo.Text("页脚"))),
)
// templ: @layout.New(layout.Props{HasSider: option.Some(true)}) { ... }
`
