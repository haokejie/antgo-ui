package docsite

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"net/http"
)

// The diagnostic demo has its own explicit development App; normal docs remain production-like.
func warningDemo(app *antgo.App, mux *http.ServeMux) (*antgo.App, func(bool, string) []demos.Scenario, error) {
	options, err := AppOptions()
	if err != nil {
		return nil, nil, err
	}
	options.Development = true
	development, err := antgo.New(options)
	if err != nil {
		return nil, nil, err
	}
	endpoint := func(path string) (*event.Endpoint[input.Change], error) {
		return event.NewEndpoint[input.Change](path, func(_ context.Context, value input.Change) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("warning-editor", demos.WarningRegion(value.Value))}}, nil
		}, event.WithRegions("warning-editor"), event.WithKind(event.Query))
	}
	devUpdate, err := endpoint("/actions/warning-region")
	if err != nil {
		return nil, nil, err
	}
	productionUpdate, err := endpoint("/actions/warning-production-region")
	if err != nil {
		return nil, nil, err
	}
	mux.Handle(devUpdate.Path(), development.EventHandler(devUpdate))
	mux.Handle(productionUpdate.Path(), app.EventHandler(productionUpdate))
	return development, func(dev bool, initial string) []demos.Scenario {
		if dev {
			return demos.Warnings(devUpdate.Binding(), initial)
		}
		return demos.Warnings(productionUpdate.Binding(), initial)
	}, nil
}
