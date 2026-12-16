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
	"github.com/haokejie/antgo-ui/value"
	"net/http"
)

func providerScenario(app *antgo.App, mux *http.ServeMux) (demos.Scenario, error) {
	outerChange, err := event.NewEndpoint[form.ProviderChange]("/actions/provider-outer-change", func(_ context.Context, request form.ProviderChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	innerChange, err := event.NewEndpoint[form.ProviderChange]("/actions/provider-inner-change", func(_ context.Context, request form.ProviderChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	innerFinish, err := event.NewEndpoint[form.ProviderFinish]("/actions/provider-inner-finish", func(_ context.Context, request form.ProviderFinish) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	ownChange, err := event.NewEndpoint[form.FieldsChange]("/actions/provider-own-change", func(_ context.Context, request form.FieldsChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return demos.Scenario{}, err
	}
	ownFinish, err := event.NewEndpoint[form.Submit[demos.ProviderValues]]("/actions/provider-own-finish", func(_ context.Context, request form.Submit[demos.ProviderValues]) (event.Result, error) {
		return event.Result{}, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	queried, err := event.NewEndpoint[value.Value]("/actions/provider-queried", func(_ context.Context, request value.Value) (event.Result, error) {
		name, present, err := request.Lookup("name")
		if err != nil {
			return event.Result{}, err
		}
		if !present {
			return event.Result{}, fmt.Errorf("missing queried name")
		}
		var text string
		if err = name.Decode(&text); err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("provider-query-result", antgo.Text("目标实例当前名称："+text))}}, nil
	}, event.WithRegions("provider-query-result"), event.WithKind(event.Query))
	if err != nil {
		return demos.Scenario{}, err
	}
	outerFinish, err := event.NewEndpoint[form.ProviderFinish]("/actions/provider-outer-finish", func(_ context.Context, request form.ProviderFinish) (event.Result, error) {
		var source string
		if request.Name.IsUndefined() {
			return event.Result{}, nil
		}
		if err := request.Name.Decode(&source); err != nil {
			return event.Result{}, err
		}
		if source != "source" && source != "renamed" {
			return event.Result{}, nil
		}
		target, ok := request.Forms["target"]
		if !ok {
			return event.Result{}, fmt.Errorf("missing live target")
		}
		name, present, err := request.Values.Lookup("name")
		if err != nil {
			return event.Result{}, err
		}
		if !present {
			return event.Result{}, fmt.Errorf("missing source name")
		}
		var text string
		if err = name.Decode(&text); err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{
			form.Capture(target.IsFieldTouched(form.Path("name")), state.New("provider-captured", false)),
			target.SetFieldsValue(map[string]any{"name": "来自源表单：" + text}),
			target.ValidateFields(form.ValidateOptions{Names: []form.NamePath{form.Path("name")}, OnSuccess: queried.Binding()}),
			event.Send(state.Set(state.New("provider-finished", false), true)),
		}}, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings := demos.ProviderBindings{OuterChange: outerChange.Binding(), InnerChange: innerChange.Binding(), OuterFinish: outerFinish.Binding(), InnerFinish: innerFinish.Binding(), OwnChange: ownChange.Binding(), OwnFinish: ownFinish.Binding()}
	version, err := event.NewEndpoint[input.Change]("/actions/provider-version", func(_ context.Context, request input.Change) (event.Result, error) {
		fragment := event.Replace("provider-editor", demos.ProviderBody(request.Value, bindings))
		fragment.Reset = request.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("provider-editor"), event.WithKind(event.Query))
	if err != nil {
		return demos.Scenario{}, err
	}
	bindings.Version = version.Binding()
	for _, endpoint := range []struct {
		path    string
		handler http.Handler
	}{{outerChange.Path(), outerChange}, {innerChange.Path(), innerChange}, {innerFinish.Path(), innerFinish}, {outerFinish.Path(), outerFinish}, {ownChange.Path(), ownChange}, {ownFinish.Path(), ownFinish}, {queried.Path(), queried}, {version.Path(), version}} {
		mux.Handle(endpoint.path, app.EventHandler(endpoint.handler))
	}
	return demos.ProviderForm(bindings), nil
}
