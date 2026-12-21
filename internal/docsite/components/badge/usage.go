package badgedemo

const badgeExample = `badge.New(badge.Props{
    Count: content.Number(5),
    ShowZero: option.Some(true),
}, antgo.Text("通知"))

badge.Ribbon(badge.RibbonProps{
    Text: content.Text("推荐"), Placement: badge.End,
}, antgo.Text("卡片内容"))`
