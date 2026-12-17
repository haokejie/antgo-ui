package demos

import (
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos/buttondemo"
	"github.com/haokejie/antgo-ui/internal/icons"
)

// Button follows the public demos in components/button/index.zh-CN.md at the pinned version.
func Button(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	placement, err := buttondemo.IconPlacement(mux, app, buttonSearchIcon())
	if err != nil {
		return nil, err
	}
	size, err := buttondemo.Size(mux, app, icons.Builtin("download", nil))
	if err != nil {
		return nil, err
	}
	loading, err := buttondemo.Loading(mux, app, poweroffIcon(), syncIcon())
	if err != nil {
		return nil, err
	}
	return []Scenario{
		{ID: "button-demo-basic", Title: "语法糖", Description: "通过 Type 设置主按钮、默认按钮、虚线按钮、文本按钮和链接按钮。同一操作区域建议只放一个主按钮。", Content: buttondemo.Basic()},
		{ID: "button-demo-color-variant", Title: "颜色与变体", Description: "组合使用 Color 和 Variant，让同一种颜色呈现六种不同的按钮外观。", Content: buttondemo.ColorVariant()},
		{ID: "button-demo-icon", Title: "按钮图标", Description: "通过 Icon 添加图标。只有图标时，可以用 Tooltip 提示按钮的用途。", Content: buttondemo.Icon(buttonSearchIcon(), "")},
		{ID: "button-demo-icon-placement", Title: "按钮图标位置", Description: "将 IconPlacement 设为 start 或 end，调整图标在文字前后的位置。", Content: placement},
		{ID: "button-demo-size", Title: "按钮尺寸", Description: "按钮有大、中、小三种尺寸。未设置 Size 时，默认使用 medium。", Content: size},
		{ID: "button-demo-disabled", Title: "不可用状态", Description: "设置 Disabled 后，按钮会呈现禁用样式，无法点击或跳转。", Content: buttondemo.Disabled()},
		{ID: "button-demo-loading", Title: "加载中状态", Description: "点击第二行的按钮，查看 3 秒的加载效果。最后两个按钮共用加载状态，分别使用默认和自定义图标。", Content: loading},
		{ID: "button-demo-multiple", Title: "多个按钮组合", Description: "突出一个主操作，将次要操作放在旁边。操作较多时，可将更多选项收进下拉菜单。", Content: buttondemo.Multiple(icons.Builtin("ellipsis", nil))},
		{ID: "button-demo-ghost", Title: "幽灵按钮", Description: "Ghost 让按钮背景透明，适合放在有颜色的背景上。", Content: buttondemo.Ghost()},
		{ID: "button-demo-danger", Title: "危险按钮", Description: "使用 Danger 标记删除等有风险的操作，可搭配不同的按钮类型。", Content: buttondemo.Danger()},
		{ID: "button-demo-block", Title: "Block 按钮", Description: "设置 Block 后，按钮宽度会随父容器伸展。", Content: buttondemo.Block()},
		{ID: "button-demo-linear-gradient", Title: "渐变按钮", Description: "通过 ConfigProvider 自定义主按钮的渐变背景。悬停时恢复主题色。", Content: buttondemo.LinearGradient(antDesignIcon())},
		{ID: "button-demo-wave", Title: "自定义按钮波纹", Description: "点击按钮，对比关闭波纹、默认波纹、内扩散、摇摆和彩色波纹。", Content: buttondemo.Wave()},
		{ID: "button-demo-chinese-space", Title: "移除两个汉字之间的空格", Description: "按钮默认在两个汉字之间添加间距。将 AutoInsertSpace 设为 false 可以关闭。", Content: buttondemo.ChineseSpace()},
		{ID: "button-demo-custom-disabled-bg", Title: "自定义禁用样式背景", Description: "用 defaultBgDisabled 和 dashedBgDisabled 分别设置默认按钮和虚线按钮的禁用背景色。", Content: buttondemo.CustomDisabledBG()},
		{ID: "button-demo-style-class", Title: "自定义语义结构的样式和类", Description: "通过 ClassNames 和 Styles 设置各部位的样式，也可以用 ResolveSemantic 按按钮属性返回样式。", Content: buttondemo.StyleClass()},
	}, nil
}

