package spacedemo

const spaceExample = `import "example.com/shop/internal/antgo/components/space"
import "example.com/shop/internal/antgo/content"

space.New(space.Props{Size: [2]any{12, 20}, Separator: content.Text("|")},
    antgo.Text("第一项"),
    button.New(button.Props{}, antgo.Text("第二项")),
)

// templ：显式逻辑边界，只执行各 body 一次。
// @space.New(space.Props{}) {
//     @space.Child() { <span>项目</span> }
//     @space.Child() { @button.New(button.Props{}) { 操作 } }
// }

space.Compact(space.CompactProps{Size: config.Small},
    space.Addon(space.AddonProps{}, antgo.Text("https://")),
    input.New(input.Props{Placeholder: "example.com"}),
)
`
