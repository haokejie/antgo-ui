package demos

import (
	"context"
	"fmt"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

func cascaderAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/cascader/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func cascaderAuditOptions() []cascader.Option {
	return []cascader.Option{
		{Value: "root", Label: content.Text("Projects"), Children: []cascader.Option{
			{Value: "a", Label: content.Text("Alpha")},
			{Value: "b", Label: content.Text("Beta")},
			{Value: "disabled", Label: content.Text("Disabled"), Disabled: true},
			{Value: "locked", Label: content.Text("Checkbox disabled"), DisableCheckbox: true},
		}},
		{Value: "other", Label: content.Text("Other"), Children: []cascader.Option{{Value: "c", Label: content.Text("Gamma")}}},
	}
}

func cascaderAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (cascader.Props[string], error) {
	p := cascader.Props[string]{Ref: cascader.NewRef(id), Key: key.String(id), Class: id + "-root", Options: cascaderAuditOptions(), Placeholder: "Choose a path", Style: semantic.Style{"width": "320px", "max-width": "100%"}}
	var err error
	if p.OnChange, err = cascaderAuditEndpoint[cascader.Change[string]](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnSearch, err = cascaderAuditEndpoint[cascader.SearchChange](mux, app, profile, id+"/search"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = cascaderAuditEndpoint[cascader.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnClear, err = cascaderAuditEndpoint[cascader.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	return p, nil
}

func cascaderAuditPanel(mux *http.ServeMux, app *antgo.App, profile, id string) (cascader.PanelProps[string], error) {
	changed, err := cascaderAuditEndpoint[cascader.Change[string]](mux, app, profile, id+"/change")
	return cascader.PanelProps[string]{ID: id, Key: key.String(id), Class: id + "-root", Options: cascaderAuditOptions(), OnChange: changed, Style: semantic.Style{"max-width": "100%"}}, err
}

// CascaderAudit 对照真实路径通知、Select 输入、独立面板和 Go 内容边界。
func CascaderAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"single", "multiple", "search-panel", "content-region", "collapsed"} {
		provider := config.Props{ID: "cascader-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "cascader-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: "ca-outside"}, antgo.Text("Outside cascader"))}
		switch profile {
		case "single":
			provider.Cascader = &config.CascaderConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "ca-provider-root", "popup.root": "ca-provider-popup", "popup.list": "ca-provider-list", "popup.listItem": "ca-provider-option"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.1px"}, "popup.listItem": {"color": "rgb(60, 80, 100)"}}}}
			for _, id := range []string{"ca-single", "ca-controlled", "ca-hover"} {
				p, err := cascaderAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				switch id {
				case "ca-single":
					p.DefaultValue = option.Some([]string{"root", "a"})
					p.ClassNames = semantic.ClassNames{"root": "ca-local-root", "popup.root": "ca-local-popup", "popup.listItem": "ca-local-option"}
					p.Styles = semantic.Styles{"root": {"letter-spacing": "0.2px"}, "popup.listItem": {"font-weight": "500"}}
				case "ca-controlled":
					p.Value = option.Some([]string{"root", "b"})
				case "ca-hover":
					p.ChangeOnSelect, p.ExpandTrigger, p.AllowClear = true, cascader.Hover, false
				}
				children = append(children, cascader.New[string](p))
			}
		case "multiple":
			for _, id := range []string{"ca-multiple", "ca-child"} {
				p, err := cascaderAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				q := cascader.MultipleProps[string]{Ref: p.Ref, Key: p.Key, Class: p.Class, Options: p.Options, Placeholder: p.Placeholder, Style: p.Style, OnChange: p.OnChange, OnSearch: p.OnSearch, OnOpenChange: p.OnOpenChange, OnClear: p.OnClear, DefaultValue: option.Some([][]string{{"root", "a"}})}
				if id == "ca-child" {
					q.ShowCheckedStrategy, q.DefaultValue = cascader.ShowChild, option.Some([][]string{{"root", "a"}, {"root", "b"}})
				}
				children = append(children, cascader.Multiple[string](q))
			}
		case "collapsed":
			selected := state.New("ca-collapsed-selected", [][]string{{"root", "a"}, {"root", "b"}, {"other", "c"}})
			p := cascader.MultipleProps[string]{ID: "ca-collapsed", Key: key.String("ca-collapsed"), Options: cascaderAuditOptions(), ShowCheckedStrategy: cascader.ShowChild, MaxTagCount: 1, Bind: state.Bind(selected)}
			p.RenderMaxTagPlaceholder = func(_ context.Context, items []cascader.OmittedTag) (content.Node, error) {
				values := make([][]string, len(items))
				for index, item := range items {
					if err := item.Path.Decode(&values[index]); err != nil {
						return content.Node{}, err
					}
				}
				return content.Text(fmt.Sprintf("Hidden %v", values)), nil
			}
			p.TagRender = func(_ context.Context, info cascader.TagRenderInfo) (content.Node, error) {
				if info.IsMaxTag {
					return content.Text("Paths " + info.Label.TextValue()), nil
				}
				return info.Label, nil
			}
			renderer, err := cascader.NewRenderer[string]("/queries/cascader/collapsed/render", p, cascader.RendererConfig{Version: "ca-rest@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, renderer.Cascader(),
				button.New(button.Props{ID: "ca-collapsed-two", OnClick: event.Do[button.Click](state.Set(selected, [][]string{{"root", "a"}, {"other", "c"}}))}, antgo.Text("Show two")),
				button.New(button.Props{ID: "ca-collapsed-one", OnClick: event.Do[button.Click](state.Set(selected, [][]string{{"root", "a"}}))}, antgo.Text("Show one")),
			)
		case "search-panel":
			provider.Direction = config.RTL
			p, err := cascaderAuditProps(mux, app, profile, "ca-search")
			if err != nil {
				return nil, err
			}
			p.ShowSearch = cascader.SearchConfig{Limit: false, MatchInputWidth: option.Some(false), AutoClearSearchValue: option.Some(false)}
			children = append(children, cascader.New[string](p))
			panel, err := cascaderAuditPanel(mux, app, profile, "ca-panel")
			if err != nil {
				return nil, err
			}
			panel.DefaultValue = option.Some([]string{"root", "a"})
			multi, err := cascaderAuditPanel(mux, app, profile, "ca-panel-multiple")
			if err != nil {
				return nil, err
			}
			children = append(children, cascader.Panel[string](panel), cascader.MultiplePanel[string](cascader.MultiplePanelProps[string]{ID: multi.ID, Key: multi.Key, Class: multi.Class, Options: multi.Options, Style: multi.Style, OnChange: multi.OnChange, DefaultValue: option.Some([][]string{{"root", "a"}})}))
		case "content-region":
			bound := state.New("ca-bound-path", []string{"root", "a"})
			p, err := cascaderAuditProps(mux, app, profile, "ca-bound")
			if err != nil {
				return nil, err
			}
			p.Bind = state.Bind(bound)
			field, err := cascaderAuditProps(mux, app, profile, "ca-form")
			if err != nil {
				return nil, err
			}
			panel, err := cascaderAuditPanel(mux, app, profile, "ca-content")
			if err != nil {
				return nil, err
			}
			changed, err := cascaderAuditEndpoint[input.Change](mux, app, profile, "input")
			if err != nil {
				return nil, err
			}
			values, err := cascaderAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[cascaderDemoForm]]("/events/cascader/"+profile+"/finish", func(_ context.Context, data form.Submit[cascaderDemoForm]) (event.Result, error) {
				if len(data.Values.Path) != 2 {
					return event.Result{}, fmt.Errorf("cascader audit: typed path needs two segments")
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			formRef := form.NewRef("ca-form-owner", option.Some(cascaderDemoForm{Path: []string{"root", "a"}}))
			body := func(revision string) templ.Component {
				q := panel
				label := "Beta"
				if revision != "0" {
					label = "Beta revised"
				}
				q.Options = []cascader.Option{
					{Value: "root", Label: content.Text("Workspace"), Children: []cascader.Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "draft", Label: content.Text("Draft")}, {Value: "b", Label: content.Text(label)}}},
					{Value: "other", Label: content.Text("Other"), Children: []cascader.Option{{Value: "c", Label: content.Text("Gamma")}}},
				}
				q.DefaultValue, q.OptionRender = option.Some([]string{"root", "a"}), cascaderGoOption(changed)
				return antgo.Group(
					element.New("span", element.Props{ID: "ca-revision"}, antgo.Text(revision)),
					cascader.New[string](p), cascader.Panel[string](q),
					form.New(form.Props[cascaderDemoForm]{Ref: formRef, Layout: "vertical", OnValuesChange: values, OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("path"), Label: "Project path"}, cascader.New[string](field)), button.New(button.Props{ID: "ca-submit", HTMLType: button.Submit}, antgo.Text("Submit")), button.New(button.Props{ID: "ca-reset", HTMLType: button.Reset}, antgo.Text("Reset"))),
				)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/cascader/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ca-content-region", body("1"))}}, nil
			}, event.WithRegions("ca-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/cascader/"+profile+"/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ca-content-region", element.New("span", element.Props{ID: "ca-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("ca-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children,
				button.New(button.Props{ID: "ca-set", OnClick: event.Do[button.Click](state.Set(bound, []string{"other", "c"}))}, antgo.Text("Set Gamma")),
				button.New(button.Props{ID: "ca-focus", OnClick: event.Do[button.Click](p.Ref.Focus())}, antgo.Text("Focus")),
				button.New(button.Props{ID: "ca-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur")),
				button.New(button.Props{ID: "ca-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")),
				button.New(button.Props{ID: "ca-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")),
				element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%"}}, antgo.Region("ca-content-region", body("0"))),
			)
		}
		scenes = append(scenes, Scenario{ID: "cascader-" + profile + "-demo", Title: profile, Description: "Native Cascader " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "cascader-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "720px", "max-width": "100%", "min-width": "0"}}, children...))})
	}
	return scenes, nil
}
