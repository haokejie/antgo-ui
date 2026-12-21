package icondemo

const iconExample = `import (
    "example.com/shop/internal/antgo/icons"
    "example.com/shop/internal/antgo/components/button"
    antgo "example.com/shop/internal/antgo"
)

button.New(button.Props{
    Icon: icons.SearchOutlined(),
}, antgo.Text("搜索"))`
