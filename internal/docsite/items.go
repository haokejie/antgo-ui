package docsite

import (
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func itemsScenario(app *antgo.App, mux *http.ServeMux) (demos.Scenario, error) {
	finish, err := event.NewEndpoint[form.Submit[demos.ItemsValues]]("/actions/items-finish", func(_ context.Context, request form.Submit[demos.ItemsValues]) (event.Result, error) {
		raw, err := json.Marshal(request)
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("items-result", "等待提交"), string(raw)))}}, err
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	validator, err := form.NewValidator[demos.ItemsValues]("/actions/items-validate", func(_ context.Context, request form.Validation[demos.ItemsValues]) ([]string, error) {
		return []string{}, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings := demos.ItemsBindings{Finish: finish.Binding(), Validate: validator.Binding()}
	version, err := event.NewEndpoint[input.Change]("/actions/items-version", func(_ context.Context, request input.Change) (event.Result, error) {
		props := demos.ItemsProps(bindings)
		if request.Value == "mismatch" {
			props.Preserve = option.Some(false)
		}
		fragment := event.Replace("items-editor", form.Items(props, demos.ItemsBody(request.Value, bindings)))
		fragment.Reset = request.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("items-editor"), event.WithKind(event.Query))
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings.Version = version.Binding()
	mux.Handle(finish.Path(), app.EventHandler(finish))
	mux.Handle(validator.Path(), app.EventHandler(validator))
	mux.Handle(version.Path(), app.EventHandler(version))
	return demos.ItemsForm(bindings), nil
}
