package docsite

import (
	"strconv"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/floatbutton"
	"github.com/haokejie/antgo-ui/components/masonry"
	"github.com/haokejie/antgo-ui/components/splitter"
	"github.com/haokejie/antgo-ui/components/tour"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type galleryExample struct {
	slug, name, label string
	demo              templ.Component
}

func homeGallery() []galleryExample {
	open := state.New("gallery-tour-open", true)
	current := state.New("gallery-tour-step", 0)
	restart := []event.Action{state.Set(current, 0), state.Set(open, true)}
	return []galleryExample{
		{"date-picker", "DatePicker", "日期选择框", galleryDate()},
		{"tour", "Tour", "漫游式引导", galleryTour(open, current, restart)},
		{"float-button", "FloatButton", "悬浮按钮", galleryFloatButtons(restart)},
		{"splitter", "Splitter", "分隔面板", gallerySplitter()},
		{"masonry", "Masonry", "瀑布流", galleryMasonry()},
	}
}

func galleryDate() templ.Component {
	selected, err := date.Date(2026, 12, 16)
	if err != nil {
		panic(err)
	}
	return datepicker.New(datepicker.Props{
		ID: "home-date", DefaultValue: selected, Open: option.Some(true), InputReadOnly: true, AllowClear: false,
		PopupContainer: ".docs-gallery-date-picker .docs-gallery-example", PopupClassName: "docs-gallery-calendar", Attrs: templ.Attributes{"aria-label": "日历日期"},
	})
}

func galleryTour(open state.Ref[bool], current state.Ref[int], restart []event.Action) templ.Component {
	var items []tour.Step
	for _, text := range []string{"点击标题查看组件的 Go 代码。", "在日历中选择日期，试试切换月份。", "点击悬浮按钮，查看帮助或重新开始引导。", "上下拖动分隔条，调整两块面板的高度。", "点击瀑布流中的数字，观察周围项目重新排列。"} {
		items = append(items, tour.Step{Title: nodes.Text("AntGo UI"), Description: nodes.Text(text)})
	}
	return antgo.Group(tour.New(tour.Props{
		ID: "home-tour", Steps: items, PopupContainer: false, Mask: false, ScrollIntoView: false, Keyboard: option.Some(false),
		BindOpen: state.Bind(open), BindCurrent: state.Bind(current), Style: semantic.Style{"width": "100%"},
	}), antgo.ShowWhen(state.Not(open), button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](restart...)}, antgo.Text("重新开始"))))
}

func galleryFloatButtons(restart []event.Action) templ.Component {
	group := func(shape floatbutton.Shape) templ.Component {
		return floatbutton.Group(floatbutton.GroupProps{Props: floatbutton.Props{
			Shape: shape, Style: semantic.Style{"position": "relative", "inset": "auto"},
		}},
			floatbutton.New(floatbutton.Props{Icon: nodes.View(icons.QuestionCircleOutlined()), Href: "/getting-started", Tooltip: "快速开始", Attrs: templ.Attributes{"aria-label": "快速开始文档"}}),
			floatbutton.New(floatbutton.Props{Icon: nodes.View(icons.CustomerServiceOutlined()), Href: repositoryURL + "/issues", Tooltip: "反馈问题", Attrs: templ.Attributes{"aria-label": "反馈问题"}}),
			floatbutton.New(floatbutton.Props{Icon: nodes.View(icons.SyncOutlined()), OnClick: event.Do[floatbutton.Click](restart...), Tooltip: "重新开始引导", Attrs: templ.Attributes{"aria-label": "重新开始引导"}}),
		)
	}
	return flex.New(flex.Props{Gap: 44, Align: "center"}, group(floatbutton.Square), group(floatbutton.Circle))
}

func gallerySplitter() templ.Component {
	return splitter.New(splitter.Props{ID: "home-splitter", Orientation: "vertical",
		Style: semantic.Style{"height": "100%", "background": "var(--ant-color-bg-container)"},
		Items: []splitter.PanelProps{
			{Content: nodes.Text("上方"), Min: "15%"},
			{Content: nodes.Text("下方"), Min: "15%"},
		},
	})
}

func galleryMasonry() templ.Component {
	var items []masonry.Item[int]
	for i, h := range []int{68, 108, 52, 96, 122, 82, 144, 80, 68, 60} {
		label := strconv.Itoa(i + 1)
		expanded := state.New("home-tile-"+label, false)
		items = append(items, masonry.Item[int]{Key: key.String(label), Data: h, Children: nodes.View(
			card.New(card.Props{Size: card.Small, Hoverable: true, Style: semantic.Style{"min-height": strconv.Itoa(h) + "px"}},
				button.New(button.Props{Type: button.Text, OnClick: event.Do[button.Click](state.Toggle(expanded)), Attrs: templ.Attributes{"title": "切换高度"}}, antgo.Text(label)),
				antgo.ShowWhen(state.Truth(expanded), flex.New(flex.Props{
					Align: "center", Justify: "center", Style: semantic.Style{"height": strconv.Itoa(h) + "px"},
				}, icons.CheckCircleTwoTone())),
			))})
	}
	return masonry.New(masonry.Props[int]{ID: "home-masonry", Style: semantic.Style{"width": "100%"}, Columns: 3, Gutter: 10, Fresh: true, Items: items})
}
