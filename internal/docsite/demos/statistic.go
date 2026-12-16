package demos

import (
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"time"
)

const StatisticExample = `statistic.New(statistic.Props{
    Title: content.Text("账户余额"),
    Value: 112893.12,
    Precision: option.Some(2.0),
    Prefix: content.Text("¥"),
})`

func StatisticScenarios() []Scenario {
	now := time.Now()
	return []Scenario{
		{ID: "statistic-price", Title: "金额与精度", Description: "按指定小数位显示数值，支持前缀、后缀和分组分隔符。", Content: statistic.New(statistic.Props{ID: "statistic-normal-price", Title: content.Text("账户余额"), Value: 112893.12, Precision: option.Some(2.0), Prefix: content.Text("¥")})},
		{ID: "statistic-value", Title: "数值与单位", Description: "展示业务指标及其单位。", Content: statistic.New(statistic.Props{ID: "statistic-normal-value", Title: content.Text("活跃用户"), Value: 12345, Suffix: content.Text("人")})},
		{ID: "statistic-loading", Title: "加载中", Description: "等待数据时使用骨架占位。", Content: statistic.New(statistic.Props{ID: "statistic-normal-loading", Title: content.Text("今日新增"), Loading: true})},
		{ID: "statistic-countdown", Title: "倒计时", Description: "显示距离目标时间的剩余时长。", Content: statistic.Timer(statistic.TimerProps{Props: statistic.Props{ID: "statistic-normal-countdown", Title: content.Text("活动开始倒计时"), Value: now.Add(2 * time.Hour)}, Type: statistic.CountDown})},
		{ID: "statistic-countup", Title: "正计时", Description: "显示自起始时间经过的时长。", Content: statistic.Timer(statistic.TimerProps{Props: statistic.Props{ID: "statistic-normal-countup", Title: content.Text("已运行时长"), Value: now.Add(-90*time.Minute - 5*time.Second)}, Type: statistic.CountUp})},
	}
}
