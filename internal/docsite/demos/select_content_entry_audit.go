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

var select90ContentBases = []string{"single", "multiple", "responsive", "values", "region", "group-default", "group-mapped", "group-filter-sort", "group-virtual", "group-tags", "motion-region", "motion-flip"}

type select90Audit struct {
	mu     sync.Mutex
	bodies map[string]int
	calls  []map[string]any
}

func (a *select90Audit) body(version string, child templ.Component) nodes.Node {
	return nodes.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := ctx.Err(); err != nil {
			return err
		}
		a.mu.Lock()
		a.bodies[version]++
		a.mu.Unlock()
		return child.Render(ctx, w)
	}))
}
func (a *select90Audit) stats(w http.ResponseWriter, _ *http.Request) {
	a.mu.Lock()
	defer a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err := json.NewEncoder(w).Encode(map[string]any{"bodies": a.bodies, "calls": a.calls}); err != nil {
		panic(err)
	}
}
func (a *select90Audit) reset(w http.ResponseWriter, _ *http.Request) {
	a.mu.Lock()
	a.bodies = map[string]int{}
	a.calls = []map[string]any{}
	a.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
}
func select90Endpoint[E any](mux *http.ServeMux, app *antgo.App, profile, kind string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/events/select90/"+profile+"/"+kind, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func select90Records(raw ...map[string]any) []selectbox.Option {
	out := make([]selectbox.Option, len(raw))
	for i, r := range raw {
		out[i] = selectbox.Option{Data: r}
	}
	return out
}
func select90Options(base string) []selectbox.Option {
	if base == "group-virtual" {
		out := select90Records(map[string]any{"value": "top", "label": "Top", "groupOption": true})
		for group := 0; group < 20; group++ {
			children := make([]any, 50)
			for j := range children {
				n := group*50 + j
				children[j] = map[string]any{"value": fmt.Sprintf("v-%04d", n), "label": fmt.Sprintf("Value %04d", n), "groupOption": false, "rank": n}
			}
			out = append(out, selectbox.Option{Data: map[string]any{"label": fmt.Sprintf("Group %02d", group), "options": children}})
		}
		return out
	}
	if base == "group-default" || base == "group-tags" {
		return select90Records(
			map[string]any{"value": "top", "label": "Top", "groupOption": true},
			map[string]any{"label": "Group", "options": []any{map[string]any{"value": "a", "label": "Alpha", "groupOption": false, "content": "public-content", "styleKey": "public-style", "props": false}, map[string]any{"value": "b", "label": "Beta", "groupOption": true, "disabled": true}}},
			map[string]any{"label": "Empty", "options": []any{}},
			map[string]any{"value": "tail", "label": "Tail", "groupOption": false})
	}
	if strings.HasPrefix(base, "group-") {
		return select90Records(
			map[string]any{"id": "top", "text": "Top", "value": "literal-top", "options": []any{"public-metadata"}, "groupOption": true, "title": "30"},
			map[string]any{"caption": "Group", "title": "10", "items": []any{map[string]any{"id": "a", "text": "Alpha", "groupOption": false, "title": "20", "content": "public-content", "styleKey": "public-style", "props": false, "items": []any{"opaque", nil, map[string]any{"unrendered": true}}}, map[string]any{"id": "b", "text": "Beta", "groupOption": true, "disabled": true, "title": "10"}}},
			map[string]any{"caption": "Empty", "title": "20", "items": []any{}},
			map[string]any{"id": "tail", "text": "Tail", "value": "literal-tail", "groupOption": false, "title": "40"})
	}
	return select90Records(map[string]any{"value": "a", "label": "Alpha"}, map[string]any{"value": "b", "label": "Beta"}, map[string]any{"value": "d", "label": "Disabled", "disabled": true})
}
func select90Placeholder(id, base, version string, a *select90Audit, bound state.Ref[string], checked state.Ref[bool]) nodes.Node {
	draft := input.Props{ID: id + "-draft", Key: key.String("placeholder-draft"), DefaultValue: option.Some("draft"), Size: "small", Style: semantic.Style{"width": "72px", "pointer-events": "auto"}, Attrs: templ.Attributes{"aria-label": "Placeholder draft"}}
	if base == "region" || strings.HasPrefix(base, "motion-") {
		draft.DefaultValue = option.Value[string]{}
		draft.Value = option.Some("server-" + version)
	}
	children := []templ.Component{
		element.HTML("strong")(templ.Attributes{"data-select90-version": version}, antgo.Text("Placeholder "+version)),
		input.New(draft),
		input.New(input.Props{ID: id + "-bound", Key: key.String("placeholder-bound"), Bind: state.Bind(bound), Size: "small", Style: semantic.Style{"width": "72px", "pointer-events": "auto"}, Attrs: templ.Attributes{"aria-label": "Placeholder model"}}),
		element.New("span", element.Props{Style: semantic.Style{"pointer-events": "auto"}}, checkbox.New(checkbox.Props{ID: id + "-flag", Key: key.String("placeholder-flag"), Bind: state.Bind(checked)}, antgo.Text("flag"))),
	}
	if version == "fail" {
		children = append(children, alert.New(alert.Props{ID: id + "-alert", Title: nodes.Text("New placeholder resource"), Type: alert.Info, ShowIcon: option.Some(false)}))
	}
	return a.body(version, element.HTML("span")(templ.Attributes{"data-select90-placeholder": "content"}, antgo.Group(children...)))
}
func select90ContentOne(mux *http.ServeMux, app *antgo.App, base, profile string, a *select90Audit) (templ.Component, error) {
	id := "select90-" + profile
	bound := state.New(id+"-bound-model", "bound")
	checked := state.New(id+"-checked-model", false)
	change, err := select90Endpoint[selectbox.Change[value.Value]](mux, app, profile, "change")
	if err != nil {
		return nil, err
	}
	selected, err := select90Endpoint[selectbox.Selection](mux, app, profile, "select")
	if err != nil {
		return nil, err
	}
	deselected, err := select90Endpoint[selectbox.Selection](mux, app, profile, "deselect")
	if err != nil {
		return nil, err
	}
	search, err := select90Endpoint[selectbox.SearchChange](mux, app, profile, "search")
	if err != nil {
		return nil, err
	}
	clear, err := select90Endpoint[selectbox.Clear](mux, app, profile, "clear")
	if err != nil {
		return nil, err
	}
	p := selectbox.Props[value.Value]{ID: id, Ref: selectbox.NewRef(id), Key: key.String("content-entry"), Options: select90Options(base), ShowSearch: selectbox.SearchConfig{OptionFilterProp: []string{"label"}}, AllowClear: true, Virtual: option.Some(base == "group-virtual" || base == "single"), Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnChange: change, OnSelect: selected, OnDeselect: deselected, OnSearch: search, OnClear: clear}
	if base == "responsive" {
		for i := 0; i < 5; i++ {
			p.Options = append(p.Options, selectbox.Option{Data: map[string]any{"value": fmt.Sprintf("extra-%d", i), "label": fmt.Sprintf("Extra option %d", i)}})
		}
	}
	if base == "multiple" || base == "responsive" || base == "group-tags" {
		p.Mode = selectbox.Multiple
	}
	if base == "responsive" {
		p.MaxTagCount = selectbox.Responsive
	}
	if base == "group-tags" {
		p.Mode = selectbox.Tags
		p.ShowSearch = selectbox.SearchConfig{FilterOption: false}
	}
	if base == "group-mapped" || base == "group-filter-sort" {
		p.FieldNames = selectbox.FieldNames{Value: "id", Label: "text", Options: "items", GroupLabel: "caption"}
		p.ShowSearch = selectbox.SearchConfig{OptionFilterProp: []string{"text"}}
	}
	if base == "group-filter-sort" {
		p.FilterSort = select87Sort()
	}
	if base == "group-virtual" {
		p.ListHeight = option.Some(128.0)
	}
	if strings.HasPrefix(base, "group-") {
		renderer, err := selectbox.NewRenderer("/actions/select90-render/"+profile, p, selectbox.RendererConfig{Version: "source-1", Option: func(_ context.Context, i selectbox.OptionRenderInfo) (nodes.Node, error) {
			a.mu.Lock()
			a.calls = append(a.calls, map[string]any{"value": i.Value, "key": i.Key, "title": i.Title, "option": i.Option, "index": i.Index, "disabled": i.Disabled, "groupOption": i.GroupOption})
			a.mu.Unlock()
			return a.body("option", element.HTML("span")(templ.Attributes{"data-select90-option": select89RenderText(i.Value), "data-select90-index": i.Index, "data-select90-group": fmt.Sprint(i.GroupOption)}, antgo.Group(element.HTML("strong")(nil, select89RenderNode(i.DefaultLabel)), element.HTML("small")(nil, antgo.Text(fmt.Sprintf(" #%d %t", i.Index, i.GroupOption)))))), nil
		}})
		if err != nil {
			return nil, err
		}
		mux.Handle(renderer.Path(), app.EventHandler(renderer))
		return antgo.Group(renderer.Select(), button.New(button.Props{ID: id + "-scroll", OnClick: event.Do[button.Click](selectbox.NewRef(id).ScrollTo(selectbox.ScrollConfig{Index: option.Some(520.0), Align: selectbox.ScrollTop}))}, antgo.Text("scroll520"))), nil
	}
	if base == "values" {
		placeholders := []struct {
			name  string
			value any
		}{{"nil", nil}, {"empty-string", ""}, {"undefined-node", nodes.Node{}}, {"null-node", nodes.Null()}, {"false-node", nodes.Bool(false)}, {"zero-node", nodes.Number(0)}, {"fragment", nodes.View(antgo.Group(antgo.Text("Fragment "), element.HTML("strong")(nil, antgo.Text("0"))))}}
		children := []templ.Component{}
		for _, ph := range placeholders {
			q := p
			q.ID = id + "-" + ph.name
			q.Ref = selectbox.NewRef(q.ID)
			q.Key = key.String(ph.name)
			q.Placeholder = ph.value
			children = append(children, element.HTML("div")(templ.Attributes{"data-select90-scalar": ph.name}, selectbox.New(q)))
		}
		return antgo.Group(children...), nil
	}
	build := func(version string) templ.Component {
		q := p
		if strings.HasPrefix(base, "motion-") && version == "refresh" {
			q.Style = semantic.Style{"width": "280px", "max-width": "100%"}
		}
		q.Placeholder = select90Placeholder(id, base, version, a, bound, checked)
		return element.HTML("div")(templ.Attributes{"data-select90-owner": version}, antgo.Group(selectbox.New(q), input.New(input.Props{ID: id + "-mirror", Bind: state.Bind(bound), Style: semantic.Style{"width": "120px"}, ReadOnly: true}), checkbox.New(checkbox.Props{ID: id + "-mirror-flag", Bind: state.Bind(checked)}, antgo.Text("model"))))
	}
	if base != "region" && !strings.HasPrefix(base, "motion-") {
		return build("initial"), nil
	}
	region := id + "-region"
	buttons := []templ.Component{}
	for _, version := range []string{"refresh", "fail"} {
		next := version
		endpoint, err := event.NewEndpoint[button.Click]("/actions/select90/"+profile+"/"+next, func(context.Context, button.Click) (event.Result, error) {
			result := event.Result{Fragments: []event.Fragment{event.Replace(region, build(next))}}
			if next == "fail" {
				result.Commands = []event.Command{event.Send(state.Set(bound, "rejected-model"))}
			}
			return result, nil
		}, event.WithRegions(region))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		buttons = append(buttons, button.New(button.Props{ID: id + "-" + next, OnClick: endpoint.Binding()}, antgo.Text(next)))
	}
	body := antgo.Group(antgo.Region(region, build("initial")), antgo.Group(buttons...))
	if base == "motion-flip" {
		// Real flow space permits ordinary scrolling to both flip geometries.
		spacer := func() templ.Component {
			return element.New("div", element.Props{Style: semantic.Style{"height": "1200px"}})
		}
		return antgo.Group(spacer(), body, spacer()), nil
	}
	return body, nil
}

