package docsite

const skeletonExample = `import "github.com/haokejie/antgo-ui/components/skeleton"
import "github.com/haokejie/antgo-ui/icons"

skeleton.New(skeleton.Props{Avatar: true, Active: true},
    antgo.Text("加载完成后才执行的内容"),
)
skeleton.New(skeleton.Props{Loading: option.Some(false)},
    input.New(input.Props{Placeholder: "已加载"}),
)
skeleton.Button(skeleton.ElementProps{Size: "small", Shape: "round", Block: true})
skeleton.Node(skeleton.ElementProps{}, icons.DotChartOutlined())

// templ 与普通 Go 共用同一实现。
// @skeleton.New(skeleton.Props{Loading: option.Some(false)}) {
//     <article>真实内容</article>
// }
`
