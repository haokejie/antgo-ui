package docsite

import (
	"context"
	"crypto/rand"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/wave"
	"html"
	"io"
	"net/http"
)

// Audit inputs use only public Go APIs. Normal examples are registered separately
// by the site; edge data, literal rc quirks and failure drivers stay on this route.
var select88Profiles = []string{"mapped", "group-label", "empty-null", "mixed-values", "numeric", "labelled", "collisions", "arrays", "duplicates", "style-clear", "sort-literal", "token-literal", "literal-quirks", "tags", "virtual", "go-content", "cache", "cache-multiple", "memo-cap", "object-label-invalid", "typed-conflict"}

type select88DTO struct {
	ID       string         `json:"id"`
	Text     string         `json:"text"`
	Title    string         `json:"title"`
	Content  string         `json:"content"`
	StyleKey string         `json:"styleKey"`
	Props    map[string]any `json:"props"`
	Details  []int          `json:"details"`
}
type select88Labeled struct {
	Value string  `json:"value"`
	Label *string `json:"label,omitempty"`
}
type select88Bindings[T any] struct {
	change               event.Binding[selectbox.Change[T]]
	selected, deselected event.Binding[selectbox.Selection]
	clear                event.Binding[selectbox.Clear]
	search               event.Binding[selectbox.SearchChange]
}

