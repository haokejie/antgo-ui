package demos

import (
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"github.com/haokejie/antgo-ui/wave"
	"io"
	"net/http"
	"strings"
	"sync"

	"github.com/a-h/templ"
)

// Engine-specific profiles prevent independent browser runs from sharing audit
// counters. The renderer and all application operations still use public APIs.
var select89RendererBases = []string{"window", "selection", "mapped", "labels", "tags", "popup-origin", "popup-empty", "popup-footer", "theme", "lifecycle", "recovery", "resource"}

type select89RenderAudit struct {
	mu        sync.Mutex
	calls     []map[string]any
	bodies    map[string]int
	cancelled int
	gate      chan struct{}
	fail      bool
	rich      bool
}

func (a *select89RenderAudit) enter(ctx context.Context, kind string, data map[string]any) error {
	a.mu.Lock()
	data["kind"] = kind
	a.calls = append(a.calls, data)
	gate, fail := a.gate, a.fail
	a.mu.Unlock()
	if gate != nil {
		select {
		case <-gate:
		case <-ctx.Done():
			a.mu.Lock()
			a.cancelled++
			a.mu.Unlock()
			return ctx.Err()
		}
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	if fail {
		return fmt.Errorf("select renderer audit: requested failure")
	}
	return nil
}
func (a *select89RenderAudit) body(kind string, body templ.Component) nodes.Node {
	return nodes.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := ctx.Err(); err != nil {
			return err
		}
		a.mu.Lock()
		a.bodies[kind]++
		a.mu.Unlock()
		return body.Render(ctx, w)
	}))
}
func (a *select89RenderAudit) serveStats(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	a.mu.Lock()
	raw, err := json.Marshal(map[string]any{"calls": a.calls, "bodies": a.bodies, "cancelled": a.cancelled, "held": a.gate != nil, "rich": a.rich})
	a.mu.Unlock()
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	_, _ = w.Write(raw)
}
func (a *select89RenderAudit) control(w http.ResponseWriter, r *http.Request) {
	var c struct {
		Reset   bool  `json:"reset"`
		Hold    bool  `json:"hold"`
		Release bool  `json:"release"`
		Fail    bool  `json:"fail"`
		Rich    *bool `json:"rich"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&c); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	a.mu.Lock()
	if (c.Release || c.Reset) && a.gate != nil {
		close(a.gate)
		a.gate = nil
	}
	if c.Hold && a.gate == nil {
		a.gate = make(chan struct{})
	}
	if c.Reset {
		a.calls = []map[string]any{}
		a.bodies = map[string]int{}
		a.cancelled = 0
	}
	a.fail = c.Fail
	if c.Rich != nil {
		a.rich = *c.Rich
	}
	if c.Reset {
		a.rich = false
	}
	a.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
}
func select89RenderText(v value.Value) string {
	if v.Kind() == "undefined" || v.Kind() == "null" {
		return v.Kind()
	}
	if v.Kind() == "string" {
		var text string
		if err := v.Decode(&text); err != nil {
			panic(fmt.Errorf("invalid renderer audit string: %w", err))
		}
		return text
	}
	raw, err := v.JSON()
	if err != nil {
		panic(fmt.Errorf("invalid renderer audit value: %w", err))
	}
	return string(raw)
}
func select89RenderNode(n nodes.Node) templ.Component {
	switch n.Kind() {
	case "", "null", "bool":
		return antgo.Group()
	case "text":
		return antgo.Text(n.TextValue())
	case "number":
		return antgo.Text(fmt.Sprint(n.NumberValue()))
	case "view":
		return n.Component()
	default:
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("unsupported audit node %q", n.Kind()) })
	}
}
func select89RenderLabelData(i selectbox.LabelRenderInfo) map[string]any {
	return map[string]any{"value": i.Value, "key": i.Key, "title": i.Title, "option": i.Option, "disabled": i.Disabled, "closable": i.Closable, "defaultKind": i.DefaultLabel.Kind()}
}
func select89RenderOptions(base string) []selectbox.Option {
	if base == "window" || base == "selection" || base == "lifecycle" || base == "recovery" || base == "resource" {
		out := make([]selectbox.Option, 10000)
		for i := range out {
			out[i] = selectbox.Option{Data: map[string]any{"id": fmt.Sprintf("v-%05d", i), "text": fmt.Sprintf("Value %05d", i), "key": fmt.Sprintf("key-%05d", i), "rank": i, "content": "public-content", "styleKey": "public-style", "props": false}}
		}
		return out
	}
	if base == "mapped" {
		return select89Data(map[string]any{"id": "before", "text": "Before", "title": "40", "value": "literal-before"}, map[string]any{"heading": "Group", "items": []any{map[string]any{"id": "d", "text": "Disabled", "disabled": true, "title": "5"}, map[string]any{"id": "a", "text": "Alpha", "title": "30", "value": "literal-a", "content": "public-content", "props": false}, map[string]any{"id": "b", "text": "Beta", "title": "10", "styleKey": "public-style", "props": nil}}}, map[string]any{"id": "after", "text": "After", "title": "20"}, map[string]any{"heading": "Empty", "items": []any{}})
	}
	if base == "labels" {
		out := []selectbox.Option{}
		for _, name := range []string{"default", "undefined", "null", "false", "zero", "empty"} {
			out = append(out, selectbox.Option{Data: map[string]any{"id": name, "text": "Business " + name, "details": map[string]any{"name": name}}})
		}
		return append(out, selectbox.Option{Data: map[string]any{"id": "array", "text": []any{"Array ", 0, false, nil}, "title": nil}})
	}
	if base == "tags" {
		return select89Data(map[string]any{"id": "a", "text": "A😀Z", "title": "Alpha title"}, map[string]any{"id": "b", "text": "Beta", "disabled": true}, map[string]any{"id": "c", "text": []any{"C", 0, false, nil}}, map[string]any{"id": "d", "text": "Delta"})
	}
	return select89Data(map[string]any{"id": "a", "text": "Alpha"}, map[string]any{"id": "b", "text": "Beta"}, map[string]any{"id": "c", "text": "Charlie"})
}
func select89RendererOne(mux *http.ServeMux, app *antgo.App, base, profile string, audit *select89RenderAudit) (templ.Component, error) {
	ref := selectbox.NewRef("select89-render-" + profile)
	model := state.New(ref.ID()+"-model", value.Value{})
	c, err := select89Bindings[value.Value](mux, app, "render-"+profile)
	if err != nil {
		return nil, err
	}
	var childStop event.Binding[event.DOMEvent]
	if base == "theme" || base == "recovery" || base == "resource" {
		childStop, err = select89Endpoint[event.DOMEvent](mux, app, "render-"+profile, "child-stop")
		if err != nil {
			return nil, err
		}
	}
	p := selectbox.Props[value.Value]{Ref: ref, Key: key.String("renderer"), Bind: state.Bind(model), FieldNames: select89Fields(), Options: select89RenderOptions(base), ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"text"}}, AllowClear: true, Virtual: option.Some(base == "window" || base == "selection" || base == "lifecycle" || base == "recovery" || base == "resource"), Placeholder: "选择渲染项", Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnChange: c.change, OnSelect: c.selectValue, OnDeselect: c.deselect, OnClear: c.clear, OnSearch: c.search, OnOpenChange: c.open}
	if base == "selection" || base == "lifecycle" || base == "recovery" || base == "resource" {
		model = state.New(ref.ID()+"-model", select89String("v-00038"))
		p.Bind = state.Bind(model)
	}
	if base == "labels" {
		model = state.New(ref.ID()+"-model", select89String("default"))
		p.Bind = state.Bind(model)
	}
	if base == "tags" {
		model = state.New(ref.ID()+"-model", select89V(`{"kind":"array","array":{"length":3,"items":{"0":{"kind":"string","scalar":"a"},"1":{"kind":"string","scalar":"b"},"2":{"kind":"string","scalar":"c"}}}}`))
		p.Bind = state.Bind(model)
		p.Mode = selectbox.Multiple
		p.MaxTagCount = 2
		p.MaxTagTextLength = option.Some(2.0)
	}
	if base == "mapped" {
		title := func(name string) expr.Expression {
			return expr.Number(expr.Call("coalesce", expr.Get(select87Get(name), expr.Literal("title")), expr.Literal("")))
		}
		p.ShowSearch = selectbox.SearchConfig{OptionFilterProp: []string{"text"}, FilterSort: expr.Call("subtract", title("optionA"), title("optionB"))}
	}
	cfg := selectbox.RendererConfig{Version: "renderer-audit-v1"}
	if base != "labels" && base != "tags" {
		cfg.Option = func(ctx context.Context, i selectbox.OptionRenderInfo) (nodes.Node, error) {
			if err := audit.enter(ctx, "option", map[string]any{"value": i.Value, "key": i.Key, "title": i.Title, "option": i.Option, "index": i.Index, "disabled": i.Disabled, "defaultKind": i.DefaultLabel.Kind()}); err != nil {
				return nodes.Node{}, err
			}
			if base == "theme" || base == "recovery" || base == "resource" {
				name := select89RenderText(i.Value)
				draft := state.New(ref.ID()+"-child-draft-"+name, "draft-"+name)
				checked := state.New(ref.ID()+"-child-checked-"+name, true)
				stop := event.DOMEvents{{Type: event.MouseDown, Binding: childStop, StopPropagation: true}, {Type: event.DOMType("click"), Binding: childStop, StopPropagation: true}}
				children := antgo.Group(select89RenderNode(i.DefaultLabel),
					element.New("span", element.Props{ID: ref.ID() + "-check-stop-" + name, Events: stop}, checkbox.New(checkbox.Props{ID: ref.ID() + "-check-" + name, Key: key.String("check-" + name), Bind: state.Bind(checked)}, antgo.Text("flag"))),
					input.New(input.Props{ID: ref.ID() + "-input-" + name, Key: key.String("input-" + name), Bind: state.Bind(draft), Events: stop, Style: semantic.Style{"width": "130px"}}))
				audit.mu.Lock()
				rich := audit.rich
				audit.mu.Unlock()
				if base == "resource" && rich {
					children = antgo.Group(children, alert.New(alert.Props{ID: ref.ID() + "-alert-" + name, Key: key.String("alert-" + name), Title: nodes.Text("Resource " + name), Type: alert.Info, ShowIcon: option.Some(false)}))
				}
				return audit.body("option", element.HTML("div")(templ.Attributes{"data-select89-rkind": "option", "data-select89-value": name, "data-select89-index": i.Index}, children)), nil
			}
			return audit.body("option", element.HTML("span")(templ.Attributes{"data-select89-rkind": "option", "data-select89-value": select89RenderText(i.Value), "data-select89-index": i.Index}, antgo.Group(element.HTML("strong")(nil, select89RenderNode(i.DefaultLabel)), element.HTML("small")(nil, antgo.Text(fmt.Sprintf(" #%d", i.Index)))))), nil
		}
	}
	if base == "selection" || base == "labels" || base == "tags" || base == "lifecycle" {
		cfg.Label = func(ctx context.Context, i selectbox.LabelRenderInfo) (nodes.Node, error) {
			if err := audit.enter(ctx, "label", select89RenderLabelData(i)); err != nil {
				return nodes.Node{}, err
			}
			if base == "labels" {
				switch select89RenderText(i.Value) {
				case "undefined":
					return nodes.Node{}, nil
				case "null":
					return nodes.Null(), nil
				case "false":
					return nodes.Bool(false), nil
				case "zero":
					return nodes.Number(0), nil
				case "empty":
					return nodes.Text(""), nil
				case "array":
					return i.DefaultLabel, nil
				}
			}
			if base == "tags" {
				if select89RenderText(i.Value) == "a" {
					return nodes.Text("L😀Z"), nil
				}
				return i.DefaultLabel, nil
			}
			return audit.body("label", element.HTML("strong")(templ.Attributes{"data-select89-rkind": "label"}, select89RenderNode(i.DefaultLabel))), nil
		}
	}
	if base == "tags" {
		cfg.Tag = func(ctx context.Context, i selectbox.TagRenderInfo) (nodes.Node, error) {
			data := select89RenderLabelData(i.LabelRenderInfo)
			data["isMaxTag"] = i.IsMaxTag
			data["hasClose"] = i.OnClose != nil
			index := value.Value{}
			if n, ok := i.Index.Get(); ok {
				index = select89V(fmt.Sprintf(`{"kind":"number","number":"%d"}`, n))
			}
			data["index"] = index
			data["labelKind"] = i.Label.Kind()
			data["labelText"] = ""
			if i.Label.Kind() == "text" {
				exact, err := i.Label.Value()
				if err != nil {
					return nodes.Node{}, err
				}
				raw, err := exact.JSON()
				if err != nil {
					return nodes.Node{}, err
				}
				data["labelText"] = json.RawMessage(raw)
			}
			if err := audit.enter(ctx, "tag", data); err != nil {
				return nodes.Node{}, err
			}
			children := []templ.Component{select89RenderNode(i.Label.Content())}
			if i.Closable {
				children = append(children, button.New(button.Props{ID: ref.ID() + "-close-" + select89RenderText(i.Value), HTMLType: button.Button, Type: button.Text, Size: button.Small, OnClick: event.Do[button.Click](i.OnClose)}, antgo.Text("×")))
			}
			return audit.body("tag", element.HTML("span")(templ.Attributes{"data-select89-rkind": "tag", "data-select89-value": select89RenderText(i.Value), "data-select89-rest": fmt.Sprint(i.IsMaxTag)}, antgo.Group(children...))), nil
		}
		cfg.MaxTagPlaceholder = func(ctx context.Context, i selectbox.RestRenderInfo) (nodes.Node, error) {
			items := []map[string]any{}
			for _, item := range i.Omitted {
				items = append(items, select89RenderLabelData(item))
			}
			if err := audit.enter(ctx, "rest", map[string]any{"omitted": items, "disabled": i.Disabled, "isMaxTag": i.IsMaxTag}); err != nil {
				return nodes.Node{}, err
			}
			return nodes.Text(fmt.Sprintf("Rest %d", len(i.Omitted))), nil
		}
	}
	if strings.HasPrefix(base, "popup-") || base == "theme" || base == "lifecycle" {
		footerModel := state.New(ref.ID()+"-footer-model", "draft")
		cfg.Popup = func(ctx context.Context, i selectbox.PopupRenderInfo) (nodes.Node, error) {
			if err := audit.enter(ctx, "popup", map[string]any{"search": i.Search}); err != nil {
				return nodes.Node{}, err
			}
			if base == "popup-empty" {
				return nodes.Null(), nil
			}
			children := []templ.Component{}
			if base == "popup-origin" || base == "theme" || base == "lifecycle" || base == "recovery" || base == "resource" {
				children = append(children, i.Origin())
			}
			children = append(children, element.HTML("div")(templ.Attributes{"data-select89-rkind": "footer"}, input.New(input.Props{ID: ref.ID() + "-footer", Key: key.String("footer"), Bind: state.Bind(footerModel), Style: semantic.Style{"width": "150px"}, Attrs: templ.Attributes{"aria-label": "Go footer"}})))
			body := templ.Component(element.HTML("div")(templ.Attributes{"data-select89-rkind": "popup"}, antgo.Group(children...)))
			if base == "theme" {
				body = config.Provider(config.Props{ID: ref.ID() + "-popup-theme", Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#722ed1", "controlHeight": 40, "fontSize": 18}}}, body)
			}
			return audit.body("popup", body), nil
		}
	}
	renderer, err := selectbox.NewRenderer("/actions/select89-render/"+profile, p, cfg)
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	var selectBody templ.Component = renderer.Select()
	if base == "lifecycle" || base == "recovery" || base == "resource" {
		selectBody, err = select89Region(mux, app, "render-"+profile, func(version string) templ.Component {
			if version == "destroy" {
				return antgo.Group()
			}
			return select89Body("render-"+profile, version, renderer.Select())
		}, "region-refresh", "region-fail", "destroy")
		if err != nil {
			return nil, err
		}
	}
	content := antgo.Group(selectBody, select89Controls(button.New(button.Props{ID: ref.ID() + "-refresh", OnClick: event.Do[button.Click](renderer.Refresh())}, antgo.Text("Refresh")), button.New(button.Props{ID: ref.ID() + "-scroll", OnClick: event.Do[button.Click](ref.ScrollTo(selectbox.ScrollConfig{Index: option.Some(5000.0), Align: selectbox.ScrollTop}))}, antgo.Text("index5000")), button.New(button.Props{ID: ref.ID() + "-scroll8000", OnClick: event.Do[button.Click](ref.ScrollTo(selectbox.ScrollConfig{Index: option.Some(8000.0), Align: selectbox.ScrollTop}))}, antgo.Text("index8000")), select89Set("render-"+profile, "model38", model, select89String("v-00038")), select89Set("render-"+profile, "model9000", model, select89String("v-09000")), select89Set("render-"+profile, "set-b", model, select89String("b")), select89Probe("render-"+profile, "model38", model, select89String("v-00038")), select89Probe("render-"+profile, "model9000", model, select89String("v-09000")), select89Probe("render-"+profile, "undefined", model, value.Value{})))
	return config.Provider(config.Props{Wave: &wave.Config{Disabled: true}}, content), nil
}
func SelectRendererAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	stats := map[string]*select89RenderAudit{}
	out := []Scenario{}
	for _, base := range select89RendererBases {
		for _, engine := range []string{"cr", "ff"} {
			profile := base + "-" + engine
			a := &select89RenderAudit{calls: []map[string]any{}, bodies: map[string]int{}}
			stats[profile] = a
			body, err := select89RendererOne(mux, app, base, profile, a)
			if err != nil {
				return nil, err
			}
			out = append(out, Scenario{ID: "select89-renderer-" + profile + "-demo", Title: profile, Description: "Explicit Go renderer audit", Content: antgo.Group(body, element.HTML("button")(templ.Attributes{"id": "select89-render-outside", "type": "button"}, antgo.Text("outside"))), Wide: true})
		}
	}
	mux.HandleFunc("GET /audit/select-renderer/stats", func(w http.ResponseWriter, r *http.Request) {
		a := stats[r.URL.Query().Get("profile")]
		if a == nil {
			http.NotFound(w, r)
			return
		}
		a.serveStats(w, r)
	})
	mux.HandleFunc("POST /audit/select-renderer/control", func(w http.ResponseWriter, r *http.Request) {
		a := stats[r.URL.Query().Get("profile")]
		if a == nil {
			http.NotFound(w, r)
			return
		}
		a.control(w, r)
	})
	return out, nil
}
