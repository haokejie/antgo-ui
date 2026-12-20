package docsite

import (
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/demos"
)

type componentPage struct{ Path, Label string }

type pageGroup struct {
	Title string
	Pages []componentPage
}

const overviewRoute = "/components/overview"

var guideGroups = []pageGroup{
	{"开始使用", []componentPage{
		{"/getting-started", "快速开始"},
		{"/configuration/csp", "CSP 接入"},
	}},
	{"交互与数据", []componentPage{
		{"/rendering", "渲染模式"},
		{"/runtime", "状态与事件"},
		{"/regions", "局部更新"},
	}},
	{"主题定制", []componentPage{
		{"/themes", "内置主题"},
		{"/themes/go", "Go 自定义算法"},
		{"/themes/region", "局部主题更新"},
		{"/themes/css-vars", "CSS 变量"},
		{"/configuration/token-warnings", "主题 Token 诊断"},
	}},
	{"全局配置", []componentPage{
		{"/configuration", "通用配置"},
		{"/configuration/components", "根组件配置"},
		{"/configuration/variants", "外观与继承"},
		{"/configuration/warnings", "开发诊断"},
	}},
}

var componentGroups = []pageGroup{
	{"通用", []componentPage{
		{"/components/button", "Button 按钮"},
		{"/components/float-button", "FloatButton 悬浮按钮"},
		{"/components/icon", "Icon 图标"},
		{"/components/typography", "Typography 排版"},
	}},
	{"布局", []componentPage{
		{"/components/divider", "Divider 分割线"},
		{"/components/flex", "Flex 弹性布局"},
		{"/components/grid", "Grid 栅格"},
		{"/components/layout", "Layout 布局"},
		{"/components/masonry", "Masonry 瀑布流"},
		{"/components/space", "Space 间距"},
		{"/components/splitter", "Splitter 分隔面板"},
	}},
	{"导航", []componentPage{
		{"/components/anchor", "Anchor 锚点"},
		{"/components/breadcrumb", "Breadcrumb 面包屑"},
		{"/components/dropdown", "Dropdown 下拉菜单"},
		{"/components/menu", "Menu 导航菜单"},
		{"/components/pagination", "Pagination 分页"},
		{"/components/steps", "Steps 步骤条"},
		{"/components/tabs", "Tabs 标签页"},
	}},
	{"数据录入", []componentPage{
		{"/components/autocomplete", "AutoComplete 自动完成"},
		{"/components/cascader", "Cascader 级联选择"},
		{"/components/checkbox", "Checkbox 多选框"},
		{"/components/color-picker", "ColorPicker 颜色选择器"},
		{"/components/date-picker", "DatePicker 日期选择框"},
		{"/components/form", "Form 表单"},
		{"/components/input", "Input 输入框"},
		{"/components/input-number", "InputNumber 数字输入框"},
		{"/components/mentions", "Mentions 提及"},
		{"/components/radio", "Radio 单选框"},
		{"/components/rate", "Rate 评分"},
		{"/components/select", "Select 选择器"},
		{"/components/slider", "Slider 滑动输入条"},
		{"/components/switch", "Switch 开关"},
		{"/components/time-picker", "TimePicker 时间选择框"},
		{"/components/transfer", "Transfer 穿梭框"},
		{"/components/tree-select", "TreeSelect 树选择"},
		{"/components/upload", "Upload 上传"},
	}},
	{"数据展示", []componentPage{
		{"/components/avatar", "Avatar 头像"},
		{"/components/badge", "Badge 徽标数"},
		{"/components/calendar", "Calendar 日历"},
		{"/components/card", "Card 卡片"},
		{"/components/carousel", "Carousel 走马灯"},
		{"/components/collapse", "Collapse 折叠面板"},
		{"/components/descriptions", "Descriptions 描述列表"},
		{"/components/empty", "Empty 空状态"},
		{"/components/image", "Image 图片"},
		{"/components/list", "List 列表"},
		{"/components/listy", "Listy 长列表"},
		{"/components/popover", "Popover 气泡卡片"},
		{"/components/qr-code", "QRCode 二维码"},
		{"/components/segmented", "Segmented 分段选择器"},
		{"/components/statistic", "Statistic 统计数值"},
		{"/components/table", "Table 表格"},
		{"/components/tag", "Tag 标签"},
		{"/components/timeline", "Timeline 时间轴"},
		{"/components/tooltip", "Tooltip 文字提示"},
		{"/components/tour", "Tour 漫游式引导"},
		{"/components/tree", "Tree 树形控件"},
	}},
	{"反馈", []componentPage{
		{"/components/alert", "Alert 警告提示"},
		{"/components/drawer", "Drawer 抽屉"},
		{"/components/message", "Message 全局提示"},
		{"/components/modal", "Modal 对话框"},
		{"/components/notification", "Notification 通知提醒框"},
		{"/components/popconfirm", "Popconfirm 气泡确认框"},
		{"/components/progress", "Progress 进度条"},
		{"/components/result", "Result 结果页"},
		{"/components/skeleton", "Skeleton 骨架屏"},
		{"/components/spin", "Spin 加载中"},
		{"/components/watermark", "Watermark 水印"},
	}},
	{"其他", []componentPage{
		{"/components/affix", "Affix 固钉"},
		{"/components/app", "App 包裹组件"},
		{"/components/back-top", "BackTop 返回顶部"},
		{"/components/border-beam", "BorderBeam 边框光束"},
	}},
}

func flatten(groups []pageGroup) []componentPage {
	var pages []componentPage
	for _, group := range groups {
		pages = append(pages, group.Pages...)
	}
	return pages
}

var componentPages = flatten(componentGroups)

func (p componentPage) Name() string {
	name, _, _ := strings.Cut(p.Label, " ")
	return name
}

func (p componentPage) Subtitle() string {
	_, label, _ := strings.Cut(p.Label, " ")
	return label
}

func (p componentPage) Cover() string {
	return "/static/covers/" + strings.TrimPrefix(p.Path, "/components/") + ".svg"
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
	routes := []string{"/", overviewRoute, "/configuration/style-precision", "/components/spin/defaults", "/conformance"}
	for _, page := range flatten(guideGroups) {
		routes = append(routes, page.Path)
	}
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
