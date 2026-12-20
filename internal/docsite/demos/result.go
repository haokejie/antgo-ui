package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func resultList(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "demo-result-list"}, antgo.Group(nodes...))
}
func ResultRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("区域已卸载")
	}
	p := result.Props{ID: "result-region-kept", Key: key.String("kept"), Status: result.Success, Class: "demo-result-responsive-example", Title: content.Text("区域结果"), SubTitle: content.Text("同身份更新保留子控件草稿，reset 重新创建。"), Extra: content.View(input.New(input.Props{ID: "result-region-child", Key: key.String("child"), AutoFocus: mode == "reset", DefaultValue: option.Some("内部草稿"), Attrs: templ.Attributes{"aria-label": "结果内草稿"}}))}
	if mode == "bad" {
		p.Style = semantic.Style{"color": "red;display:none"}
	}
	node := resultList(result.New(p), input.New(input.Props{ID: "result-region-outside", Key: key.String("outside"), DefaultValue: option.Some("外部草稿"), Attrs: templ.Attributes{"aria-label": "结果外草稿"}}))
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("result: late demo failure") }))
	}
	return node
}
func Results(region event.Binding[input.Change], extra event.Binding[button.Click]) []Scenario {
	statuses := []Scenario{}
	for _, s := range []result.Status{result.Success, result.Info, result.Warning, result.Error} {
		statuses = append(statuses, Scenario{ID: "result-" + string(s) + "-demo", Title: string(s), Content: result.New(result.Props{Status: s, Title: content.Text(map[result.Status]string{result.Success: "提交成功", result.Info: "操作正在处理", result.Warning: "需要留意的事项", result.Error: "提交失败"}[s]), SubTitle: content.Text("结果状态、标题和说明由当前主题呈现。")})})
	}
	for _, s := range []result.Status{result.Forbidden, result.NotFound, result.ServerError} {
		statuses = append(statuses, Scenario{ID: "result-" + string(s) + "-demo", Title: string(s) + " 异常结果", Content: result.New(result.Props{Status: s, Class: "demo-result-responsive-example", Title: content.Text(string(s)), SubTitle: content.Text(map[result.Status]string{result.Forbidden: "抱歉，你没有权限访问此页面。", result.NotFound: "抱歉，访问的页面不存在。", result.ServerError: "抱歉，服务器出现了问题。"}[s])})})
	}
	return append(statuses,
		Scenario{ID: "result-action-demo", Title: "操作与正文", Description: "Extra 接受 Go / templ 控件，点击操作经过真实 HTTP Endpoint。", Content: resultList(result.New(result.Props{ID: "result-action-root", Status: result.Success, Title: content.Text("报告已生成"), Extra: content.View(button.New(button.Props{ID: "result-extra-action", Type: button.Primary, OnClick: extra}, antgo.Text("再次生成")))}, antgo.Text("可以在正文中放置业务说明。")), input.New(input.Props{ID: "result-action-reply", ReadOnly: true, Bind: state.Bind(state.New("result-action-reply", "等待操作")), Attrs: templ.Attributes{"aria-label": "结果操作响应"}}))},
		Scenario{ID: "result-content-demo", Title: "内容存在性", Description: "0 创建槽位；true 与空片段创建空包装；null / false / 空字符串省略。异常状态始终使用固定插图。", Content: result.New(result.Props{ID: "result-content-zero", Icon: content.Number(0), Title: content.Number(0), SubTitle: content.Bool(true), Extra: content.View(templ.NopComponent), Body: content.Text("按逻辑内容决定包装。")})},
		Scenario{ID: "result-provider-demo", Title: "Provider 与语义部位", Description: "root / icon / title / subTitle / extra / body；Provider.Result 非 nil 时整体替换，局部普通 Style 最后覆盖。", Content: config.Provider(config.Props{Result: &semantic.Config{Class: "result-provider-class", Styles: semantic.Styles{"title": {"font-weight": "600"}}}}, resultList(result.New(result.Props{ID: "result-provider-item", Title: content.Text("继承 Provider 样式"), SubTitle: content.Text("可通过语义样式独立调整部位。")}), config.Provider(config.Props{Result: &semantic.Config{}}, result.New(result.Props{ID: "result-provider-reset", Title: content.Text("空配置重置继承")}))))},
		Scenario{ID: "result-nested-demo", Title: "嵌套与独立前缀", Description: "同前缀保留原生后代选择器和状态规则次序；自定义前缀使用独立结构规则。", Wide: true, Content: resultList(result.New(result.Props{ID: "result-nested-same-outer", Status: result.Warning, Title: content.Text("同前缀外层")}, result.New(result.Props{ID: "result-nested-same-inner", Title: content.Text("同前缀内层")})), result.New(result.Props{ID: "result-nested-custom-outer", Status: result.Warning, Title: content.Text("独立前缀外层")}, result.New(result.Props{ID: "result-nested-custom-inner", PrefixCls: "custom-result", Title: content.Text("独立前缀内层")})))},
		Scenario{ID: "result-region-demo", Title: "Region 身份与回滚", Description: "输入 same / reset / bad / late / empty；校验错误与晚期错误保留已有区域、草稿和焦点。", Wide: true, Content: resultList(input.New(input.Props{ID: "result-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Result 区域模式"}}), antgo.Region("result-region-target", ResultRegion("same")))},
		Scenario{ID: "result-theme-demo", Title: "动态主题", Description: "默认、暗色、紧凑及组件 token 即时更新。", Wide: true, Content: config.Provider(config.Props{ID: "result-theme-scope", Theme: &theme.Config{}}, themePanel("result-theme-panel", "Result · 主题", themeButton("result-theme-default", "默认", config.SetTheme("result-theme-scope", theme.Config{})), themeButton("result-theme-dark", "暗色", config.SetTheme("result-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("result-theme-compact", "紧凑", config.SetTheme("result-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("result-theme-token", "组件 token", config.SetTheme("result-theme-scope", theme.Config{Components: map[string]theme.Component{"Result": {Token: theme.Token{"titleFontSize": 30, "iconFontSize": 84, "extraMargin": "12px 0 0"}}}})), result.New(result.Props{ID: "result-theme-root", Status: result.Success, Title: content.Text("当前主题的结果"), SubTitle: content.Text("图标、文字、间距和颜色使用同一主题域。"), Extra: content.Text("更多说明")})))},
	)
}

func ResultPrefixAudit(prefix, icon string) templ.Component {
	return config.Provider(config.Props{IconPrefixCls: icon}, resultList(
		result.New(result.Props{ID: "result-prefix-root", PrefixCls: prefix, Status: result.Success, Title: content.Text("Literal prefix")}),
		alert.New(alert.Props{ID: "result-prefix-alert", PrefixCls: prefix + "-alert", ShowIcon: option.Some(true), Title: content.Text("Shared prefix helper"), Closable: option.Some(true)})))
}
