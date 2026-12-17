package buttondemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
	"time"
)

// Loading 在注册路由时调用一次。最后两个按钮共享同一个更新区域。
func Loading(mux *http.ServeMux, app *antgo.App, power, syncIcon templ.Component) (templ.Component, error) {
	example := func(label string, active bool, click event.Binding[button.Click]) templ.Component {
		p := button.Props{Type: button.Primary, Loading: button.LoadingConfig{Active: active}, OnClick: click}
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
		var click event.Binding[button.Click]
		buttons := func(active bool) templ.Component {
			var items []templ.Component
			for _, label := range labels {
				items = append(items, example(label, active, click))
			}
			return antgo.Group(items...)
		}
		done, err := event.NewEndpoint[struct{}]("/actions/"+id+"/finish",
			func(context.Context, struct{}) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(id, buttons(false))}}, nil
			}, event.WithRegions(id))
		if err != nil {
			return nil, err
		}
		start, err := event.NewEndpoint[button.Click]("/actions/"+id+"/start",
			func(context.Context, button.Click) (event.Result, error) {
				// 用计时器模拟耗时任务，到时只恢复这一组按钮。
				timer := statistic.Timer(statistic.TimerProps{
					Props: statistic.Props{Value: time.Now().Add(3 * time.Second).UnixMilli(),
						Style: semantic.Style{"display": "none"}},
					Type: statistic.CountDown, OnFinish: done.Binding(),
				})
				return event.Result{Fragments: []event.Fragment{event.Replace(id, buttons(true), timer)}}, nil
			}, event.WithRegions(id))
		if err != nil {
			return nil, err
		}
		click = start.Binding()
		mux.Handle(start.Path(), app.EventHandler(start))
		mux.Handle(done.Path(), app.EventHandler(done))
		controls = append(controls, antgo.Region(id, buttons(false)))
	}
	active := button.LoadingConfig{Active: true}
	return flex.New(flex.Props{Gap: "small", Orientation: flex.Vertical},
		flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"},
			button.New(button.Props{Type: button.Primary, Loading: active}, antgo.Text("Loading")),
			button.New(button.Props{Type: button.Primary, Size: button.Small, Loading: active}, antgo.Text("Loading")),
			button.New(button.Props{Type: button.Primary, Icon: power, Loading: active}),
			button.New(button.Props{Type: button.Primary, Loading: button.LoadingConfig{Active: true, Icon: syncIcon}}, antgo.Text("Loading Icon")),
		),
		flex.New(flex.Props{Class: "button-loading-tasks", Gap: "small", Wrap: true}, controls...),
	), nil
}
