package demos

import (
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos/buttondemo"
)

// Button follows the public demos in components/button/index.zh-CN.md at the pinned version.
func Button(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	placement := buttondemo.IconPlacement()
	size := buttondemo.Size()
	loading := buttondemo.Loading()
	return []Scenario{
		{ID: "button-demo-basic", Title: "语法糖", Description: "通过 Type 设置主按钮、默认按钮、虚线按钮、文本按钮和链接按钮。同一操作区域建议只放一个主按钮。", Content: buttondemo.Basic()},
		{ID: "button-demo-color-variant", Title: "颜色与变体", Description: "组合使用 Color 和 Variant，让同一种颜色呈现六种不同的按钮外观。", Content: buttondemo.ColorVariant()},
		{ID: "button-demo-icon", Title: "按钮图标", Description: "通过 Icon 添加图标。只有图标时，可以用 Tooltip 提示按钮的用途。", Content: buttondemo.Icon("")},
		{ID: "button-demo-icon-placement", Title: "按钮图标位置", Description: "将 IconPlacement 设为 start 或 end，调整图标在文字前后的位置。", Content: placement},
		{ID: "button-demo-size", Title: "按钮尺寸", Description: "按钮有大、中、小三种尺寸。未设置 Size 时，默认使用 medium。", Content: size},
		{ID: "button-demo-disabled", Title: "不可用状态", Description: "设置 Disabled 后，按钮会呈现禁用样式，无法点击或跳转。", Content: buttondemo.Disabled()},
		{ID: "button-demo-loading", Title: "加载中状态", Description: "点击第二行的按钮，查看 3 秒的加载效果。最后两个按钮共用加载状态，分别使用默认和自定义图标。", Content: loading},
		{ID: "button-demo-multiple", Title: "多个按钮组合", Description: "突出一个主操作，将次要操作放在旁边。操作较多时，可将更多选项收进下拉菜单。", Content: buttondemo.Multiple()},
		{ID: "button-demo-ghost", Title: "幽灵按钮", Description: "Ghost 让按钮背景透明，适合放在有颜色的背景上。", Content: buttondemo.Ghost()},
		{ID: "button-demo-danger", Title: "危险按钮", Description: "使用 Danger 标记删除等有风险的操作，可搭配不同的按钮类型。", Content: buttondemo.Danger()},
		{ID: "button-demo-block", Title: "Block 按钮", Description: "设置 Block 后，按钮宽度会随父容器伸展。", Content: buttondemo.Block()},
		{ID: "button-demo-linear-gradient", Title: "渐变按钮", Description: "通过 ConfigProvider 自定义主按钮的渐变背景。悬停时恢复主题色。", Content: buttondemo.LinearGradient()},
		{ID: "button-demo-wave", Title: "自定义按钮波纹", Description: "点击按钮，对比关闭波纹、默认波纹、内扩散、摇摆和彩色波纹。", Content: buttondemo.Wave()},
		{ID: "button-demo-chinese-space", Title: "移除两个汉字之间的空格", Description: "按钮默认在两个汉字之间添加间距。将 AutoInsertSpace 设为 false 可以关闭。", Content: buttondemo.ChineseSpace()},
		{ID: "button-demo-custom-disabled-bg", Title: "自定义禁用样式背景", Description: "用 defaultBgDisabled 和 dashedBgDisabled 分别设置默认按钮和虚线按钮的禁用背景色。", Content: buttondemo.CustomDisabledBG()},
		{ID: "button-demo-style-class", Title: "自定义语义结构的样式和类", Description: "通过 ClassNames 和 Styles 设置各部位的样式，也可以用 ResolveSemantic 按按钮属性返回样式。", Content: buttondemo.StyleClass()},
	}, nil
}