// SelectContentEntryAudit uses ordinary placeholder sources and explicit Go option
// callbacks. Stats distinguish one actual Go Render from declaration/callback work.
func SelectContentEntryAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	out := []Scenario{}
	for _, base := range select90ContentBases {
		for _, engine := range []string{"cr", "ff"} {
			profile := base + "-" + engine
			a := &select90Audit{bodies: map[string]int{}, calls: []map[string]any{}}
			mux.HandleFunc("GET /audit/select90/"+profile+"/stats", a.stats)
			mux.HandleFunc("POST /audit/select90/"+profile+"/control", a.reset)
			body, err := select90ContentOne(mux, app, base, profile, a)
			if err != nil {
				return nil, err
			}
			out = append(out, Scenario{ID: "select90-" + profile + "-demo", Title: profile, Description: "Placeholder content and trusted grouped option metadata", Content: config.Provider(config.Props{Wave: &wave.Config{Disabled: true}}, antgo.Group(body, element.HTML("button")(templ.Attributes{"id": "select90-outside", "type": "button"}, antgo.Text("outside")))), Wide: true})
		}
	}
	return out, nil
}

// SelectContentThemeWidthAudit exercises only public token commands. Neither
// endpoint returns a Region or renders another Go component after initial SSR.
func SelectContentThemeWidthAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	out := []Scenario{}
	for _, engine := range []string{"cr", "ff"} {
		profile := "theme-width-" + engine
		id, scope := "select90-"+profile, "select90-"+profile+"-theme"
		a := &select90Audit{bodies: map[string]int{}, calls: []map[string]any{}}
		mux.HandleFunc("GET /audit/select90/"+profile+"/stats", a.stats)
		mux.HandleFunc("POST /audit/select90/"+profile+"/control", a.reset)
		selected := state.New(id+"-value-model", "a")
		children := []templ.Component{
			selectbox.New(selectbox.Props[string]{ID: id, Key: key.String("theme-width"), Bind: state.Bind(selected), Options: select90Options("single"), Placeholder: "Theme curve", Virtual: option.Some(false), Style: semantic.Style{"width": "var(--ant-control-height)"}}),
			input.New(input.Props{ID: id + "-mirror", Bind: state.Bind(selected), ReadOnly: true, Style: semantic.Style{"width": "120px"}}),
		}
		for _, action := range []struct {
			name   string
			height int
		}{{"grow", 40}, {"shrink", 32}} {
			height := action.height
			endpoint, err := event.NewEndpoint[button.Click]("/actions/select90/"+profile+"/"+action.name, func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Commands: []event.Command{event.Send(config.SetToken(config.TokenTarget{Scope: scope, Name: "controlHeight"}, height))}}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			children = append(children, button.New(button.Props{ID: id + "-" + action.name, OnClick: endpoint.Binding()}, antgo.Text(action.name)))
		}
		body := config.Provider(config.Props{ID: scope, Theme: &theme.Config{Token: theme.Token{"controlHeight": 32}, Hashed: option.Some(true)}, Wave: &wave.Config{Disabled: true}}, element.New("div", element.Props{Style: semantic.Style{"width": "320px", "max-width": "100%", "display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "8px"}}, children...))
		out = append(out, Scenario{ID: id + "-demo", Title: profile, Description: "Theme-only width reversal preserves the same Select and selected model", Content: a.body("initial", body).Component(), Wide: true})
	}
	return out, nil
}

// SelectContentThemeRollbackAudit isolates failure injection from normal width profiles.
func SelectContentThemeRollbackAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	out := []Scenario{}
	for _, engine := range []string{"cr", "ff"} {
		profile := "theme-rollback-" + engine
		id, scope := "select90-"+profile, "select90-"+profile+"-theme"
		a := &select90Audit{bodies: map[string]int{}, calls: []map[string]any{}}
		mux.HandleFunc("GET /audit/select90/"+profile+"/stats", a.stats)
		mux.HandleFunc("POST /audit/select90/"+profile+"/control", a.reset)
		selected := state.New(id+"-value-model", "a")
		children := []templ.Component{
			selectbox.New(selectbox.Props[string]{ID: id, Key: key.String("theme-width"), Bind: state.Bind(selected), Options: select90Options("single"), Placeholder: "Theme curve", Virtual: option.Some(false), Style: semantic.Style{"width": "var(--ant-control-height)"}}),
			input.New(input.Props{ID: id + "-mirror", Bind: state.Bind(selected), ReadOnly: true, Style: semantic.Style{"width": "120px"}}),
		}
		for _, action := range []struct {
			name   string
			height int
		}{{"grow", 40}, {"shrink", 32}} {
			height := action.height
			endpoint, err := event.NewEndpoint[button.Click]("/actions/select90/"+profile+"/"+action.name, func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Commands: []event.Command{event.Send(config.SetToken(config.TokenTarget{Scope: scope, Name: "controlHeight"}, height))}}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			children = append(children, button.New(button.Props{ID: id + "-" + action.name, OnClick: endpoint.Binding()}, antgo.Text(action.name)))
		}
		body := config.Provider(config.Props{ID: scope, Theme: &theme.Config{Token: theme.Token{"controlHeight": 32}, Hashed: option.Some(true)}, Wave: &wave.Config{Disabled: true}}, element.New("div", element.Props{Style: semantic.Style{"width": "320px", "max-width": "100%", "display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "8px"}}, children...))
		out = append(out, Scenario{ID: id + "-demo", Title: profile, Description: "Theme CSS failure atomically restores the same Select, model and native width", Content: a.body("initial", body).Component(), Wide: true})
	}
	return out, nil
}
