package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/state"
	"strconv"
	"time"
)

// Demo: loading
func Loading() templ.Component {
	// 最后两个按钮共享同一份加载状态。
	power, syncIcon := icons.PoweroffOutlined(), icons.SyncOutlined(icons.Props{Spin: true})
	example := func(label string, active state.Ref[bool], click event.Binding[button.Click]) templ.Component {
		p := button.Props{Type: button.Primary, LoadingWhen: state.Truth(active), OnClick: click}
		switch label {
		case "Icon End":
			p.IconPlacement = button.End
		case "Icon Replace", "":
			p.Icon = power
		case "Loading Icon":
			p.Icon = power
			p.Loading.Icon = syncIcon
		}
		if label == "" {
			p.Attrs = templ.Attributes{"aria-label": "Power off"}
			return button.New(p)
		}
		return button.New(p, antgo.Text(label))
	}
	var controls []templ.Component
	groups := [][]string{{"Icon Start"}, {"Icon End"}, {"Icon Replace"}, {"", "Loading Icon"}}
	for i, labels := range groups {
		id := "button-task-" + strconv.Itoa(i)
		active := state.New(id, false)
		click := event.Do[button.Click](state.Set(active, true), event.After(3*time.Second, state.Set(active, false)))
		for _, label := range labels {
			controls = append(controls, example(label, active, click))
		}
	}
	active := button.LoadingConfig{Active: true}
	return flex.New(flex.Props{Gap: "small", Orientation: flex.Vertical},
		flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"},
			button.New(button.Props{Type: button.Primary, Loading: active}, antgo.Text("Loading")),
			button.New(button.Props{Type: button.Primary, Size: button.Small, Loading: active}, antgo.Text("Loading")),
			button.New(button.Props{Type: button.Primary, Icon: power, Loading: active}),
			button.New(button.Props{Type: button.Primary, Loading: button.LoadingConfig{Active: true, Icon: syncIcon}}, antgo.Text("Loading Icon")),
		),
		flex.New(flex.Props{Class: "demo-button-loading-tasks", Gap: "small", Wrap: true}, controls...),
	)
}
