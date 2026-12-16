package docsite

import (
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func switchScenarios(app *antgo.App, mux *http.ServeMux) ([]demos.Scenario, error) {
	endpoint := func(path, model string) (*event.Endpoint[switcher.Change], error) {
		return event.NewEndpoint[switcher.Change](path, func(_ context.Context, value switcher.Change) (event.Result, error) {
			data, err := json.Marshal(value)
			if err != nil {
				return event.Result{}, err
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(state.New(model, ""), string(data)))}}, nil
		})
	}
	change, err := endpoint("/actions/switch-change", "switch-change")
	if err != nil {
		return nil, err
	}
	click, err := endpoint("/actions/switch-click", "switch-click")
	if err != nil {
		return nil, err
	}
	update, err := event.NewEndpoint[input.Change]("/actions/switch-region", func(_ context.Context, value input.Change) (event.Result, error) {
		fragment := event.Replace("switch-editor", demos.SwitchRegion(value.Value))
		fragment.Reset = value.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("switch-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	finish, err := event.NewEndpoint[form.Submit[demos.SwitchValues]]("/actions/switch-form", func(_ context.Context, value form.Submit[demos.SwitchValues]) (event.Result, error) {
		data, err := json.Marshal(value.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("switch-form-reply", ""), string(data)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	dom, err := event.NewEndpoint[event.DOMEvent]("/actions/switch-dom", func(_ context.Context, value event.DOMEvent) (event.Result, error) {
		data, err := json.Marshal(value)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("switch-dom-result", ""), string(data)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	providerUpdate, err := event.NewEndpoint[input.Change]("/actions/switch-provider-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("switch-function-editor", demos.SwitchProviderRegion(value.Value, dom.Binding()))}}, nil
	}, event.WithRegions("switch-function-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	waveUpdate, err := event.NewEndpoint[input.Change]("/actions/wave-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("wave-editor", demos.WaveRegion(value.Value, dom.Binding()))}}, nil
	}, event.WithRegions("wave-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	contractUpdate, err := event.NewEndpoint[input.Change]("/actions/switch-contract-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("switch-contract-editor", demos.SwitchContractRegion(value.Value))}}, nil
	}, event.WithRegions("switch-contract-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	ref, err := demos.SwitchSemanticReference()
	if err != nil {
		return nil, err
	}

	for _, handler := range []interface {
		Path() string
		ServeHTTP(http.ResponseWriter, *http.Request)
	}{change, click, update, finish, dom, providerUpdate, waveUpdate, contractUpdate} {
		mux.Handle(handler.Path(), app.EventHandler(handler))
	}
	scenarios := append(demos.Switches(change.Binding(), click.Binding(), update.Binding(), finish.Binding()), demos.SwitchAdvanced(ref, dom.Binding(), change.Binding(), providerUpdate.Binding()), demos.SwitchTokenDemo())
	scenarios = append(scenarios, demos.WaveDemos(dom.Binding(), waveUpdate.Binding())...)
	return append(scenarios, demos.SwitchContracts(change.Binding(), contractUpdate.Binding())...), nil
}
