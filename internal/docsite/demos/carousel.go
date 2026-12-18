package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/carousel"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"

	"github.com/a-h/templ"
)

const CarouselExample = `carousel.New(carousel.Props{
    Ref: carousel.NewRef("announcements"),
    Arrows: true,
    Slides: []carousel.Slide{
        {Key: key.String("first"), Content: antgo.Text("第一条公告")},
        {Key: key.String("second"), Content: antgo.Text("第二条公告")},
        {Key: key.String("third"), Content: antgo.Text("第三条公告")},
    },
})`

func carouselNormalCard(index, height int, children ...templ.Component) templ.Component {
	colors := []string{"#364d79", "#415e83", "#3f6b82", "#496477"}
	return element.New("div", element.Props{Style: semantic.Style{"height": fmt.Sprintf("%dpx", height), "box-sizing": "border-box", "padding": "24px", "background": colors[index%len(colors)], "color": "#fff", "display": "flex", "flex-direction": "column", "align-items": "center", "justify-content": "center", "gap": "10px", "text-align": "center", "font-size": "18px"}}, children...)
}

func carouselNormalSlides(count, height int) []carousel.Slide {
	slides := make([]carousel.Slide, count)
	for index := range slides {
		slides[index] = carousel.Slide{Key: key.String(fmt.Sprintf("slide-%d", index)), Content: carouselNormalCard(index, height, antgo.Text(fmt.Sprintf("第 %d 页", index+1)))}
	}
	return slides
}

func carouselNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "stretch", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func carouselNormalFrame(child templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "640px", "min-width": "0"}}, child))
}

func carouselNormalProps(name string) carousel.Props {
	return carousel.Props{Ref: carousel.NewRef("carousel-normal-" + name), Key: key.String("carousel-normal-" + name), Slides: carouselNormalSlides(4, 160), Arrows: true}
}

func CarouselScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	basic := carouselNormalProps("basic")
	status := state.New("carousel-normal-status", "点击箭头、指示点或外部按钮切换")
	basic.OnBeforeChange = event.Do[carousel.BeforeChange](state.Set(status, "正在切换"))
	basic.OnAfterChange = event.Do[carousel.AfterChange](state.Set(status, "切换完成"))
	basicContent := carouselNormalColumn(carouselNormalFrame(carousel.New(basic)), element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "carousel-normal-prev", OnClick: event.Do[button.Click](basic.Ref.Prev())}, antgo.Text("上一页")), button.New(button.Props{ID: "carousel-normal-next", OnClick: event.Do[button.Click](basic.Ref.Next())}, antgo.Text("下一页")), button.New(button.Props{ID: "carousel-normal-go", OnClick: event.Do[button.Click](basic.Ref.GoTo(2, true))}, antgo.Text("直接到第 3 页"))), input.New(input.Props{ID: "carousel-normal-status", Bind: state.Bind(status), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "走马灯切换状态"}, Style: semantic.Style{"width": "100%", "max-width": "360px"}}))

	positions := []templ.Component{}
	for _, placement := range []carousel.DotPlacement{carousel.Top, carousel.Start, carousel.End} {
		p := carouselNormalProps("placement-" + string(placement))
		p.DotPlacement, p.Slides = placement, carouselNormalSlides(3, 140)
		label := "上方指示点"
		if placement == carousel.Start {
			label = "纵向：靠前指示点"
		}
		if placement == carousel.End {
			label = "纵向：靠后指示点，局部 RTL"
		}
		var view templ.Component = carouselNormalFrame(carousel.New(p))
		if placement == carousel.End {
			view = config.Provider(config.Props{Direction: config.RTL}, view)
		}
		positions = append(positions, element.New("span", element.Props{}, antgo.Text(label)), view)
	}

	auto := carouselNormalProps("autoplay")
	auto.Autoplay, auto.AutoplaySpeed, auto.PauseOnFocus = carousel.AutoplayOptions{DotDuration: true}, option.Some(1800.0), option.Some(true)
	autoContent := carouselNormalColumn(carouselNormalFrame(carousel.New(auto)), element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "carousel-normal-pause", OnClick: event.Do[button.Click](auto.Ref.Pause())}, antgo.Text("暂停")), button.New(button.Props{ID: "carousel-normal-play", OnClick: event.Do[button.Click](auto.Ref.Play())}, antgo.Text("继续播放"))))

	fade := carouselNormalProps("fade")
	fade.Effect, fade.AdaptiveHeight, fade.Infinite = carousel.Fade, option.Some(true), option.Some(false)
	fade.Slides = []carousel.Slide{}
	for index, height := range []int{120, 190, 150} {
		fade.Slides = append(fade.Slides, carousel.Slide{Key: key.String(fmt.Sprintf("height-%d", index)), Content: carouselNormalCard(index, height, antgo.Text(fmt.Sprintf("第 %d 页 · 高度 %dpx", index+1, height)))})
	}

	shared := state.New("carousel-normal-shared-note", "所有物理片共用这条备注")
	contentProps := carouselNormalProps("content")
	contentProps.Slides = []carousel.Slide{}
	for index := 0; index < 3; index++ {
		contentProps.Slides = append(contentProps.Slides, carousel.Slide{Key: key.String(fmt.Sprintf("content-%d", index)), ContentFor: func(role carousel.Role, index int) templ.Component {
			prefix := fmt.Sprintf("carousel-normal-%s-%d", role, index)
			return carouselNormalCard(index, 200, antgo.Text(fmt.Sprintf("第 %d 页", index+1)), input.New(input.Props{ID: prefix + "-draft", DefaultValue: option.Some("这张物理片的独立草稿"), Attrs: templ.Attributes{"aria-label": "当前物理片独立草稿"}, Style: semantic.Style{"width": "100%", "max-width": "300px"}}), input.New(input.Props{ID: prefix + "-shared", Bind: state.Bind(shared), Attrs: templ.Attributes{"aria-label": "所有物理片共享备注"}, Style: semantic.Style{"width": "100%", "max-width": "300px"}}))
		}})
	}
	body := func(revision string) templ.Component {
		return carouselNormalColumn(element.New("span", element.Props{ID: "carousel-normal-content-revision"}, antgo.Text("内容版本："+revision)), carouselNormalFrame(carousel.New(contentProps)))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/carousel/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("carousel-normal-content-region", body("1"))}}, nil
	}, event.WithRegions("carousel-normal-content-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	contentExample := carouselNormalColumn(button.New(button.Props{ID: "carousel-normal-content-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("carousel-normal-content-region", body("0"))))

	multi := carouselNormalProps("multiple")
	multi.SlidesToShow, multi.Draggable, multi.FocusOnSelect = option.Some(2.0), option.Some(true), option.Some(true)
	multi.Slides = carouselNormalSlides(5, 160)
	provider := config.Provider(config.Props{ID: "carousel-normal-provider", Carousel: &config.CarouselConfig{Class: "carousel-demo-slider", Style: semantic.Style{"border-radius": "8px", "box-shadow": "0 2px 8px rgba(0,0,0,0.12)"}}}, carouselNormalFrame(carousel.New(multi)))

	grouped := carouselNormalProps("grid")
	grouped.Slides = carouselNormalSlides(9, 104)
	grouped.Slides[0].Content = carouselNormalCard(0, 104, input.New(input.Props{ID: "carousel-grid-draft", Placeholder: "填写备注"}))
	grouped.Slides[0].Style = semantic.Style{"margin-bottom": "8px"}
	grouped.Rows, grouped.SlidesPerRow = option.Some(2), option.Some(2)
	grouped.Infinite = option.Some(false)
	grouped.LazyLoad = carousel.LazyOnDemand
	grouped.Speed = option.Some(120.0)
	grouped.PrevArrow = content.View(icons.ArrowLeftOutlined())
	grouped.NextArrow = element.Renderer(func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs["data-navigation"] = "forward"
		return element.HTML("button")(attrs, icons.ArrowRightOutlined())
	})
	grouped.Responsive = []carousel.Breakpoint{{MaxWidth: 520, Unslick: true}, {MaxWidth: 860, Arrows: option.Some(false)}}
	adaptive := carouselNormalProps("responsive")
	adaptive.Arrows = false
	adaptive.PrevArrow, adaptive.NextArrow = content.View(icons.LeftOutlined()), content.View(icons.RightOutlined())
	adaptive.Slides = carouselNormalSlides(7, 112)
	adaptive.Rows, adaptive.SlidesPerRow = option.Some(2), option.Some(2)
	adaptive.Responsive = []carousel.Breakpoint{{MaxWidth: 520, Unslick: true}, {MaxWidth: 960, Arrows: option.Some(true)}}
	return []Scenario{
		{ID: "carousel-basic", Title: "基本切换与 Ref", Description: "使用箭头、指示点或外部按钮切换；下方展示开始和完成回调的状态。", Content: basicContent},
		{ID: "carousel-positions", Title: "指示点、纵向与 RTL", Description: "上方指示点保持水平轮播，start/end 采用纵向轮播；纵向在 RTL 环境下仍保持原来的页序。", Content: carouselNormalColumn(positions...)},
		{ID: "carousel-autoplay", Title: "自动播放与进度", Description: "指示点展示本轮播放进度。支持悬停暂停，也可以用按钮暂停和继续。", Content: autoContent},
		{ID: "carousel-fade", Title: "淡入淡出与自动高度", Description: "根据当前页的真实内容调整高度；有限模式到达首尾时，对应箭头不可操作。", Content: carouselNormalFrame(carousel.New(fade))},
		{ID: "carousel-content", Title: "真实 Go 内容与 Region", Description: "原片和无限克隆各有独立草稿；另一条备注通过 Bind 共用模型。刷新同身份 Region 保留当前页和输入内容。", Content: contentExample},
		{ID: "carousel-grid", Title: "多行分组与自定义导航", Description: "每页两行，每行两个项目。第一个示例按需加载，第二个可循环切换。视口宽度不超过 520 像素时直接展示全部内容，恢复宽屏后保留备注和页码。", Content: carouselNormalColumn(carouselNormalFrame(carousel.New(grouped)), carouselNormalFrame(carousel.New(adaptive)))},
		{ID: "carousel-multiple", Title: "多片展示与拖动", Description: "容器内同时显示两页，可用鼠标拖动、触摸滑动或点击内容切换；局部配置的样式应用于实际滑块容器。", Content: provider},
	}, nil
}
