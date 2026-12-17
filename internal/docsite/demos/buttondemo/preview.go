package buttondemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"net/http"
	"slices"
)

// 只更新预览区域，保留单选框的选中状态和焦点。
func preview(mux *http.ServeMux, app *antgo.App, name, current string,
	labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "button-" + name + "-preview"
	options := make([]radio.GroupOption[string], len(labels))
	for i, label := range labels {
		options[i] = radio.GroupOption[string]{Value: label, Label: antgo.Text(label)}
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]]("/actions/button/"+name,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid button option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		radio.Group(radio.GroupProps[string]{ID: "button-" + name + "-control",
			OptionType: radio.ButtonOption, DefaultValue: option.Some(&current),
			Options: options, OnChange: change.Binding()}),
		divider.New(divider.Props{Plain: true, TitlePlacement: divider.Start}, antgo.Text("Preview")),
		antgo.Region(id, render(current)),
	), nil
}
