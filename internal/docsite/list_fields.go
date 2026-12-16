package docsite

import (
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func listFieldsScenario(app *antgo.App, mux *http.ServeMux) (demos.Scenario, error) {
	finish, err := event.NewEndpoint[form.Submit[demos.ListFieldsValues]]("/actions/list-fields-finish", func(_ context.Context, request form.Submit[demos.ListFieldsValues]) (event.Result, error) {
		raw, err := json.Marshal(request)
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("fields-list-result", "等待提交"), string(raw))), event.Send(state.Set(state.New("fields-list-finished", false), true))}}, err
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	validator, err := form.NewValidator[demos.ListFieldsValues]("/actions/list-fields-validate", func(context.Context, form.Validation[demos.ListFieldsValues]) ([]string, error) {
		return []string{}, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	values, err := event.NewEndpoint[form.ValuesChange]("/actions/list-fields-values", func(context.Context, form.ValuesChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	fields, err := event.NewEndpoint[form.FieldsChange]("/actions/list-fields-fields", func(context.Context, form.FieldsChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	renderer, scenario, err := demos.ListFieldsForm(demos.ListFieldsBindings{Finish: finish.Binding(), Values: values.Binding(), Fields: fields.Binding(), Validate: validator.Binding()})
	if err != nil {
		return demos.Scenario{}, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	mux.Handle(validator.Path(), app.EventHandler(validator))
	mux.Handle(values.Path(), app.EventHandler(values))
	mux.Handle(fields.Path(), app.EventHandler(fields))
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return scenario, nil
}