func select88Endpoint[E any](app *antgo.App, mux *http.ServeMux, path string) (event.Binding[E], error) {
	e, err := event.NewEndpoint[E](path, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}
func select88Callbacks[T any](app *antgo.App, mux *http.ServeMux, profile string) (select88Bindings[T], error) {
	var c select88Bindings[T]
	base := "/events/select88/" + profile + "/"
	var err error
	if c.change, err = select88Endpoint[selectbox.Change[T]](app, mux, base+"change"); err != nil {
		return c, err
	}
	if c.selected, err = select88Endpoint[selectbox.Selection](app, mux, base+"select"); err != nil {
		return c, err
	}
	if c.deselected, err = select88Endpoint[selectbox.Selection](app, mux, base+"deselect"); err != nil {
		return c, err
	}
	if c.clear, err = select88Endpoint[selectbox.Clear](app, mux, base+"clear"); err != nil {
		return c, err
	}
	if c.search, err = select88Endpoint[selectbox.SearchChange](app, mux, base+"search"); err != nil {
		return c, err
	}
	return c, nil
}
func select88Fields() selectbox.FieldNames {
	return selectbox.FieldNames{Value: "id", Label: "text", Options: "items", GroupLabel: "heading"}
}
func select88Data(rows ...any) []selectbox.Option {
	out := make([]selectbox.Option, len(rows))
	for i, row := range rows {
		out[i] = selectbox.Option{Data: row}
	}
	return out
}
func select88Choices() []selectbox.Option {
	return select88Data(
		map[string]any{"text": "FilterAlias", "heading": "Displayed heading", "rank": 0, "items": []any{
			map[string]any{"id": "b", "text": "Beta", "rank": 2, "aliases": []string{"Bee", "Beta"}, "title": "B title", "details": map[string]any{"revision": 1}},
			select88DTO{ID: "a", Text: "Alpha", Title: "A title", Content: "user-content-a", StyleKey: "user-style-a", Props: nil, Details: []int{1, 2}},
			map[string]any{"id": "d", "text": "Disabled", "disabled": true, "rank": 4},
		}},
		map[string]any{"id": "z", "text": "Zulu", "rank": 3},
	)
}
func select88Info(name string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(name)) }
func select88Property(name, field string) expr.Expression {
	return expr.Get(select88Info(name), expr.Literal(field))
}
func select88RankSort() expr.Expression {
	return expr.Call("subtract", expr.Number(expr.Call("coalesce", select88Property("optionA", "rank"), expr.Literal(0))), expr.Number(expr.Call("coalesce", select88Property("optionB", "rank"), expr.Literal(0))))
}
func select88GoLabel(name, text string) nodes.Node {
	return nodes.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, err := fmt.Fprintf(w, `<span data-select88-label="%s"><strong>%s</strong> `, html.EscapeString(name), html.EscapeString(text)); err != nil {
			return err
		}
		if err := checkbox.New(checkbox.Props{}, antgo.Text("附加选项")).Render(ctx, w); err != nil {
			return err
		}
		_, err := io.WriteString(w, "</span>")
		return err
	}))
}
func select88CacheData(version string) ([]selectbox.Option, selectbox.FieldNames) {
	fields := select88Fields()
	a := map[string]any{"id": "a", "text": "Alpha original", "title": nil, "content": "public-a", "styleKey": "public-style-a", "props": nil, "details": map[string]any{"revision": 0}, "items": []any{"opaque", nil, map[string]any{"unrendered": "metadata", "content": "public-only"}}}
	b := map[string]any{"id": "b", "text": "Beta", "title": "Beta title"}
	switch version {
	case "drop":
		return select88Data(map[string]any{"heading": "Cache group", "text": "Cache source", "items": []any{b}}), fields
	case "readd":
		a["text"] = "Alpha replacement"
		a["props"] = false
		a["details"] = map[string]any{"revision": 2}
	case "missing-label":
		delete(a, "text")
		a["details"] = map[string]any{"revision": 3}
	case "null-label":
		a["text"] = nil
		a["details"] = map[string]any{"revision": 4}
	case "rename":
		fields = selectbox.FieldNames{Value: "code", Label: "display", Options: "children", GroupLabel: "caption"}
		return select88Data(map[string]any{"caption": "Cache group", "display": "Cache source", "children": []any{map[string]any{"code": "a", "display": "Alpha renamed", "content": "renamed-public", "styleKey": "renamed-style", "props": false, "details": map[string]any{"revision": 5}, "children": []any{"opaque", nil, map[string]any{"unrendered": "metadata", "content": "public-only"}}}, map[string]any{"code": "b", "display": "Beta renamed"}}}), fields
	}
	return select88Data(map[string]any{"heading": "Cache group", "text": "Cache source", "items": []any{a, b}}), fields
}
func select88Target[T any](profile, version string, c select88Bindings[T]) templ.Component {
	id := "select88-" + profile
	p := selectbox.Props[T]{ID: id, FieldNames: select88Fields(), Options: select88Choices(), Virtual: option.Some(false), ShowSearch: true, AllowClear: true, Placeholder: "选择原始选项", Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnChange: c.change, OnSelect: c.selected, OnDeselect: c.deselected, OnClear: c.clear, OnSearch: c.search}
	switch profile {
	case "mapped":
		p.OptionFilterProp = []string{"text", "aliases"}
	case "group-label":
	case "empty-null":
		p.Options = []selectbox.Option{{Data: map[string]any{"text": "Empty source"}, Label: nodes.Text("Empty group"), Options: []selectbox.Option{}}, {Data: map[string]any{"heading": "Null group", "text": "Null source", "items": nil}}, {Data: map[string]any{"id": "plain", "text": "Plain leaf"}}}
	case "mixed-values":
		p.OnChange = event.Binding[selectbox.Change[T]]{}
		p.Options = select88Data(map[string]any{"id": 0, "text": "Number zero", "data-select88-row": "number"}, map[string]any{"id": "0", "text": "String zero", "data-select88-row": "string"}, map[string]any{"id": nil, "text": "Null value", "data-select88-row": "null"}, map[string]any{"text": "Missing value", "data-select88-row": "missing"})
	case "numeric":
		p.Options = select88Data(map[string]any{"id": 0, "text": "Zero", "data-select88-row": "zero"}, map[string]any{"id": 1.25, "text": "Fraction", "data-select88-row": "fraction"}, map[string]any{"id": nil, "text": nil, "data-select88-row": "null"}, map[string]any{"text": "Missing", "data-select88-row": "missing"})
	case "labelled":
		p.LabelInValue = true
		p.OptionLabelProp = "selected"
		p.Options = select88Data(map[string]any{"id": "a", "text": "Popup Alpha", "selected": "Selected Alpha", "title": nil, "content": "user-content", "styleKey": "user-style", "props": false}, map[string]any{"id": "b", "text": "Popup Beta", "selected": "Selected Beta", "title": "Explicit title", "props": map[string]any{"keep": true}})
	case "collisions":
		p.FieldNames = selectbox.FieldNames{Value: "code", Label: "content", Options: "props", GroupLabel: "styleKey"}
		p.Options = select88Data(map[string]any{"styleKey": "User group heading", "content": "Group filter", "props": []any{map[string]any{"code": "a", "content": "Literal content Alpha", "styleKey": "public-style-a", "props": false, "label": map[string]any{"content": "must-not-render"}, "data-user": "raw-a", "aria-label": "Accessible Alpha", "tabIndex": -1, "title": nil}, map[string]any{"code": "b", "content": "Literal content Beta", "styleKey": "public-style-b", "props": nil, "onClick": "must-not-run", "data-user": "raw-b"}}})
	case "arrays":
		p.OptionFilterProp = []string{"text"}
		p.Options = select88Data(map[string]any{"id": "a", "text": []any{"Array ", 0, false, nil, []any{"nested", " label"}}, "title": nil, "data-select88-row": "array"}, map[string]any{"id": "b", "text": false, "data-select88-row": "false"}, map[string]any{"id": "c", "text": 0, "data-select88-row": "zero-label"}, map[string]any{"id": "d", "text": "", "data-select88-row": "empty-label"})
	case "duplicates":
		p.Options = select88Data(map[string]any{"id": "same", "text": "First duplicate", "details": map[string]any{"source": "first"}}, map[string]any{"id": "same", "text": "Last duplicate", "details": map[string]any{"source": "last"}})
	case "style-clear":
		p.Styles = semantic.Styles{"popup.listItem": {"color": "rgb(255, 0, 0)", "outline-offset": "2px"}}
		p.Options = select88Data(map[string]any{"id": "a", "text": "Clear semantic color", "style": map[string]string{"color": "", "background-color": "rgb(244, 232, 255)"}, "styleKey": "user-style-a", "className": "select88-raw-option", "content": "public-a", "props": nil}, map[string]any{"id": "b", "text": "Inherited semantic color", "styleKey": "public-b", "style": map[string]string{}})
	case "sort-literal":
		p.Options = select88Data(map[string]any{"text": "Sort group", "heading": "Mapped children stay original", "rank": 0, "items": []any{map[string]any{"id": "b", "text": "Beta", "rank": 2}, map[string]any{"id": "a", "text": "Alpha", "rank": 1}}, "options": []any{map[string]any{"rank": 2}, map[string]any{"rank": 1}}}, map[string]any{"id": "z", "text": "Zulu", "rank": 3})
		p.ShowSearch = selectbox.SearchConfig{FilterOption: false, FilterSort: select88RankSort()}
	case "token-literal":
		p.Mode = selectbox.Multiple
		p.TokenSeparators = []string{","}
		p.OptionFilterProp = []string{"text"}
		p.Options = select88Data(map[string]any{"id": "a", "value": "literal-a", "text": "Alpha", "content": "raw-a", "props": false}, map[string]any{"id": "b", "text": "Beta", "styleKey": "raw-b"})
	case "literal-quirks":
		p.Mode = selectbox.Multiple
		p.MaxCount = option.Some(1)
		p.Options = select88Data(map[string]any{"id": "a", "text": "Alpha", "value": "literal-a"}, map[string]any{"id": "b", "text": "Beta", "value": "literal-b"})
	case "tags":
		p.Mode = selectbox.Tags
		p.TokenSeparators = []string{","}
		p.OptionFilterProp = []string{"text"}
		p.ShowSearch = selectbox.SearchConfig{FilterOption: false, FilterSort: expr.Call("subtract", expr.Call("length", expr.String(select88Property("optionA", "text"))), expr.Call("length", expr.String(select88Property("optionB", "text"))))}
	case "memo-cap":
		p.Mode = selectbox.Multiple
		p.MaxCount = option.Some(1)
		p.OnChange = event.Binding[selectbox.Change[T]]{}
		p.Options = select88Data(map[string]any{"id": 0, "value": 0, "text": "Number"}, map[string]any{"id": "0", "value": "0", "text": "String"})
		if version == "controlled" {
			p.Value = option.Some(any([]string{"0"}).(T))
		}
	case "virtual":
		p.Ref = selectbox.NewRef(id)
		p.Virtual = option.Some(true)
		p.Options = nil
		for i := 0; i < 1000; i++ {
			p.Options = append(p.Options, selectbox.Option{Data: map[string]any{"id": fmt.Sprintf("id-%d", i), "text": fmt.Sprintf("Mapped option %d", i), "key": fmt.Sprintf("virtual-key-%d", i), "content": fmt.Sprintf("public-%d", i), "styleKey": fmt.Sprintf("public-style-%d", i), "props": false, "data-row": fmt.Sprint(i)}})
		}
	case "go-content":
		p.PrepareContent = true
		p.OptionFilterProp = []string{"search"}
		p.Options = []selectbox.Option{{Data: map[string]any{"text": "Go filter group", "title": "Go group title", "content": "public-group", "revision": version}, Label: nodes.View(element.HTML("strong")(templ.Attributes{"data-select88-group": "true"}, antgo.Text("Go group"))), Options: []selectbox.Option{
			{Data: map[string]any{"id": "a", "search": "Alpha", "content": "public-a", "styleKey": "public-style-a", "props": nil, "revision": version}, Label: select88GoLabel("a", "Alpha")},
			{Data: map[string]any{"id": "b", "search": "Beta", "content": "public-b", "styleKey": "public-style-b", "props": false, "revision": version}, Label: select88GoLabel("b", "Beta")},
		}}}
		if version == "replace-source" {
			p.Options[0].Options = p.Options[0].Options[1:]
		}
	case "cache", "cache-multiple":
		p.Options, p.FieldNames = select88CacheData(version)
		if profile == "cache-multiple" {
			p.Mode = selectbox.Multiple
			p.DefaultValue = option.Some(any([]string{"a"}).(T))
		}
	case "object-label-invalid":
		p.Options = select88Data(map[string]any{"id": "a", "text": map[string]any{"content": "forged-private-id"}})
	case "typed-conflict":
		p.Options = []selectbox.Option{{Data: map[string]any{"id": "a", "text": "Raw label"}, Label: nodes.Text("Typed label")}}
	}
	// Installation below chooses the matching public Go type for each profile.
	if profile == "cache" || profile == "go-content" || profile == "mapped" || profile == "arrays" || profile == "style-clear" {
		initial := "a"
		p.DefaultValue = option.Some(any(&initial).(T))
	}
	if profile == "labelled" {
		p.DefaultValue = option.Some(any(&select88Labeled{Value: "a"}).(T))
	}
	if profile == "literal-quirks" {
		p.DefaultValue = option.Some(any([]string{"a"}).(T))
	}
	return element.HTML("div")(templ.Attributes{"data-select88-version": version}, selectbox.New(p))
}
func select88Install[T any](app *antgo.App, mux *http.ServeMux, profile string) (func(string) templ.Component, error) {
	c, err := select88Callbacks[T](app, mux, profile)
	if err != nil {
		return nil, err
	}
	build := func(version string) templ.Component { return select88Target(profile, version, c) }
	return build, nil
}
func registerSelectDataMapping(app *antgo.App, mux *http.ServeMux) error {
	bodies := map[string]templ.Component{}
	for _, profile := range select88Profiles {
		var build func(string) templ.Component
		var err error
		switch profile {
		case "token-literal", "literal-quirks", "tags", "cache-multiple", "memo-cap":
			build, err = select88Install[[]string](app, mux, profile)
		case "numeric":
			build, err = select88Install[*float64](app, mux, profile)
		case "labelled":
			build, err = select88Install[*select88Labeled](app, mux, profile)
		default:
			build, err = select88Install[*string](app, mux, profile)
		}
		if err != nil {
			return err
		}
		body := build("initial")
		if profile == "cache" || profile == "cache-multiple" || profile == "go-content" || profile == "memo-cap" {
			region := "select88-" + profile + "-region"
			versions := []string{"same", "replace-source", "fail"}
			if profile == "cache" || profile == "cache-multiple" {
				versions = []string{"same", "drop", "readd", "missing-label", "null-label", "rename", "fail"}
			} else if profile == "memo-cap" {
				versions = []string{"controlled"}
			}
			controls := []templ.Component{}
			for _, version := range versions {
				next := version
				if version == "fail" {
					next = "same"
				}
				endpoint, err := event.NewEndpoint[button.Click]("/actions/select88/"+profile+"/"+version, func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace(region, build(next))}}, nil
				}, event.WithRegions(region))
				if err != nil {
					return err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				controls = append(controls, button.New(button.Props{ID: "select88-" + profile + "-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
			}
			// Driver effects are independent of the Region transaction. Disable only
			// their Wave, as in the existing integration audit, so whole-head
			// rollback equality includes every stylesheet without unrelated effects.
			drivers := config.Provider(config.Props{Wave: &wave.Config{Disabled: true}}, space.New(space.Props{Wrap: true, Size: 8}, controls...))
			body = antgo.Group(antgo.Region(region, body), drivers)
		}
		if profile == "virtual" {
			ref := selectbox.NewRef("select88-virtual")
			body = antgo.Group(body, button.New(button.Props{ID: "select88-virtual-key", OnClick: event.Do[button.Click](ref.ScrollTo(selectbox.ScrollConfig{Key: option.Some[any]("virtual-key-777"), Align: selectbox.ScrollTop}))}, antgo.Text("scroll key")))
		}
		bodies[profile] = antgo.Group(element.HTML("h1")(nil, antgo.Text("Select data mapping "+profile)), body)
	}
	mux.HandleFunc("GET /audit/select-data-mapping", func(w http.ResponseWriter, r *http.Request) {
		body, ok := bodies[r.URL.Query().Get("profile")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		nonce := rand.Text()
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'self'")
		templ.Handler(app.Document(antgo.PageProps{Title: "Select data mapping audit · AntGo UI", Lang: "zh-CN", Nonce: nonce, Config: config.Props{Locale: locale.ZhCN()}}, body)).ServeHTTP(w, r)
	})
	return nil
}
