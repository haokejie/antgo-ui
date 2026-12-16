package demos

import (
	"github.com/haokejie/antgo-ui/components/descriptions"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
)

const DescriptionsExample = `descriptions.New(descriptions.Props{
    Title: content.Text("账户信息"),
    Bordered: true,
    Column: descriptions.Responsive[int]{
        descriptions.XS: 1, descriptions.MD: 2, descriptions.LG: 3,
    },
    Items: []descriptions.Item{
        {Label: content.Text("姓名"), Content: content.Text("陈小明")},
        {Label: content.Text("邮箱"), Content: content.Text("xiaoming@example.com")},
        {Label: content.Text("地址"), Content: content.Text("上海市"), Span: descriptions.Filled},
    },
})`

func DescriptionsScenarios() []Scenario {
	items := []descriptions.Item{
		{Label: content.Text("姓名"), Content: content.Text("陈小明")},
		{Label: content.Text("邮箱"), Content: content.Text("xiaoming@example.com")},
		{Label: content.Text("状态"), Content: content.Text("已激活")},
		{Label: content.Text("联系地址"), Content: content.Text("上海市徐汇区"), Span: descriptions.Filled},
	}
	return []Scenario{
		{ID: "descriptions-basic", Title: "基本描述列表", Description: "将一组相关信息以标签和值的形式清晰排列。", Content: descriptions.New(descriptions.Props{ID: "descriptions-normal", Title: content.Text("账户信息"), Extra: content.Text("最近更新：今天"), Items: items})},
		{ID: "descriptions-bordered", Title: "带边框", Description: "用于详情页；最后一项自动填满当前行的剩余空间。", Wide: true, Content: descriptions.New(descriptions.Props{ID: "descriptions-normal-bordered", Title: content.Text("账户详情"), Bordered: true, Items: items})},
		{ID: "descriptions-vertical", Title: "纵向布局", Description: "标签与内容上下排列，小尺寸适合紧凑区域。", Wide: true, Content: descriptions.New(descriptions.Props{ID: "descriptions-normal-vertical", Layout: descriptions.Vertical, Size: config.Small, Bordered: true, Items: items})},
		{ID: "descriptions-responsive", Title: "响应式列数", Description: "根据视口宽度显示一列、两列或三列，适应手机和桌面详情页。", Wide: true, Content: descriptions.New(descriptions.Props{ID: "descriptions-normal-responsive", Title: content.Text("响应式账户信息"), Bordered: true, Column: descriptions.Responsive[int]{descriptions.XS: 1, descriptions.MD: 2, descriptions.LG: 3}, Items: items})},
	}
}
