package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tour"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

const TourExample = `opened := state.New("guide-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("开始引导")),
    tour.New(tour.Props{
        BindOpen: state.Bind(opened), DefaultOpen: option.Some(false),
        Steps: []tour.Step{
            {Target: tour.Target{ID: "save-button"},
                Title: content.Text("保存"),
                Description: content.Text("在这里保存当前内容。")},
        },
    }),
)`

func tourNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "max-width": "100%", "min-width": "0"}}, children...)
}

func tourNormalTargets(id string) templ.Component {
	var items []templ.Component
	for index, label := range []string{"上传文件", "保存内容", "更多操作"} {
		items = append(items, button.New(button.Props{ID: fmt.Sprintf("%s-target-%d", id, index)}, antgo.Text(label)))
	}
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "12px", "width": "100%", "min-width": "0"}}, items...)
}

func tourNormalSteps(id string) []tour.Step {
	var steps []tour.Step
	for index, text := range []struct{ title, description string }{{"上传文件", "将需要处理的文件放到这里。"}, {"保存内容", "确认内容后，保存本次修改。"}, {"更多操作", "在这里查看后续可用的操作。"}} {
		steps = append(steps, tour.Step{Key: key.String(fmt.Sprint(index)), Target: tour.Target{ID: fmt.Sprintf("%s-target-%d", id, index)}, Title: content.Text(text.title), Description: content.Text(text.description), Style: semantic.Style{"width": "320px", "max-width": "calc(100vw - 32px)"}})
	}
	return steps
}

func tourNormalField(seed, label string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := tour.ContentRole(ctx)
		identity := fmt.Sprintf("%s-step-%d-%s-input", role.Owner, role.Step, role.Part)
		return input.New(input.Props{ID: identity, Key: key.String(identity), DefaultValue: option.Some(seed), Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%", "max-width": "240px"}}).Render(ctx, w)
	})
}

func TourScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	makeProps := func(name string) (tour.Props, state.Ref[bool]) {
		id := "tour-normal-" + name
		opened := state.New(id+"-opened", false)
		return tour.Props{ID: id, Key: key.String(id), DefaultOpen: option.Some(false), BindOpen: state.Bind(opened), Steps: tourNormalSteps(id)}, opened
	}
	openButton := func(id, label string, opened state.Ref[bool]) templ.Component {
		return button.New(button.Props{ID: id + "-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text(label))
	}

	basic, basicOpen := makeProps("basic")
	status := state.New("tour-normal-basic-status", "点击开始引导")
	basic.OnChange = event.Do[tour.Change](state.Set(status, "已切换步骤"))
	basic.OnClose = event.Do[tour.Close](state.Set(status, "已关闭引导"))
	basic.OnFinish = event.Do[tour.Finish](state.Set(status, "已完成全部步骤"))
	basicContent := tourNormalColumn(openButton(basic.ID, "开始引导", basicOpen), tourNormalTargets(basic.ID), input.New(input.Props{ID: "tour-normal-basic-status", Bind: state.Bind(status), ReadOnly: true, Variant: config.Borderless, Style: semantic.Style{"width": "100%", "max-width": "320px"}, Attrs: templ.Attributes{"aria-label": "引导状态"}}), tour.New(basic))

	primary, primaryOpen := makeProps("primary")
	primary.Type = tour.Primary
	primary.Steps[0].Cover = content.View(element.New("div", element.Props{Style: semantic.Style{"height": "72px", "display": "flex", "align-items": "center", "justify-content": "center", "background": "#e6f4ff", "color": "#1677ff", "border-radius": "8px", "font-size": "20px"}}, antgo.Text("熟悉工作台")))
	primary.Steps[1].Type = tour.Default
	primaryContent := tourNormalColumn(openButton(primary.ID, "查看主色引导", primaryOpen), tourNormalTargets(primary.ID), tour.New(primary))

	mask, maskOpen := makeProps("mask")
	mask.Gap = tour.GapOptions{Offset: [2]float64{12, 6}, Radius: option.Some(0.0)}
	mask.Mask = tour.MaskOptions{Color: "rgba(20, 40, 60, 0.45)"}
	mask.Arrow = tour.ArrowOptions{PointAtCenter: true}
	activated := state.New("tour-normal-target-status", "等待点击高亮目标")
	maskContent := tourNormalColumn(openButton(mask.ID, "查看高亮区域", maskOpen), button.New(button.Props{ID: mask.ID + "-target-0", OnClick: event.Do[button.Click](state.Set(activated, "已点击高亮目标"))}, antgo.Text("高亮目标仍可点击")), button.New(button.Props{ID: mask.ID + "-target-1"}, antgo.Text("第二个目标")), button.New(button.Props{ID: mask.ID + "-target-2"}, antgo.Text("第三个目标")), input.New(input.Props{Bind: state.Bind(activated), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "高亮目标操作结果"}, Style: semantic.Style{"width": "100%", "max-width": "280px"}}), tour.New(mask))

	positions, positionsOpen := makeProps("positions")
	positions.Mask = false
	positions.Steps[0].Placement, positions.Steps[1].Placement = "topRight", "bottom"
	positions.Steps[2].Target, positions.Steps[2].Title = tour.Target{}, content.Text("居中介绍")
	positions.Steps[2].Description = content.Text("没有目标元素时，面板位于视口中央。")
	positionsContent := tourNormalColumn(openButton(positions.ID, "查看位置与居中", positionsOpen), tourNormalTargets(positions.ID), tour.New(positions))

	custom, customOpen := makeProps("content")
	current := state.New("tour-normal-content-current", 0)
	custom.BindCurrent = state.Bind(current)
	custom.Steps[0].Description = content.View(tourNormalField("这是真实的 Go 输入框", "引导备注"))
	custom.IndicatorsRender = func(current, total int) content.Node { return content.Text(fmt.Sprintf("%d / %d", current+1, total)) }
	custom.ActionsRender = func(origin templ.Component, info tour.ActionInfo) templ.Component {
		if info.Current == info.Total-1 {
			return origin
		}
		return antgo.Group(button.New(button.Props{Size: "small", OnClick: event.Do[button.Click](state.Set(customOpen, false))}, antgo.Text("跳过")), origin)
	}
	custom.ClassNames = semantic.ClassNames{"title": "tour-demo-title"}
	custom.Styles = semantic.Styles{"section": {"border": "1px solid #91caff"}}
	customContent := config.Provider(config.Props{ID: "tour-normal-provider", Direction: config.RTL, Tour: &config.TourConfig{Config: semantic.Config{Class: "tour-demo-provider", ClassNames: semantic.ClassNames{"section": "tour-demo-section"}, Styles: semantic.Styles{"section": {"border-radius": "12px"}}}, CloseIcon: providerIcon("close")}}, tourNormalColumn(openButton(custom.ID, "编辑引导备注", customOpen), button.New(button.Props{ID: "tour-normal-set-current", OnClick: event.Do[button.Click](state.Set(current, 1))}, antgo.Text("将当前步骤设为第 2 步")), tourNormalTargets(custom.ID), tour.New(custom)))

	region, regionOpen := makeProps("region")
	region.Steps = region.Steps[:1]
	region.Mask = false
	region.Steps[0].Description = content.View(tourNormalField("刷新时保留这条备注", "Region 引导备注"))
	body := func(revision string) templ.Component {
		p := region
		p.Steps = append([]tour.Step(nil), region.Steps...)
		targetID, label := p.ID+"-target-0", "原始目标"
		if revision != "0" {
			targetID, label = p.ID+"-replacement", "替换后的真实目标"
		}
		p.Steps[0].Target.ID = targetID
		return tourNormalColumn(element.New("span", element.Props{ID: "tour-normal-region-revision"}, antgo.Text("内容版本："+revision)), button.New(button.Props{ID: targetID}, antgo.Text(label)), tour.New(p))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/tour/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("tour-normal-region-host", body("1"))}}, nil
	}, event.WithRegions("tour-normal-region-host"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/tour/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("tour-normal-region-host", element.New("div", element.Props{ID: "tour-normal-region-removed"}, antgo.Text("引导与目标已移除")))}}, nil
	}, event.WithRegions("tour-normal-region-host"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	regionContent := tourNormalColumn(openButton(region.ID, "打开可更新引导", regionOpen), element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "tour-normal-region-refresh", OnClick: refresh.Binding()}, antgo.Text("更新目标与内容")), button.New(button.Props{ID: "tour-normal-region-remove", OnClick: remove.Binding()}, antgo.Text("移除引导"))), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("tour-normal-region-host", body("0"))))

	return []Scenario{
		{ID: "tour-basic", Title: "基本引导", Description: "依次介绍真实页面元素，支持上一页、下一页、完成和关闭；下方展示回调状态。", Content: basicContent},
		{ID: "tour-primary", Title: "主色与封面", Description: "主色面板搭配真实 Go 封面内容，也可以按步骤切换回默认面板。", Content: primaryContent},
		{ID: "tour-mask", Title: "高亮间距与交互", Description: "分别设置水平与垂直间距，保留显式零圆角；高亮区域中的按钮仍可操作。", Content: maskContent},
		{ID: "tour-positions", Title: "位置与非模态引导", Description: "无遮罩展示目标上方与下方的位置；最后一步不指定目标，在视口中央介绍信息。", Content: positionsContent},
		{ID: "tour-content", Title: "Go 内容、操作与局部配置", Description: "真实输入框、定制指示器和跳过按钮与原操作按钮组合；两个 Bind 分别管理开关和当前步骤，局部 RTL 与语义样式同时生效。", Content: customContent},
		{ID: "tour-region", Title: "Region 更新与清理", Description: "同身份更新保留输入草稿并重新定位替换后的目标；移除引导时清理浮层、遮罩和滚动锁。", Content: regionContent},
	}, nil
}
