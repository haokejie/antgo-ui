package docsite

import (
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func itemContextScenario(app *antgo.App, mux *http.ServeMux) (demos.Scenario, error) {
	finish, err := event.NewEndpoint[form.Submit[demos.ItemContextValues]]("/actions/context-finish", func(_ context.Context, request form.Submit[demos.ItemContextValues]) (event.Result, error) {
		raw, err := json.Marshal(request)
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("context-result", "等待提交"), string(raw)))}}, err
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	validator, err := form.NewValidator[demos.ItemContextValues]("/actions/context-validate", func(context.Context, form.Validation[demos.ItemContextValues]) ([]string, error) {
		return []string{}, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings := demos.ItemContextBindings{Finish: finish.Binding(), Validate: validator.Binding()}
	noStyle, err := event.NewEndpoint[input.Change]("/actions/context-no-style", func(_ context.Context, request input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("context-no-style", demos.ContextNoStyleFragment(request.Value, bindings))}}, nil
	}, event.WithRegions("context-no-style"), event.WithKind(event.Query))
	if err != nil {
		return demos.Scenario{}, err
	}
	control, err := event.NewEndpoint[input.Change]("/actions/context-control", func(_ context.Context, request input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("context-control", demos.ContextControlFragment(request.Value, bindings))}}, nil
	}, event.WithRegions("context-control"), event.WithKind(event.Query))
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings.NoStyleVersion = noStyle.Binding()
	bindings.ControlVersion = control.Binding()
	mux.Handle(finish.Path(), app.EventHandler(finish))
	mux.Handle(validator.Path(), app.EventHandler(validator))
	mux.Handle(noStyle.Path(), app.EventHandler(noStyle))
	mux.Handle(control.Path(), app.EventHandler(control))
	return demos.ItemContextForm(bindings), nil
}
