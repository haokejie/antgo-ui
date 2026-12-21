package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"github.com/haokejie/antgo-ui/wave"
	"net/http"
	"strings"
)

// This audit deliberately uses only public Go APIs. Renderer-specific scenarios
// will be added after that interface is fixed, rather than simulated here.
var select89Profiles = []string{"nullable-default", "nullable-controlled", "nullable-null-option", "dynamic-single", "dynamic-negative-zero", "dynamic-labelled", "dynamic-multiple", "labelled-multiple", "form-labelled", "events-single", "events-multiple", "events-tags", "events-stop", "active-group", "popup-scroll", "portal-focus", "autofocus"}

type select89Labelled struct {
	Value value.Value `json:"value"`
	Label value.Value `json:"label"`
}
type select89FormValues struct {
	City *select89Labelled `json:"city"`
}
type select89Callbacks[T any] struct {
	change                event.Binding[selectbox.Change[T]]
	selectValue, deselect event.Binding[selectbox.Selection]
	clear                 event.Binding[selectbox.Clear]
	search                event.Binding[selectbox.SearchChange]
	open                  event.Binding[selectbox.OpenChange]
	focus                 event.Binding[selectbox.Focus]
	blur                  event.Binding[selectbox.Blur]
	key                   event.Binding[selectbox.InputKeyDown]
	active                event.Binding[selectbox.Active]
	scroll                event.Binding[selectbox.PopupScroll]
	events                event.DOMEvents
}

