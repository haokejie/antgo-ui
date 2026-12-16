package docsite

const flexExample = `import "github.com/haokejie/antgo-ui/components/flex"
import "github.com/haokejie/antgo-ui/element"

flex.New(flex.Props{
    Component: element.HTML("section"),
    Gap: "middle",
    Wrap: true,
    Justify: "space-between",
}, antgo.Text("直接子节点"))

// templ 同样直接提供 children：
// @flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12}) { ... }
`
