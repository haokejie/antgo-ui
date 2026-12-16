package demos

import (
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const SelectDataExample = `selectbox.New(selectbox.Props[*string]{
    FieldNames: selectbox.FieldNames{Value: "code", Label: "name", Options: "cities", GroupLabel: "region"},
    ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"name", "pinyin"}},
    Options: []selectbox.Option{{
        Data: map[string]any{"region": "华东"},
        Options: []selectbox.Option{
            {Data: map[string]any{"code": "hz", "name": "杭州", "pinyin": "hangzhou"}},
            {Data: map[string]any{"code": "sh", "name": "上海", "pinyin": "shanghai"}},
        },
    }},
})`

// The data record can also be a JSON-serializable application DTO. Its original
// fields remain available to search rules and selection callbacks.
func SelectDataMapping() Scenario {
	selected := "hz"
	return Scenario{
		ID: "select-data-mapping", Title: "自定义数据字段",
		Description: "直接使用业务数据字段，输入城市名称或拼音搜索。选择事件保留原始选项信息。",
		Content: selectbox.New(selectbox.Props[*string]{
			ID: "select88-data", FieldNames: selectbox.FieldNames{Value: "code", Label: "name", Options: "cities", GroupLabel: "region"},
			DefaultValue: option.Some(&selected), AllowClear: true, Placeholder: "输入城市名称或拼音",
			ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"name", "pinyin"}},
			Style:      semantic.Style{"width": "320px", "max-width": "100%"},
			Options: []selectbox.Option{{
				Data: map[string]any{"region": "华东"},
				Options: []selectbox.Option{
					{Data: map[string]any{"code": "hz", "name": "杭州", "pinyin": "hangzhou"}},
					{Data: map[string]any{"code": "sh", "name": "上海", "pinyin": "shanghai"}},
					{Data: map[string]any{"code": "nj", "name": "南京", "pinyin": "nanjing"}},
				},
			}},
		}),
	}
}
