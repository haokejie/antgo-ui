// Command perf serves deterministic, production-mode workloads on loopback.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"strconv"
	"time"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type record struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Team string `json:"team"`
}

func grid(count int) templ.Component {
	rows := make([]record, count)
	for i := range rows {
		rows[i] = record{strconv.Itoa(i), fmt.Sprintf("Employee %05d", i), fmt.Sprintf("Team %d", i%8)}
	}
	return table.New(table.Props[record]{
		ID: "people", DataSource: rows, Pagination: false, Virtual: true,
		Scroll: &table.ScrollConfig{X: 900, Y: 360},
		Columns: []table.Column[record]{
			{Key: "key", DataIndex: "key", Title: content.Text("ID"), Width: 100},
			{Key: "name", DataIndex: "name", Title: content.Text("Name"), Width: 400},
			{Key: "team", DataIndex: "team", Title: content.Text("Team"), Width: 400},
		},
	})
}

func fields(count int) templ.Component {
	list := make([]templ.Component, 0, count)
	for i := range count {
		id := fmt.Sprintf("field-%d", i)
		var control templ.Component = input.New(input.Props{Placeholder: id})
		if i%2 == 1 {
			control = selectbox.New(selectbox.Props[string]{Options: []selectbox.Option{{Value: "A"}, {Value: "B"}}})
		}
		list = append(list, form.Item(form.ItemProps{Name: form.Path(id), Label: id}, control))
	}
	return form.New(form.Props[map[string]string]{ID: "filters"}, list...)
}

func action(id string, change event.Action) templ.Component {
	return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](change)}, antgo.Text(id))
}

func repeatedPickers(count int) templ.Component {
	items := make([]templ.Component, count)
	for i := range items {
		items[i] = datepicker.New(datepicker.Props{})
	}
	return flex.New(flex.Props{Wrap: true}, items...)
}

func transferRows(count int) templ.Component {
	items := make([]transfer.Item, count)
	for i := range items {
		items[i] = transfer.Item{Key: strconv.Itoa(i), Title: fmt.Sprintf("Item %d", i)}
	}
	return transfer.New(transfer.Props[string]{DataSource: items})
}

func fixtures(app *antgo.App, mux *http.ServeMux) (map[string]templ.Component, error) {
	var buttons []templ.Component
	for range 1000 {
		buttons = append(buttons, button.New(button.Props{}, antgo.Text("Save")))
	}
	var nested templ.Component = button.New(button.Props{Type: button.Primary}, antgo.Text("Theme"))
	for i := range 50 {
		nested = config.Provider(config.Props{ID: fmt.Sprintf("scope-%d", i), Theme: &theme.Config{Token: theme.Token{"borderRadius": i % 12}}}, nested)
	}
	open := state.New("visible", false)
	dialog := antgo.Group(
		action("show", state.Set(open, true)),
		modal.New(modal.Props{
			ID: "dialog", Bind: state.Bind(open), Title: content.Text("Edit"),
			DestroyOnHidden: option.Some(true), Footer: content.Null(),
			TransitionName: option.Some(""), MaskTransitionName: option.Some(""),
		}, input.New(input.Props{ID: "draft"}), action("hide", state.Set(open, false))),
	)
	replacement := func() templ.Component {
		return input.New(input.Props{ID: "retained", DefaultValue: option.Some("keep")})
	}
	refresh, err := event.NewEndpoint[button.Click]("/replace", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("details", replacement())}}, nil
	}, event.WithRegions("details"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	region := antgo.Group(button.New(button.Props{ID: "refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), antgo.Region("details", replacement()))
	blue, err := colorpicker.Parse("#1677ff")
	if err != nil {
		return nil, err
	}
	primary := state.New("primary", "#1677ff")
	drag := config.Provider(config.Props{ID: "live", TokenBindings: config.TokenBindings{"colorPrimary": state.Bind(primary)}},
		slider.New(slider.Props[float64]{ID: "slider", Bind: state.Bind(state.New("percentage", 10.0))}),
		colorpicker.New(colorpicker.Props{
			ID: "color", Bind: state.Bind(state.New("color-value", blue)), ShowText: true, DisabledAlpha: true,
			OnChange: event.Do[colorpicker.Change](state.Update(primary, expr.Get(expr.Values(), expr.Literal("css")))),
		}),
		button.New(button.Props{ID: "preview", Type: button.Primary}, antgo.Text("Preview")))
	return map[string]templ.Component{
		"drag":          antgo.Group(drag, input.New(input.Props{ID: "unrelated"})),
		"static":        flex.New(flex.Props{}, antgo.Text("Start"), divider.New(divider.Props{}), antgo.Text("End")),
		"buttons":       antgo.Group(buttons...),
		"fields":        fields(100),
		"table":         grid(10000),
		"pickers-1":     repeatedPickers(1),
		"pickers-10":    repeatedPickers(10),
		"pickers-100":   repeatedPickers(100),
		"transfer-10":   transferRows(10),
		"transfer-100":  transferRows(100),
		"transfer-1000": transferRows(1000),
		"themes":        nested,
		"lifecycle":     antgo.Group(dialog, region),
		"dashboard":     antgo.Group(dialog, region, fields(12), grid(1000)),
	}, nil
}

func main() {
	port := flag.Int("port", 0, "loopback port")
	flag.Parse()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.Handle(app.AssetPrefix(), app.Assets())
	pages, err := fixtures(app, mux)
	if err != nil {
		log.Fatal(err)
	}
	for id, body := range pages {
		mux.Handle("GET /"+id, templ.Handler(app.Document(antgo.PageProps{Title: id}, body)))
	}
	listener, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("http://%s\n", listener.Addr())
	server := http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(server.Serve(listener))
}
