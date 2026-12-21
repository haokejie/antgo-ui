package borderbeamdemo

const BorderBeamExample = `borderbeam.New(borderbeam.Props{
    Count: option.Some(3.0),
    Duration: option.Some(8.0),
    Color: "#1677ff",
}, card.New(card.Props{
    Title: content.Text("边框光束"),
    Style: semantic.Style{"position": "relative"},
}, antgo.Text("真实的 Go 内容")))`