func select89V(wire string) value.Value {
	var v value.Value
	if err := json.Unmarshal([]byte(wire), &v); err != nil {
		panic(fmt.Errorf("invalid constant Select89 fixture: %w", err))
	}
	return v
}
func select89String(text string) value.Value {
	wire, _ := json.Marshal(struct {
		Kind   string `json:"kind"`
		Scalar string `json:"scalar"`
	}{"string", text})
	return select89V(string(wire))
}
func select89Null() value.Value { return select89V(`{"kind":"null"}`) }
func select89Zero() value.Value { return select89V(`{"kind":"number","number":"0"}`) }
func select89EmptyList() value.Value {
	return select89V(`{"kind":"array","array":{"length":0,"items":{}}}`)
}
func select89Label(v value.Value, label value.Value) *select89Labelled {
	return &select89Labelled{Value: v, Label: label}
}
func select89Fields() selectbox.FieldNames {
	return selectbox.FieldNames{Value: "id", Label: "text", Options: "items", GroupLabel: "heading"}
}
func select89Data(rows ...any) []selectbox.Option {
	out := make([]selectbox.Option, len(rows))
	for i, row := range rows {
		out[i] = selectbox.Option{Data: row}
	}
	return out
}
func select89Options() []selectbox.Option {
	return select89Data(
		map[string]any{"id": 0, "text": "Number zero", "data-select89-row": "number", "content": "public-number", "props": false},
		map[string]any{"id": "0", "text": "String zero", "data-select89-row": "string", "styleKey": "public-string", "props": nil},
		map[string]any{"id": nil, "text": "Null choice", "data-select89-row": "null"},
		map[string]any{"id": "a", "text": "Alpha", "data-select89-row": "a", "details": map[string]any{"revision": 1}},
		map[string]any{"id": "b", "text": "Beta", "data-select89-row": "b", "title": "Beta title"},
		map[string]any{"id": "d", "text": "Disabled", "disabled": true, "data-select89-row": "disabled"},
		map[string]any{"text": "Missing", "data-select89-row": "missing"},
	)
}
func select89Named(profile string) bool {
	return strings.HasPrefix(profile, "events-") || profile == "active-group" || profile == "popup-scroll" || profile == "portal-focus" || profile == "autofocus"
}
func select89Endpoint[E any](mux *http.ServeMux, app *antgo.App, profile, kind string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/events/select89/"+profile+"/"+kind, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func select89Bindings[T any](mux *http.ServeMux, app *antgo.App, profile string) (select89Callbacks[T], error) {
	var c select89Callbacks[T]
	var err error
	if c.change, err = select89Endpoint[selectbox.Change[T]](mux, app, profile, "change"); err != nil {
		return c, err
	}
	if c.selectValue, err = select89Endpoint[selectbox.Selection](mux, app, profile, "select"); err != nil {
		return c, err
	}
	if c.deselect, err = select89Endpoint[selectbox.Selection](mux, app, profile, "deselect"); err != nil {
		return c, err
	}
	if c.clear, err = select89Endpoint[selectbox.Clear](mux, app, profile, "clear"); err != nil {
		return c, err
	}
	if c.search, err = select89Endpoint[selectbox.SearchChange](mux, app, profile, "search"); err != nil {
		return c, err
	}
	if c.open, err = select89Endpoint[selectbox.OpenChange](mux, app, profile, "open"); err != nil {
		return c, err
	}
	if !select89Named(profile) {
		return c, nil
	}
	if c.focus, err = select89Endpoint[selectbox.Focus](mux, app, profile, "focus"); err != nil {
		return c, err
	}
	if c.blur, err = select89Endpoint[selectbox.Blur](mux, app, profile, "blur"); err != nil {
		return c, err
	}
	if c.key, err = select89Endpoint[selectbox.InputKeyDown](mux, app, profile, "input-keydown"); err != nil {
		return c, err
	}
	if c.active, err = select89Endpoint[selectbox.Active](mux, app, profile, "active"); err != nil {
		return c, err
	}
	if c.scroll, err = select89Endpoint[selectbox.PopupScroll](mux, app, profile, "popup-scroll"); err != nil {
		return c, err
	}
	for _, item := range []struct {
		kind    string
		typ     event.DOMType
		capture bool
	}{{"root-keydown-capture", event.KeyDown, true}, {"root-keydown", event.KeyDown, false}, {"root-keyup", event.KeyUp, false}, {"root-mousedown-capture", event.MouseDown, true}, {"root-mousedown", event.MouseDown, false}, {"root-click", event.DOMType("click"), false}, {"root-focus-capture", event.Focus, true}, {"root-blur-capture", event.Blur, true}} {
		binding, e := select89Endpoint[event.DOMEvent](mux, app, profile, item.kind)
		if e != nil {
			return c, e
		}
		listener := event.DOMListener{Type: item.typ, Binding: binding, Capture: item.capture}
		if profile == "events-stop" && item.kind == "root-keydown-capture" {
			listener.PreventDefault = true
			listener.StopPropagation = true
		}
		c.events = append(c.events, listener)
	}
	return c, nil
}
func select89Props[T any](profile string, c select89Callbacks[T]) selectbox.Props[T] {
	return selectbox.Props[T]{ID: "select89-" + profile, FieldNames: select89Fields(), Options: select89Options(), ShowSearch: true, AllowClear: true, Placeholder: "选择模型值", Virtual: option.Some(false), Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnChange: c.change, OnSelect: c.selectValue, OnDeselect: c.deselect, OnClear: c.clear, OnSearch: c.search, OnOpenChange: c.open, OnFocus: c.focus, OnBlur: c.blur, OnInputKeyDown: c.key, OnActive: c.active, OnPopupScroll: c.scroll, Events: c.events}
}
func select89Controls(children ...templ.Component) templ.Component {
	return config.Provider(config.Props{Wave: &wave.Config{Disabled: true}}, space.New(space.Props{Wrap: true, Size: 8, Style: semantic.Style{"margin-top": "12px"}}, children...))
}
func select89Set[T any](profile, name string, model state.Ref[T], next T) templ.Component {
	return button.New(button.Props{ID: "select89-" + profile + "-" + name, OnClick: event.Do[button.Click](state.Set(model, next))}, antgo.Text(name))
}
func select89Probe[T any](profile, name string, model state.Ref[T], expected T) templ.Component {
	return button.New(button.Props{ID: "select89-" + profile + "-is-" + name, DisabledWhen: state.Is(model, expected)}, antgo.Text("is "+name))
}
func select89Mirror[T any](p selectbox.Props[T]) templ.Component {
	return selectbox.New(selectbox.Props[T]{ID: p.ID + "-mirror", Mode: p.Mode, LabelInValue: p.LabelInValue, FieldNames: p.FieldNames, Options: p.Options, Bind: p.Bind, Disabled: option.Some(true), Virtual: option.Some(false), Style: semantic.Style{"width": "320px", "max-width": "100%"}})
}
func select89GoLabel(name, text string) nodes.Node {
	return nodes.View(element.HTML("span")(templ.Attributes{"data-select89-label": name}, antgo.Group(antgo.Text(text+" "), element.HTML("button")(templ.Attributes{"type": "button", "data-select89-child": name}, antgo.Text("child")))))
}
func select89Body(profile, version string, children ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"data-select89-profile": profile, "data-select89-version": version}, antgo.Group(children...))
}
func select89Region(mux *http.ServeMux, app *antgo.App, profile string, build func(string) templ.Component, versions ...string) (templ.Component, error) {
	region := "select89-" + profile + "-region"
	buttons := []templ.Component{}
	for _, version := range versions {
		next := version
		endpoint, err := event.NewEndpoint[button.Click]("/actions/select89/"+profile+"/"+version, func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(region, build(next))}}, nil
		}, event.WithRegions(region))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		buttons = append(buttons, button.New(button.Props{ID: "select89-" + profile + "-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
	}
	return antgo.Group(antgo.Region(region, build("initial")), select89Controls(buttons...)), nil
}
func select89Nullable(mux *http.ServeMux, app *antgo.App, profile string) (templ.Component, error) {
	c, err := select89Bindings[*select89Labelled](mux, app, profile)
	if err != nil {
		return nil, err
	}
	build := func(version string) templ.Component {
		p := select89Props(profile, c)
		p.LabelInValue = true
		p.Options = select89Data(map[string]any{"id": "a", "text": "Alpha", "data-select89-row": "a"}, map[string]any{"id": "b", "text": "Beta", "data-select89-row": "b"})
		if profile == "nullable-null-option" {
			p.Options = append(p.Options, selectbox.Option{Data: map[string]any{"id": nil, "text": "Null choice", "data-select89-row": "null"}})
		}
		if profile == "nullable-controlled" {
			p.Value = option.Null[*select89Labelled]()
			if version == "set-b" {
				p.Value = option.Some(select89Label(select89String("b"), value.Value{}))
			}
		} else {
			p.DefaultValue = option.Null[*select89Labelled]()
		}
		return select89Body(profile, version, selectbox.New(p))
	}
	if profile == "nullable-controlled" {
		return select89Region(mux, app, profile, build, "set-b", "restore-null")
	}
	return build("initial"), nil
}
func select89Dynamic(mux *http.ServeMux, app *antgo.App, profile string) (templ.Component, error) {
	c, err := select89Bindings[value.Value](mux, app, profile)
	if err != nil {
		return nil, err
	}
	initial := value.Value{}
	if strings.Contains(profile, "multiple") || profile == "events-tags" {
		initial = select89EmptyList()
	}
	if profile == "dynamic-negative-zero" {
		initial = select89V(`{"kind":"number","number":"-0"}`)
	}
	if profile == "portal-focus" {
		initial = select89String("a")
	}
	model := state.New("select89-"+profile+"-model", initial)
	build := func(version string) templ.Component {
		p := select89Props(profile, c)
		p.Bind = state.Bind(model)
		if strings.Contains(profile, "multiple") {
			p.Mode = selectbox.Multiple
		}
		if profile == "events-tags" {
			p.Mode = selectbox.Tags
			p.TokenSeparators = []string{","}
		}
		if profile == "active-group" {
			p.LabelInValue = true
			p.DefaultActiveFirstOption = option.Some(false)
			p.Options = select89Data(map[string]any{"heading": "Group", "items": []any{map[string]any{"id": "d", "text": "Disabled", "disabled": true, "data-select89-row": "disabled"}, map[string]any{"id": "a", "text": "Alpha", "data-select89-row": "a"}, map[string]any{"id": "b", "text": "Beta", "data-select89-row": "b"}, map[string]any{"id": nil, "text": "Null choice", "data-select89-row": "null"}, map[string]any{"text": "Missing", "data-select89-row": "missing"}}})
		}
		if profile == "autofocus" {
			p.AutoFocus = true
			p.DefaultOpen = option.Some(true)
		}
		if profile == "popup-scroll" {
			p.Virtual = option.Some(true)
			p.Ref = selectbox.NewRef(p.ID)
			p.Options = nil
			for i := 0; i < 1000; i++ {
				p.Options = append(p.Options, selectbox.Option{Data: map[string]any{"id": fmt.Sprintf("v-%d", i), "text": fmt.Sprintf("Value %d", i), "key": fmt.Sprintf("key-%d", i)}})
			}
		}
		if profile == "portal-focus" {
			p.PrepareContent = true
			p.OptionFilterProp = []string{"search"}
			p.Options = []selectbox.Option{{Data: map[string]any{"id": "a", "search": "Alpha", "content": "public-a", "props": false}, Label: select89GoLabel("a", "Alpha")}, {Data: map[string]any{"id": "b", "search": "Beta", "styleKey": "public-b", "props": nil}, Label: select89GoLabel("b", "Beta")}}
		}
		controls := []templ.Component{select89Set(profile, "undefined", model, value.Value{}), select89Set(profile, "null", model, select89Null()), select89Set(profile, "zero", model, select89Zero()), select89Set(profile, "string-zero", model, select89String("0")), select89Set(profile, "empty", model, select89EmptyList()), select89Probe(profile, "undefined", model, value.Value{}), select89Probe(profile, "null", model, select89Null()), select89Probe(profile, "zero", model, select89Zero()), select89Probe(profile, "negative-zero", model, select89V(`{"kind":"number","number":"-0"}`)), select89Probe(profile, "string-zero", model, select89String("0")), select89Probe(profile, "empty", model, select89EmptyList()), select89Probe(profile, "list-number", model, select89V(`{"kind":"array","array":{"length":1,"items":{"0":{"kind":"number","number":"0"}}}}`)), select89Probe(profile, "list-both", model, select89V(`{"kind":"array","array":{"length":2,"items":{"0":{"kind":"number","number":"0"},"1":{"kind":"string","scalar":"0"}}}}`))}
		if profile == "popup-scroll" {
			ref := selectbox.NewRef(p.ID)
			controls = append(controls, button.New(button.Props{ID: p.ID + "-scroll", OnClick: event.Do[button.Click](ref.ScrollTo(selectbox.ScrollConfig{Top: option.Some(96.0)}))}, antgo.Text("scroll96")))
		}
		return select89Body(profile, version, selectbox.New(p), select89Controls(controls...))
	}
	if select89Named(profile) {
		return select89Region(mux, app, profile, build, "refresh")
	}
	return build("initial"), nil
}
func select89LabelModel(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	profile := "dynamic-labelled"
	c, err := select89Bindings[*select89Labelled](mux, app, profile)
	if err != nil {
		return nil, err
	}
	initial := select89Label(select89String("a"), value.Value{})
	model := state.New("select89-"+profile+"-model", initial)
	p := select89Props(profile, c)
	p.LabelInValue = true
	p.Bind = state.Bind(model)
	labels := []struct {
		name  string
		label value.Value
	}{{"missing", value.Value{}}, {"null", select89Null()}, {"false", select89V(`{"kind":"boolean","scalar":false}`)}, {"zero", select89Zero()}, {"empty", select89String("")}, {"array", select89V(`{"kind":"array","array":{"length":4,"items":{"0":{"kind":"string","scalar":"Array "},"1":{"kind":"number","number":"0"},"2":{"kind":"boolean","scalar":false},"3":{"kind":"null"}}}}`)}}
	controls := []templ.Component{select89Set(profile, "clear-model", model, (*select89Labelled)(nil)), select89Probe(profile, "clear-model", model, (*select89Labelled)(nil)), select89Probe(profile, "chosen-b", model, select89Label(select89String("b"), select89String("Beta"))), select89Probe(profile, "chosen-a", model, select89Label(select89String("a"), select89String("Alpha")))}
	for _, item := range labels {
		next := select89Label(select89String("a"), item.label)
		controls = append(controls, select89Set(profile, "label-"+item.name, model, next), select89Probe(profile, "label-"+item.name, model, next))
	}
	return select89Body(profile, "initial", selectbox.New(p), select89Mirror(p), select89Controls(controls...)), nil
}
func select89LabelList(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	profile := "labelled-multiple"
	c, err := select89Bindings[[]select89Labelled](mux, app, profile)
	if err != nil {
		return nil, err
	}
	initial := []select89Labelled{{Value: select89Zero()}, {Value: select89String("0"), Label: select89Null()}}
	model := state.New("select89-"+profile+"-model", initial)
	p := select89Props(profile, c)
	p.Mode = selectbox.Multiple
	p.LabelInValue = true
	p.Bind = state.Bind(model)
	return select89Body(profile, "initial", selectbox.New(p), select89Mirror(p), select89Controls(select89Set(profile, "empty", model, []select89Labelled{}), select89Set(profile, "null", model, []select89Labelled(nil)), select89Probe(profile, "empty", model, []select89Labelled{}), select89Probe(profile, "null", model, []select89Labelled(nil)))), nil
}
func select89Form(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	profile := "form-labelled"
	c, err := select89Bindings[*select89Labelled](mux, app, profile)
	if err != nil {
		return nil, err
	}
	changed, err := select89Endpoint[form.ValuesChange](mux, app, profile, "form-values")
	if err != nil {
		return nil, err
	}
	finished, err := select89Endpoint[form.Submit[select89FormValues]](mux, app, profile, "form-finish")
	if err != nil {
		return nil, err
	}
	ref := form.NewRef("select89-form", option.Some(select89FormValues{}))
	p := select89Props(profile, c)
	p.LabelInValue = true
	return select89Body(profile, "initial", form.New(form.Props[select89FormValues]{ID: "select89-form", Ref: ref, Layout: "vertical", OnValuesChange: changed, OnFinish: finished}, form.Item(form.ItemProps{Name: form.Path("city"), Label: "City", ValidateTriggers: []string{"blur"}, Rules: []form.Rule{form.Required("请选择城市")}}, selectbox.New(p))), select89Controls(button.New(button.Props{ID: "select89-form-labelled-set", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("city"), select89Label(select89String("b"), value.Value{})))}, antgo.Text("set b")), button.New(button.Props{ID: "select89-form-labelled-null", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("city"), (*select89Labelled)(nil)))}, antgo.Text("set null")), button.New(button.Props{ID: "select89-form-labelled-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("reset")), button.New(button.Props{ID: "select89-form-labelled-submit", OnClick: event.Do[button.Click](ref.Submit())}, antgo.Text("submit")), select89Probe(profile, "null-model", ref.Values(), select89FormValues{}), select89Probe(profile, "chosen-a", ref.Values(), select89FormValues{City: select89Label(select89String("a"), select89String("Alpha"))}), select89Probe(profile, "set-b", ref.Values(), select89FormValues{City: select89Label(select89String("b"), value.Value{})}))), nil
}
func SelectModelEventsAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	out := []Scenario{}
	for _, profile := range select89Profiles {
		var body templ.Component
		var err error
		switch {
		case strings.HasPrefix(profile, "nullable-"):
			body, err = select89Nullable(mux, app, profile)
		case profile == "dynamic-labelled":
			body, err = select89LabelModel(mux, app)
		case profile == "labelled-multiple":
			body, err = select89LabelList(mux, app)
		case profile == "form-labelled":
			body, err = select89Form(mux, app)
		default:
			body, err = select89Dynamic(mux, app, profile)
		}
		if err != nil {
			return nil, err
		}
		out = append(out, Scenario{ID: "select89-" + profile + "-demo", Title: profile, Description: "Select model and public event audit", Content: antgo.Group(body, element.HTML("button")(templ.Attributes{"id": "select89-outside", "type": "button"}, antgo.Text("outside"))), Wide: true})
	}
	return out, nil
}
