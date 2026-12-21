package spindemo

var spinExample = `loading := state.New("loading", false)
spin.New(spin.Props{
    Bind: state.Bind(loading), Delay: 300,
    Description: content.Text("正在加载…"),
}, antgo.Text("正文始终保留"))`