// PoweroffOutlined from @ant-design/icons-svg (MIT).
func poweroffIcon() templ.Component {
	return templ.Raw(`<span class="anticon anticon-poweroff" role="img" aria-label="poweroff"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor" focusable="false" aria-hidden="true"><path d="M705.6 124.9a8 8 0 00-11.6 7.2v64.2c0 5.5 2.9 10.6 7.5 13.6a352.2 352.2 0 0162.2 49.8c32.7 32.8 58.4 70.9 76.3 113.3a355 355 0 0127.9 138.7c0 48.1-9.4 94.8-27.9 138.7a355.92 355.92 0 01-76.3 113.3 353.06 353.06 0 01-113.2 76.4c-43.8 18.6-90.5 28-138.5 28s-94.7-9.4-138.5-28a353.06 353.06 0 01-113.2-76.4A355.92 355.92 0 01184 650.4a355 355 0 01-27.9-138.7c0-48.1 9.4-94.8 27.9-138.7 17.9-42.4 43.6-80.5 76.3-113.3 19-19 39.8-35.6 62.2-49.8 4.7-2.9 7.5-8.1 7.5-13.6V132c0-6-6.3-9.8-11.6-7.2C178.5 195.2 82 339.3 80 506.3 77.2 745.1 272.5 943.5 511.2 944c239 .5 432.8-193.3 432.8-432.4 0-169.2-97-315.7-238.4-386.7zM480 560h64c4.4 0 8-3.6 8-8V88c0-4.4-3.6-8-8-8h-64c-4.4 0-8 3.6-8 8v464c0 4.4 3.6 8 8 8z"></path></svg></span>`)
}

// SyncOutlined from @ant-design/icons-svg (MIT).
func syncIcon() templ.Component {
	return templ.Raw(`<span class="anticon anticon-sync anticon-spin" role="img" aria-label="sync"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor" focusable="false" aria-hidden="true"><path d="M168 504.2c1-43.7 10-86.1 26.9-126 17.3-41 42.1-77.7 73.7-109.4S337 212.3 378 195c42.4-17.9 87.4-27 133.9-27s91.5 9.1 133.8 27A341.5 341.5 0 01755 268.8c9.9 9.9 19.2 20.4 27.8 31.4l-60.2 47a8 8 0 003 14.1l175.7 43c5 1.2 9.9-2.6 9.9-7.7l.8-180.9c0-6.7-7.7-10.5-12.9-6.3l-56.4 44.1C765.8 155.1 646.2 92 511.8 92 282.7 92 96.3 275.6 92 503.8a8 8 0 008 8.2h60c4.4 0 7.9-3.5 8-7.8zm756 7.8h-60c-4.4 0-7.9 3.5-8 7.8-1 43.7-10 86.1-26.9 126-17.3 41-42.1 77.8-73.7 109.4A342.45 342.45 0 01512.1 856a342.24 342.24 0 01-243.2-100.8c-9.9-9.9-19.2-20.4-27.8-31.4l60.2-47a8 8 0 00-3-14.1l-175.7-43c-5-1.2-9.9 2.6-9.9 7.7l-.7 181c0 6.7 7.7 10.5 12.9 6.3l56.4-44.1C258.2 868.9 377.8 932 512.2 932c229.2 0 415.5-183.7 419.8-411.8a8 8 0 00-8-8.2z"></path></svg></span>`)
}

// AntDesignOutlined from @ant-design/icons-svg (MIT).
func antDesignIcon() templ.Component {
	return templ.Raw(`<span class="anticon anticon-ant-design" role="img" aria-label="ant-design"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor" focusable="false" aria-hidden="true"><path d="M716.3 313.8c19-18.9 19-49.7 0-68.6l-69.9-69.9.1.1c-18.5-18.5-50.3-50.3-95.3-95.2-21.2-20.7-55.5-20.5-76.5.5L80.9 474.2a53.84 53.84 0 000 76.4L474.6 944a54.14 54.14 0 0076.5 0l165.1-165c19-18.9 19-49.7 0-68.6a48.7 48.7 0 00-68.7 0l-125 125.2c-5.2 5.2-13.3 5.2-18.5 0L189.5 521.4c-5.2-5.2-5.2-13.3 0-18.5l314.4-314.2c.4-.4.9-.7 1.3-1.1 5.2-4.1 12.4-3.7 17.2 1.1l125.2 125.1c19 19 49.8 19 68.7 0zM408.6 514.4a106.3 106.2 0 10212.6 0 106.3 106.2 0 10-212.6 0zm536.2-38.6L821.9 353.5c-19-18.9-49.8-18.9-68.7.1a48.4 48.4 0 000 68.6l83 82.9c5.2 5.2 5.2 13.3 0 18.5l-81.8 81.7a48.4 48.4 0 000 68.6 48.7 48.7 0 0068.7 0l121.8-121.7a53.93 53.93 0 00-.1-76.4z"></path></svg></span>`)
}
