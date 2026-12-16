package docsite

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func changeCallbacks(app *antgo.App, mux *http.ServeMux) (event.Binding[form.ValuesChange], event.Binding[form.FieldsChange], error) {
	values, err := event.NewEndpoint[form.ValuesChange]("/actions/form-values-change", func(_ context.Context, request form.ValuesChange) (event.Result, error) {
		if request.ChangedValues.Kind() != "object" || request.AllValues.Kind() != "object" {
			return event.Result{}, fmt.Errorf("expected value projections")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("change-values-seen", false), true))}}, nil
	})
	if err != nil {
		return event.Binding[form.ValuesChange]{}, event.Binding[form.FieldsChange]{}, err
	}
	fields, err := event.NewEndpoint[form.FieldsChange]("/actions/form-fields-change", func(_ context.Context, request form.FieldsChange) (event.Result, error) {
		if len(request.ChangedFields) == 0 || len(request.AllFields) == 0 {
			return event.Result{}, fmt.Errorf("expected field snapshots")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("change-fields-seen", false), true))}}, nil
	})
	if err != nil {
		return event.Binding[form.ValuesChange]{}, event.Binding[form.FieldsChange]{}, err
	}
	mux.Handle(values.Path(), app.EventHandler(values))
	mux.Handle(fields.Path(), app.EventHandler(fields))
	return values.Binding(), fields.Binding(), nil
}
func changeScenario(app *antgo.App, mux *http.ServeMux, values event.Binding[form.ValuesChange], fields event.Binding[form.FieldsChange]) (demos.Scenario, error) {
	check, err := form.NewValidator[demos.ChangeValues]("/actions/change-check", func(_ context.Context, request form.Validation[demos.ChangeValues]) ([]string, error) {
		if request.Value.IsUndefined() {
			return nil, nil
		}
		var text string
		if err := request.Value.Decode(&text); err != nil {
			return nil, err
		}
		if text == "taken" {
			return []string{"名称已使用"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	original, err := event.NewEndpoint[input.Change]("/actions/change-input", func(_ context.Context, _ input.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	mux.Handle(check.Path(), app.EventHandler(check))
	mux.Handle(original.Path(), app.EventHandler(original))
	return demos.ChangeForm(values, fields, check.Binding(), original.Binding()), nil
}
