package descriptionsdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/descriptions"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
)

func item(label, value string) descriptions.Item {
	return descriptions.Item{Label: content.Text(label), Content: content.Text(value)}
}

func profile() []descriptions.Item {
	return []descriptions.Item{
		item("UserName", "Zhou Maomao"),
		item("Telephone", "1810000000"),
		item("Live", "Hangzhou, Zhejiang"),
		item("Remark", "empty"),
		item("Address", "No. 18, Wantang Road, Xihu District, Hangzhou, Zhejiang, China"),
	}
}

// Demo: basic
func Basic() templ.Component {
	return descriptions.New(descriptions.Props{Title: content.Text("User Info"), Items: profile()})
}

func lines(values ...string) content.Node {
	var blocks []templ.Component
	for _, v := range values {
		blocks = append(blocks, element.New("div", element.Props{}, antgo.Text(v)))
	}
	return content.View(antgo.Group(blocks...))
}

func order() []descriptions.Item {
	return []descriptions.Item{
		item("Product", "Cloud Database"),
		item("Billing Mode", "Prepaid"),
		item("Automatic Renewal", "YES"),
		item("Order time", "2018-04-24 18:00:00"),
		{Label: content.Text("Usage Time"), Content: content.Text("2019-04-24 18:00:00"), Span: 2},
		{
			Label:   content.Text("Status"),
			Content: content.View(badge.New(badge.Props{Status: option.Some(badge.Processing), Text: content.Text("Running")})),
			Span:    3,
		},
		item("Negotiated Amount", "$80.00"),
		item("Discount", "$20.00"),
		item("Official Receipts", "$60.00"),
		{
			Label: content.Text("Config Info"),
			Content: lines(
				"Data disk type: MongoDB",
				"Database version: 3.4",
				"Package: dds.mongo.mid",
				"Storage space: 10 GB",
				"Replication factor: 3",
				"Region: East China 1",
			),
		},
	}
}

// Demo: border
func Border() templ.Component {
	return descriptions.New(descriptions.Props{Title: content.Text("User Info"), Bordered: true, Items: order()})
}

func billing() []descriptions.Item {
	return []descriptions.Item{
		item("Product", "Cloud Database"),
		item("Billing", "Prepaid"),
		item("Time", "18:00:00"),
		item("Amount", "$80.00"),
		item("Discount", "$20.00"),
		item("Official", "$60.00"),
	}
}

// Demo: size
func Size(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(
		mux,
		app,
		"descriptions-size",
		[]string{"large", "medium", "small"},
		func(size string) templ.Component {
			p := descriptions.Props{
				Size:  config.Size(size),
				Title: content.Text("Custom Size"),
				Extra: content.View(button.New(button.Props{Type: button.Primary}, antgo.Text("Edit"))),
				Items: billing(),
			}
			plain := descriptions.New(p)
			p.Bordered = true
			p.Items = append(billing(), order()[9])
			return stack(descriptions.New(p), plain)
		},
	)
}

// Demo: responsive
func Responsive() templ.Component {
	items := billing()
	for i := 4; i <= 5; i++ {
		items[i].Span = descriptions.Responsive[int]{"xl": 2, "xxl": 2}
	}
	span := descriptions.Responsive[int]{"xs": 1, "sm": 2, "md": 3, "lg": 3, "xl": 2, "xxl": 2}
	items = append(
		items,
		descriptions.Item{
			Label:   content.Text("Config Info"),
			Span:    span,
			Content: lines("Data disk type: MongoDB", "Database version: 3.4", "Package: dds.mongo.mid"),
		},
		descriptions.Item{
			Label:   content.Text("Hardware Info"),
			Span:    span,
			Content: lines("CPU: 6 Core 3.5 GHz", "Storage space: 10 GB", "Replication factor: 3", "Region: East China 1"),
		},
	)
	return descriptions.New(descriptions.Props{
		Title:    content.Text("Responsive Descriptions"),
		Bordered: true,
		Column:   descriptions.Responsive[int]{"xs": 1, "sm": 2, "md": 3, "lg": 3, "xl": 4, "xxl": 4},
		Items:    items,
	})
}

// Demo: vertical
func Vertical() templ.Component {
	items := profile()
	items[3], items[4] = items[4], items[3]
	items[3].Span = 2
	return descriptions.New(descriptions.Props{Title: content.Text("User Info"), Layout: descriptions.Vertical, Items: items})
}

// Demo: vertical-border
func VerticalBorder() templ.Component {
	items := order()
	items[4].Span = nil
	items[5].Span = nil
	return descriptions.New(descriptions.Props{Title: content.Text("User Info"), Bordered: true, Layout: descriptions.Vertical, Items: items})
}

// Demo: style-class
func StyleClass() templ.Component {
	p := descriptions.Props{
		Title:    content.Text("User Info"),
		Bordered: true,
		Items:    order()[:3],
		Size:     config.Small,
		Style:    semantic.Style{"padding": "10px"},
		Styles:   semantic.Styles{"label": {"color": "#000"}},
	}
	first := descriptions.New(p)
	p.Size = config.Large
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		if info.Props.(descriptions.Props).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-radius": "8px", "border": "1px solid #CDC1FF"}, "label": {"color": "#A294F9"}}}
		}
		return semantic.Slots{}
	}
	return stack(first, descriptions.New(p))
}

// Demo: block
func Block() templ.Component {
	items := profile()
	items[2].Span = descriptions.Filled
	items[3].Span = descriptions.Filled
	return descriptions.New(descriptions.Props{Title: content.Text("User Info"), Bordered: true, Items: append(items[:1], items[2:]...)})
}

func selectPreview(mux *http.ServeMux, app *antgo.App, id string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]](
		"/actions/showcase/"+id,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			DefaultValue: option.Some(&labels[0]),
			Options:      options,
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(labels[0])),
	), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
