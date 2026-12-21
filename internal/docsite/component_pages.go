package docsite

import (
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/internal/docsite/shared"
)

type componentPage struct{ Path, Label string }

type pageGroup struct {
	Title string
	Pages []componentPage
}

const overviewRoute = shared.OverviewRoute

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

func componentExample(id string, scenes []demos.Scenario) (demos.Scenario, bool) {
	for _, scene := range scenes {
		if scene.ID == id {
			return scene, true
		}
	}
	return demos.Scenario{}, false
}
