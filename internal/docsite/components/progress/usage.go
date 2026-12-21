package progressdemo

const progressExample = `percent := state.New("job-progress", float64(25))
progress.New(progress.Props{
    Type: progress.Circle,
    Bind: state.Bind(percent),
    Success: &progress.SuccessOptions{Percent: option.Some(float64(10))},
})
// 普通 Go 同步回调通过真实 SSR / Region 执行：
progress.New(progress.Props{
    Percent: option.Some(float64(60)),
    Format: func(p, success float64) content.Node {
        return content.Text(fmt.Sprintf("%.0f%%", p))
    },
})`
