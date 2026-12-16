package docsite

const buttonExample = `import "github.com/haokejie/antgo-ui/components/button"

button.New(button.Props{
    Color: "purple", Variant: button.Filled,
    Size: button.Large, Shape: button.Round,
}, antgo.Text("保存"))

// templ 使用同一 New / Props：
// @button.New(button.Props{Type: button.Primary}) { 保存 }

// 空 Go/templ fragment 也能明确保留内容身份：
button.New(button.Props{HasContent: option.Some(true), Icon: myIcon}, emptyFragment)
`
