package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/icons"
)

// Demo: icon
func Icon() templ.Component { return icon("") }

func icon(place button.IconPlacement) templ.Component {
	search := icons.SearchOutlined()
	circle := func(kind button.Type) templ.Component {
		return tooltip.New(tooltip.Props{Title: content.Text("search")},
			button.New(button.Props{Type: kind, Shape: button.Circle, Icon: search,
				Attrs: templ.Attributes{"aria-label": "search"}}),
		)
	}
	withText := func(kind button.Type) templ.Component {
		return button.New(button.Props{Type: kind, Icon: search, IconPlacement: place}, antgo.Text("Search"))
	}
	row := flex.Props{Gap: "small", Wrap: true}
	first := flex.New(row,
		circle(button.Primary),
		button.New(button.Props{Type: button.Primary, Shape: button.Circle}, antgo.Text("A")),
		withText(button.Primary), circle(button.Default), withText(button.Default),
	)
	kind := button.Default
	if place != "" {
		kind = button.Text
	}
	second := []templ.Component{
		circle(button.Default), withText(kind), circle(button.Dashed), withText(button.Dashed),
		button.New(button.Props{Icon: search, IconPlacement: place, Href: "https://www.google.com",
			Target: "_blank", Attrs: templ.Attributes{"aria-label": "Google Search", "rel": "noopener noreferrer"}}),
	}
	if place != "" {
		second = append(second, button.New(button.Props{Type: button.Primary,
			IconPlacement: place, Loading: button.LoadingConfig{Active: true}}, antgo.Text("Loading")))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, first, flex.New(row, second...))
}
