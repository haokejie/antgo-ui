package splitterdemo

const SplitterExample = `splitter.New(splitter.Props{
    Style: semantic.Style{"height": "200px"},
},
    splitter.Panel(splitter.PanelProps{
        DefaultSize: "40%", Min: "20%", Max: "70%",
    }, antgo.Text("左侧面板")),
    splitter.Panel(splitter.PanelProps{}, antgo.Text("右侧面板")),
)`
