package docsite

import (
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/demos"
)

type componentPage struct{ Path, Label string }

var componentPages = []componentPage{
	{"/components/affix", "Affix 固钉"},
	{"/components/alert", "Alert 警告提示"},
	{"/components/anchor", "Anchor 锚点"},
	{"/components/autocomplete", "AutoComplete 自动完成"},
	{"/components/avatar", "Avatar 头像"},
	{"/components/back-top", "BackTop 返回顶部"},
	{"/components/badge", "Badge 徽标数"},
	{"/components/border-beam", "BorderBeam 边框光束"},
	{"/components/breadcrumb", "Breadcrumb 面包屑"},
	{"/components/button", "Button 按钮"},
	{"/components/card", "Card 卡片"},
	{"/components/date-picker", "DatePicker 日期选择框"},
	{"/components/calendar", "Calendar 日历"},
	{"/components/carousel", "Carousel 走马灯"},
	{"/components/cascader", "Cascader 级联选择"},
	{"/components/checkbox", "Checkbox 多选框"},
	{"/components/collapse", "Collapse 折叠面板"},
	{"/components/color-picker", "ColorPicker 颜色选择器"},
	{"/components/descriptions", "Descriptions 描述列表"},
	{"/components/divider", "Divider 分割线"},
	{"/components/drawer", "Drawer 抽屉"},
	{"/components/dropdown", "Dropdown 下拉菜单"},
	{"/components/empty", "Empty 空状态"},
	{"/components/flex", "Flex 弹性布局"},
	{"/components/float-button", "FloatButton 悬浮按钮"},
	{"/components/form", "Form 表单"},
	{"/components/grid", "Grid 栅格"},
	{"/components/image", "Image 图片"},
	{"/components/input", "Input 输入框"},
	{"/components/input-number", "InputNumber 数字输入框"},
	{"/components/layout", "Layout 布局"},
	{"/components/list", "List 列表"},
	{"/components/listy", "Listy 长列表"},
	{"/components/masonry", "Masonry 瀑布流"},
	{"/components/menu", "Menu 导航菜单"},
	{"/components/mentions", "Mentions 提及"},
	{"/components/message", "Message 全局提示"},
	{"/components/modal", "Modal 对话框"},
	{"/components/app", "App 包裹组件"},
	{"/components/notification", "Notification 通知提醒框"},
	{"/components/pagination", "Pagination 分页"},
	{"/components/popconfirm", "Popconfirm 气泡确认框"},
	{"/components/popover", "Popover 气泡卡片"},
	{"/components/progress", "Progress 进度条"},
	{"/components/qr-code", "QRCode 二维码"},
	{"/components/radio", "Radio 单选框"},
	{"/components/rate", "Rate 评分"},
	{"/components/result", "Result 结果页"},
	{"/components/segmented", "Segmented 分段选择器"},
	{"/components/select", "Select 选择器"},
	{"/components/skeleton", "Skeleton 骨架屏"},
	{"/components/slider", "Slider 滑动输入条"},
	{"/components/space", "Space 间距"},
	{"/components/spin", "Spin 加载中"},
	{"/components/splitter", "Splitter 分隔面板"},
	{"/components/statistic", "Statistic 统计数值"},
	{"/components/steps", "Steps 步骤条"},
	{"/components/switch", "Switch 开关"},
	{"/components/table", "Table 表格"},
	{"/components/tabs", "Tabs 标签页"},
	{"/components/tag", "Tag 标签"},
	{"/components/time-picker", "TimePicker 时间选择框"},
	{"/components/timeline", "Timeline 时间轴"},
	{"/components/tooltip", "Tooltip 文字提示"},
	{"/components/tour", "Tour 漫游式引导"},
	{"/components/transfer", "Transfer 穿梭框"},
	{"/components/tree", "Tree 树形控件"},
	{"/components/tree-select", "TreeSelect 树选择"},
	{"/components/typography", "Typography 排版"},
	{"/components/upload", "Upload 上传"},
	{"/components/watermark", "Watermark 水印"},
}

func (p componentPage) active(route string) bool {
	return route == p.Path || strings.HasPrefix(route, p.Path+"/")
}

func isComponentPage(route string) bool {
	for _, page := range componentPages {
		if page.active(route) {
			return true
		}
	}
	return false
}

func documentRoutes() []string {
	routes := []string{"/", "/getting-started", "/runtime", "/regions", "/themes", "/themes/region", "/themes/go", "/themes/css-vars", "/configuration", "/configuration/variants", "/configuration/components", "/configuration/warnings", "/configuration/csp", "/configuration/token-warnings", "/configuration/style-precision", "/components/spin/defaults", "/conformance"}
	for _, page := range componentPages {
		routes = append(routes, page.Path)
	}
	return routes
}

// Existing links use the component name and a short suffix. Keep that match
// ahead of a literal scene ID, and only accept other suffixes when unique.
func componentExample(route, selected string, scenes []demos.Scenario) (demos.Scenario, bool) {
	legacy := strings.ReplaceAll(strings.TrimPrefix(route, "/components/"), "-", "") + "-" + selected
	var exact, short demos.Scenario
	suffixes := 0
	for _, scene := range scenes {
		if scene.ID == legacy {
			return scene, true
		}
		if scene.ID == selected {
			exact = scene
		}
		if _, suffix, ok := strings.Cut(scene.ID, "-"); ok && suffix == selected {
			short = scene
			suffixes++
		}
	}
	if exact.ID != "" {
		return exact, true
	}
	if suffixes == 1 {
		return short, true
	}
	return demos.Scenario{}, false
}
