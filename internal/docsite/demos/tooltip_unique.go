package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func uniqueProps(id string, open state.Ref[bool]) tooltip.Props {
	return tooltip.Props{ID: id, Bind: state.Bind(open), Title: content.Text(id), Trigger: []string{}, MouseEnterDelay: option.Some(0.0), MouseLeaveDelay: option.Some(0.0)}
}

func TooltipUniqueRegion(mode string) templ.Component {
	p := tooltip.Props{ID: "tooltip-unique-region-member", Key: key.String("member"), DefaultOpen: option.Some(mode != "initial"), Trigger: []string{"click"}, Placement: tooltip.Bottom, MouseEnterDelay: option.Some(0.0), MouseLeaveDelay: option.Some(0.0), Title: content.View(input.New(input.Props{ID: "tooltip-unique-region-draft", Key: key.String("draft"), DefaultValue: option.Some("共享组区域草稿")}))}
	if mode == "closed" {
		p.Open = option.Some(false)
	}
	member := tooltipTrigger(p, "区域成员")
	if mode == "scope" || mode == "scope-retry" {
		return config.Provider(config.Props{ID: "tooltip-unique-region-new", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}}, member)
	}
	if mode == "plain" {
		return tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-unique-region-plain", Disabled: true}, member)
	}
	return member
}

