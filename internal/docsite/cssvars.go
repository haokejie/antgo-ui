package docsite

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"net/http"
)

func cssvarDemo(app *antgo.App, mux *http.ServeMux) (*event.Endpoint[input.Change], error) {
	endpoint, err := event.NewEndpoint[input.Change]("/actions/cssvar-region", func(_ context.Context, v input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("cssvar-editor", demos.CSSVarRegion(v.Value))}}, nil
	}, event.WithKind(event.Query), event.WithRegions("cssvar-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint, nil
}
