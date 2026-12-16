package docsite

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"net/http"
)

func tokenWarningDemo(mux *http.ServeMux) (*antgo.App, *antgo.App, func(bool, string, string) []demos.Scenario, error) {
	makeApp := func(dev bool) (*antgo.App, error) {
		opts, err := AppOptions()
		if err != nil {
			return nil, err
		}
		opts.Algorithms, err = demos.ThemeRegistry(demos.TokenWarningDefinition())
		if err != nil {
			return nil, err
		}
		opts.Development = dev
		opts.ThemeEndpoint = "/actions/token-warning-theme-production"
		if dev {
			opts.ThemeEndpoint = "/actions/token-warning-theme-development"
		}
		return antgo.New(opts)
	}
	dev, err := makeApp(true)
	if err != nil {
		return nil, nil, nil, err
	}
	prod, err := makeApp(false)
	if err != nil {
		return nil, nil, nil, err
	}
	endpoint := func(path string) (*event.Endpoint[input.Change], error) {
		return event.NewEndpoint[input.Change](path, func(_ context.Context, v input.Change) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("token-warning-region", demos.TokenWarningRegion(v.Value))}}, nil
		}, event.WithRegions("token-warning-region"), event.WithKind(event.Query))
	}
	d, err := endpoint("/actions/token-warning-region-development")
	if err != nil {
		return nil, nil, nil, err
	}
	p, err := endpoint("/actions/token-warning-region-production")
	if err != nil {
		return nil, nil, nil, err
	}
	mux.Handle(d.Path(), dev.EventHandler(d))
	mux.Handle(p.Path(), prod.EventHandler(p))
	mux.Handle(dev.ThemeEndpoint(), dev.ThemeHandler())
	mux.Handle(prod.ThemeEndpoint(), prod.ThemeHandler())
	return dev, prod, func(development bool, initial, view string) []demos.Scenario {
		if development {
			return demos.TokenWarnings(d.Binding(), initial, view)
		}
		return demos.TokenWarnings(p.Binding(), initial, view)
	}, nil
}

const tokenWarningExample = `app, err := antgo.New(antgo.Options{Development: true,
    WarningHandler: func(message antgo.Warning) { log.Print(message.Message) },
})
// Theme token warnings do not use Warning.Strict aggregation.
config.Provider(config.Props{Warning: &config.WarningConfig{Strict: option.Some(false)},
    Theme: &theme.Config{Components: map[string]theme.Component{
        "Layout": {Token: theme.Token{"colorBgBody": "#edf2fa"}},
        "Skeleton": {Token: theme.Token{"color": "#ccd9ea"}},
    }},
}, layout.New(layout.Props{}), skeleton.New(skeleton.Props{}))
`
