package demos

import (
	"fmt"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const SelectExample = `city := state.New("city", (*string)(nil))
selectbox.New(selectbox.Props[*string]{
    ID: "city-picker",
    Bind: state.Bind(city),
    AllowClear: true,
    Placeholder: "请选择城市",
    Options: []selectbox.Option{
        {Value: "beijing", Label: content.Text("北京")},
        {Value: "shanghai", Label: content.Text("上海")},
    },
})`

func SelectBoxes() []Scenario {
	choices := []selectbox.Option{
		{Label: content.Text("常用城市"), Options: []selectbox.Option{
			{Value: "beijing", Label: content.Text("北京")},
			{Value: "shanghai", Label: content.Text("上海")},
			{Value: "hangzhou", Label: content.Text("杭州"), Disabled: true},
		}},
		{Value: "shenzhen", Label: content.Text("深圳")},
	}
	large := make([]selectbox.Option, 10000)
	for i := range large {
		large[i] = selectbox.Option{Value: fmt.Sprintf("option-%d", i), Label: content.Text(fmt.Sprintf("选项 %d", i))}
	}
	return []Scenario{
		{ID: "select-basic", Title: "单选", Description: "使用鼠标或方向键选择城市，也可以清空。", Content: selectbox.New(selectbox.Props[*string]{ID: "select83-basic", Options: choices, AllowClear: true, Placeholder: "请选择城市", Style: semantic.Style{"width": "240px", "max-width": "100%"}})},
		{ID: "select-search", Title: "搜索与分组", Description: "输入文字筛选城市；禁用选项保留在列表中。", Content: selectbox.New(selectbox.Props[*string]{ID: "select83-search", Options: choices, ShowSearch: option.Some(true), OptionFilterProp: []string{"label"}, AllowClear: true, Placeholder: "输入城市名称", Style: semantic.Style{"width": "240px", "max-width": "100%"}})},
		{ID: "select-multiple", Title: "多选", Description: "选择多座城市，使用标签上的关闭按钮移除，也可以在空搜索框中按退格键移除最后一项。", Content: selectbox.New(selectbox.Props[[]string]{ID: "select83-multiple", Options: choices, Mode: selectbox.Multiple, Bind: state.Bind(state.New("select83-cities", []string{"beijing"})), OptionFilterProp: []string{"label"}, AllowClear: true, Placeholder: "选择多个城市", Style: semantic.Style{"width": "360px", "max-width": "100%"}})},
		{ID: "select-tags", Title: "自定义标签", Description: "输入文字并按回车创建标签，也可以使用逗号或分号分隔。", Content: selectbox.New(selectbox.Props[[]string]{ID: "select83-tags", Mode: selectbox.Tags, TokenSeparators: []string{",", ";"}, AllowClear: true, Placeholder: "输入标签", Style: semantic.Style{"width": "360px", "max-width": "100%"}})},
		{ID: "select-virtual", Title: "大量选项", Description: "列表包含 10,000 个选项，滚动时只创建当前可见窗口中的选项元素。", Wide: true, Content: selectbox.New(selectbox.Props[*string]{ID: "select83-virtual", Options: large, ShowSearch: option.Some(true), Placeholder: "选择选项", Style: semantic.Style{"width": "280px", "max-width": "100%"}})},
	}
}
