package demos

import (
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
)

const SegmentedExample = `segmented.New(segmented.Props[string]{
    Options: segmented.Values("每日", "每周", "每月"),
    DefaultValue: option.Some("每周"),
})`

func SegmentedScenarios() []Scenario {
	return []Scenario{
		{ID: "segmented-basic", Title: "基本用法", Description: "点击或使用方向键切换选项。", Content: segmented.New(segmented.Props[string]{ID: "segmented-normal", Options: segmented.Values("每日", "每周", "每月"), DefaultValue: option.Some("每周")})},
		{ID: "segmented-disabled", Title: "禁用选项", Description: "不可用的选项不会响应选择。", Content: segmented.New(segmented.Props[string]{ID: "segmented-normal-disabled", Options: []segmented.Option[string]{{Value: "overview", Label: content.Text("概览")}, {Value: "detail", Label: content.Text("明细")}, {Value: "archive", Label: content.Text("归档"), Disabled: true}}})},
		{ID: "segmented-round", Title: "圆形与小尺寸", Description: "紧凑的切换器适合工具栏，也可撑满容器宽度。", Wide: true, Content: segmented.New(segmented.Props[string]{ID: "segmented-normal-round", Options: segmented.Values("待处理", "进行中", "已完成"), Shape: segmented.Round, Size: config.Small, Block: true})},
		{ID: "segmented-vertical", Title: "纵向与图标", Description: "标签、图标和提示说明可以组合使用。", Content: segmented.New(segmented.Props[string]{ID: "segmented-normal-vertical", Orientation: segmented.Vertical, Options: []segmented.Option[string]{{Value: "list", Label: content.Text("列表视图"), Icon: content.View(icons.BarsOutlined()), Tooltip: "按行查看所有项目"}, {Value: "grid", Label: content.Text("网格视图"), Icon: content.View(icons.AppstoreOutlined()), Tooltip: "以卡片查看所有项目"}}})},
	}
}
