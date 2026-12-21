package emptydemo

const emptyExample = `import "example.com/shop/internal/antgo/components/empty"
import "example.com/shop/internal/antgo/content"

empty.New(empty.Props{
    Image: empty.PresentedImageSimple(),
    Description: content.Text("还没有项目"),
}, antgo.Text("创建第一个项目"))

// templ 使用相同组件与 children：
// @empty.New(empty.Props{Description: content.Text("暂无数据")}) { ... }
// content.Bool(false) 隐藏；content.Number(0) 保留数值零。
`