func TooltipUniqueScenarios(replace event.Binding[input.Change]) []Scenario {
	a, b, c := state.New("tooltip-queue-a", false), state.New("tooltip-queue-b", false), state.New("tooltip-queue-c", false)
	scoped := state.New("tooltip-scopes-open", false)
	title := state.New("tooltip-latent-title", "")
	queuedTitle := state.New("tooltip-queued-title", "提示 B")
	show := func(id, label string, model state.Ref[bool]) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](state.Set(model, true))}, antgo.Text(label))
	}
	member := func(id, label, title string) templ.Component {
		p := uniqueProps(id, scoped)
		p.Title = content.Text(title)
		p.Placement = tooltip.Bottom
		return tooltipTrigger(p, label)
	}
	queuedA := uniqueProps("tooltip-queue-a", a)
	queuedA.Title = content.Text("提示 A")
	queuedC := uniqueProps("tooltip-queue-c", c)
	queuedC.Title = content.Text("提示 C")
	queuedB := uniqueProps("tooltip-queue-b", b)
	queuedB.Title = content.Node{}
	queuedB.BindTitle = state.Bind(queuedTitle)
	return []Scenario{
		{ID: "tooltip-queue-demo", Title: "快速切换与动画队列", Description: "先显示 A，在入场期间连续请求 B、C；共享浮层在入场结束后直接显示最后请求。触发器模型与实际显示成员独立。", Wide: true, Content: tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-queue"}, spinList(
			tooltipTrigger(queuedA, "A"), tooltipTrigger(queuedB, "B"), tooltipTrigger(queuedC, "C"),
			input.New(input.Props{ID: "tooltip-queued-title-editor", Bind: state.Bind(queuedTitle), Attrs: templ.Attributes{"aria-label": "待切换的 B 标题"}}),
			show("tooltip-queue-show-a", "显示 A", a), show("tooltip-queue-show-b", "显示 B", b), show("tooltip-queue-show-c", "显示 C", c),
			button.New(button.Props{ID: "tooltip-queue-hide-b", OnClick: event.Do[button.Click](state.Set(b, false))}, antgo.Text("只隐藏 B")),
			button.New(button.Props{ID: "tooltip-queue-hide", OnClick: event.Do[button.Click](state.Set(a, false), state.Set(b, false), state.Set(c, false))}, antgo.Text("全部隐藏")),
		))},
		{ID: "tooltip-scopes-demo", Title: "Provider 逻辑分组", Description: "嵌套主题、空 Tooltip 配置和 unique=false 保留外层组；本层 unique=true 建立独立组。", Wide: true, Content: spinList(
			show("tooltip-scopes-show", "显示两组", scoped),
			button.New(button.Props{ID: "tooltip-scopes-hide", OnClick: event.Do[button.Click](state.Set(scoped, false))}, antgo.Text("隐藏两组")),
			config.Provider(config.Props{ID: "tooltip-scopes-outer", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}},
				member("tooltip-scopes-direct", "外层成员", "外层组提示"),
				config.Provider(config.Props{ID: "tooltip-scopes-theme", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}}, member("tooltip-scopes-theme-member", "主题继承", "主题变化仍属于外层组")),
				config.Provider(config.Props{ID: "tooltip-scopes-empty", Tooltip: &config.TooltipConfig{}}, member("tooltip-scopes-empty-member", "空配置继承", "空配置仍属于外层组")),
				config.Provider(config.Props{ID: "tooltip-scopes-false", Tooltip: &config.TooltipConfig{Unique: option.Some(false)}}, member("tooltip-scopes-false-member", "unique=false", "外层组提示")),
				config.Provider(config.Props{ID: "tooltip-scopes-inner", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}}, member("tooltip-scopes-inner-a", "独立组 A", "独立组提示 A"), member("tooltip-scopes-inner-b", "独立组 B", "独立组提示 B")),
			),
		)},
		{ID: "tooltip-latent-demo", Title: "空标题保留默认打开状态", Description: "初始标题为空时隐藏。输入标题后按 DefaultOpen 显示；清空再填写仍保留原始打开状态。", Content: spinList(
			tooltipTrigger(tooltip.Props{ID: "tooltip-latent", BindTitle: state.Bind(title), DefaultOpen: option.Some(true), Trigger: []string{"click"}}, "默认打开"),
			input.New(input.Props{ID: "tooltip-latent-editor", Bind: state.Bind(title), Attrs: templ.Attributes{"aria-label": "默认打开的提示标题"}}),
		)},
		{ID: "tooltip-unique-region-demo", Title: "共享组内的 Region", Description: "输入 same / reset / closed；scope 新建独立组，plain 改为普通浮层。普通替换保留输入草稿，reset 重建。", Wide: true, Content: spinList(
			input.New(input.Props{ID: "tooltip-unique-region-replace", OnChange: replace, Attrs: templ.Attributes{"aria-label": "共享组区域模式"}}),
			config.Provider(config.Props{ID: "tooltip-unique-region-scope", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}},
				tooltipTrigger(tooltip.Props{ID: "tooltip-unique-region-sibling", Title: content.Text("外层组提示"), Trigger: []string{"hover"}, Placement: tooltip.Bottom, MouseEnterDelay: option.Some(0.0), MouseLeaveDelay: option.Some(0.0)}, "外层组成员"),
				antgo.Region("tooltip-unique-region", TooltipUniqueRegion("initial")),
			),
		)},
		{ID: "tooltip-nested-unique-demo", Title: "浮层内容内的触发器", Description: "固定上游在 Unique 内容中仍更新内部触发器状态，但不创建第二个提示浮层；普通外层可显示内部提示。", Wide: true, Content: spinList(
			tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-nested-unique"}, tooltipTrigger(tooltip.Props{ID: "tooltip-nested-outer", Trigger: []string{"click"}, Title: content.View(tooltipTrigger(tooltip.Props{ID: "tooltip-nested-inner", Title: content.Text("内部标题"), Trigger: []string{"click"}}, "共享浮层内触发器"))}, "共享外层")),
			tooltipTrigger(tooltip.Props{ID: "tooltip-normal-outer", Trigger: []string{"click"}, Title: content.View(tooltipTrigger(tooltip.Props{ID: "tooltip-normal-inner", Title: content.Text("普通内部标题"), Trigger: []string{"click"}}, "普通浮层内触发器"))}, "普通外层"),
		)},
	}
}
