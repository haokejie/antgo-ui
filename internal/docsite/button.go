package docsite

import (
	"fmt"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/reference"
	"github.com/haokejie/antgo-ui/theme"
)

type apiField = reference.Field
type apiEnum = reference.Enum
type apiValue = reference.Value

const buttonExample = `import (
    antgo "github.com/haokejie/antgo-ui"
    "github.com/haokejie/antgo-ui/components/button"
    "github.com/a-h/templ"
)

func SaveButton() templ.Component {
    return button.New(button.Props{Type: button.Primary}, antgo.Text("保存"))
}`

const buttonPartsExample = `button.New(button.Props{
    ClassNames: button.Semantic{Root: "save-button"},
    Styles: semantic.Styles{
        "content": {"font-weight": "600"},
    },
}, antgo.Text("保存"))`

const buttonTokenExample = `config.Provider(config.Props{
    Theme: &theme.Config{
        Components: map[string]theme.Component{
            "Button": {Token: theme.Token{"iconGap": 6, "fontWeight": 500}},
        },
    },
}, button.New(button.Props{Type: button.Primary}, antgo.Text("保存")))`

func buttonTypeAnchor(name string) string {
	switch name {
	case "button.LoadingConfig":
		return "#button-loading-config"
	case "button.Semantic":
		return "#button-semantic"
	case "event.Binding[button.Click]":
		return "#button-click"
	}
	for _, e := range buttonEnums {
		if name == e.Name {
			return "#enum-" + strings.TrimPrefix(name, "button.")
		}
	}
	return ""
}

// Only labels live here. Resolve the actual default values once when the docs server starts.
func buttonTokens() ([]apiField, error) {
	resolved, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		return nil, err
	}
	values := resolved.Components["Button"]
	if len(values) == 0 {
		return nil, fmt.Errorf("missing Button theme defaults")
	}
	labels := map[string]string{
		"fontWeight": "按钮文字的字重", "iconGap": "图标与文字之间的间距", "defaultShadow": "默认按钮阴影", "primaryShadow": "主按钮阴影", "dangerShadow": "危险按钮阴影",
		"primaryColor": "主按钮文字颜色", "dangerColor": "危险按钮文字颜色", "borderColorDisabled": "禁用状态的边框颜色", "defaultGhostColor": "默认幽灵按钮文字颜色", "ghostBg": "幽灵按钮背景色", "defaultGhostBorderColor": "默认幽灵按钮边框颜色",
		"groupBorderColor": "按钮组的分隔线颜色", "linkHoverBg": "链接按钮悬停背景色", "textTextColor": "文本按钮文字颜色", "textTextHoverColor": "文本按钮悬停文字颜色", "textTextActiveColor": "文本按钮按下时的文字颜色", "textHoverBg": "文本按钮悬停背景色",
		"defaultColor": "默认按钮文字颜色", "defaultBg": "默认按钮背景色", "defaultBorderColor": "默认按钮边框颜色", "defaultBorderColorDisabled": "默认按钮禁用时的边框颜色", "defaultHoverBg": "默认按钮悬停背景色", "defaultHoverColor": "默认按钮悬停文字颜色", "defaultHoverBorderColor": "默认按钮悬停边框颜色", "defaultActiveBg": "默认按钮按下时的背景色", "defaultActiveColor": "默认按钮按下时的文字颜色", "defaultActiveBorderColor": "默认按钮按下时的边框颜色",
		"solidTextColor": "实心按钮文字颜色", "defaultBgDisabled": "默认按钮禁用时的背景色", "dashedBgDisabled": "虚线按钮禁用时的背景色",
	}
	for suffix, size := range map[string]string{"": "中号", "SM": "小号", "LG": "大号"} {
		labels["paddingInline"+suffix] = size + "按钮的水平内边距"
		labels["paddingBlock"+suffix] = size + "按钮的垂直内边距"
		labels["contentFontSize"+suffix] = size + "按钮的字号"
		labels["contentLineHeight"+suffix] = size + "按钮的文字行高"
		labels["onlyIconSize"+suffix] = size + "纯图标按钮的图标大小"
	}
	rows := make([]apiField, 0, len(values))
	for name, value := range values {
		description := labels[name]
		if color, ok := strings.CutSuffix(name, "ShadowColor"); ok {
			description = color + " 预设色按钮的阴影"
		}
		if description == "" {
			return nil, fmt.Errorf("undocumented Button token %q", name)
		}
		var kind string
		switch value.(type) {
		case float64, int:
			kind = "数值"
		case string:
			kind = "string"
		default:
			return nil, fmt.Errorf("unexpected Button token %s: %T", name, value)
		}
		rows = append(rows, apiField{Name: name, Type: kind, Description: description, Default: fmt.Sprint(value)})
	}
	slices.SortFunc(rows, func(a, b apiField) int { return strings.Compare(a.Name, b.Name) })
	return rows, nil
}
