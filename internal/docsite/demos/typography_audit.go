package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

func typographyAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/typography/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func typographyAuditEdit(mux *http.ServeMux, app *antgo.App, name string) (*typography.EditConfig, error) {
	start, err := typographyAuditEndpoint[struct{}](mux, app, name+"/start")
	if err != nil {
		return nil, err
	}
	change, err := typographyAuditEndpoint[string](mux, app, name+"/change")
	if err != nil {
		return nil, err
	}
	cancel, err := typographyAuditEndpoint[struct{}](mux, app, name+"/cancel")
	if err != nil {
		return nil, err
	}
	end, err := typographyAuditEndpoint[struct{}](mux, app, name+"/end")
	if err != nil {
		return nil, err
	}
	return &typography.EditConfig{OnStart: start, OnChange: change, OnCancel: cancel, OnEnd: end}, nil
}

func typographyAuditProps(id string) typography.Props {
	return typography.Props{ID: id, Key: key.String(id), Class: "caller-typography", RootClass: "caller-root", ClassNames: semantic.ClassNames{"root": "local-root", "actions": "local-actions", "action": "local-action", "textarea": "local-textarea"}, Styles: semantic.Styles{"root": {"font-variant-numeric": "tabular-nums"}, "actions": {"vertical-align": "baseline"}, "action": {"color": "rgb(30, 90, 140)"}, "textarea": {"letter-spacing": "0.3px"}}}
}

func typographyAuditFrame(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{ID: id + "-frame", Style: semantic.Style{"box-sizing": "content-box"}}, child)
}

// TypographyAudit 保留真实编辑器、剪贴板和浏览器测量，不替业务自动更新正文。
func TypographyAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"presentation", "edit-copy", "ellipsis"} {
		provider := config.Props{ID: "typography-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "typography-audit"}}, Typography: &semantic.Config{Class: "provider-typography", ClassNames: semantic.ClassNames{"root": "provider-root", "actions": "provider-actions", "action": "provider-action", "textarea": "provider-textarea"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "actions": {"margin-inline-start": "6px"}, "action": {"outline-color": "rgb(80, 100, 130)"}, "textarea": {"background-color": "rgb(248, 250, 252)"}}}}
		block := func(id string, node content.Node) typography.BlockProps {
			p := typographyAuditProps(id)
			p.Content = node
			return typography.BlockProps{Props: p}
		}
		frame := typographyAuditFrame
		children := []templ.Component{}
		switch profile {
		case "presentation":
			provider.Direction = config.RTL
			article := typographyAuditProps("typography-article")
			article.Component, article.Nodes = "section", []content.Node{content.Text("Article "), content.Number(0)}
			decorated := block("typography-decorated", content.Node{})
			decorated.Nodes = []content.Node{content.Text("Decorated "), content.Number(0)}
			decorated.Strong, decorated.Underline, decorated.Delete, decorated.Code, decorated.Mark, decorated.Keyboard, decorated.Italic = true, true, true, true, true, true, true
			paragraph := block("typography-paragraph", content.Node{})
			paragraph.Nodes, paragraph.Type = []content.Node{content.Text("Alpha "), content.Number(0), content.Bool(false), content.Text(" Ω")}, typography.Secondary
			small := block("typography-small-title", content.Text("Small heading"))
			small.Type = typography.Danger
			link := block("typography-disabled-link", content.Text("Disabled style link"))
			link.Disabled, link.Shimmer = true, true
			click, err := typographyAuditEndpoint[event.DOMEvent](mux, app, "disabled-link/click")
			if err != nil {
				return nil, err
			}
			link.Events = event.DOMEvents{{Type: "click", Binding: click}}
			children = append(children, frame(article.ID, typography.New(article)), frame("typography-title", typography.Title(typography.TitleProps{BlockProps: block("typography-title", content.Text("Native heading")), Level: option.Some(2.0)})), frame(small.ID, typography.Title(typography.TitleProps{BlockProps: small, Level: option.Some(5.0)})), frame(decorated.ID, typography.Text(decorated)), frame(paragraph.ID, typography.Paragraph(paragraph)), frame(link.ID, typography.Link(typography.LinkProps{BlockProps: link, Href: option.Some("#typography-target")})), frame("typography-blank-link", typography.Link(typography.LinkProps{BlockProps: block("typography-blank-link", content.Text("New context link")), Href: option.Some("#typography-target"), Target: option.Some("_blank")})), frame("typography-go-content", typography.Paragraph(block("typography-go-content", content.View(element.HTML("span")(templ.Attributes{"id": "typography-go-child"}, antgo.Text("Go content")))))))
			shimmer := block("typography-shimmer", content.Text("Processing"))
			shimmer.Shimmer = typography.ShimmerConfig{Duration: [2]float64{1.5, 0.75}}
			children = append(children, frame(shimmer.ID, typography.Text(shimmer)))
		case "edit-copy":
			for _, name := range []string{"edit", "controlled", "bound"} {
				q, err := typographyAuditEdit(mux, app, name)
				if err != nil {
					return nil, err
				}
				p := block("typography-"+name, content.Text("Display remains"))
				switch name {
				case "edit":
					q.Text, q.TriggerType, q.MaxLength = option.Some("Seed"), []string{"icon", "text"}, option.Some(80)
					q.AutoSize = typography.AutoSizeOptions{MinRows: option.Some(1.0), MaxRows: option.Some(3.0)}
					q.Tooltip = content.Text("Edit source")
					p.Actions = &typography.ActionsConfig{Placement: "start"}
				case "controlled":
					q.Text, q.Editing = option.Some("Controlled seed"), option.Some(false)
					p.Content = content.Text("Controlled display")
				case "bound":
					q.Text = option.Some("Bound seed")
					q.EditingBind = state.Bind(state.New("typography-bound-editing", false))
					p.Content = content.Text("Bound display")
				}
				p.Editable = q
				child := frame(p.ID, typography.Paragraph(p))
				if name == "bound" {
					child = antgo.Region("typography-bound-region", child)
				}
				children = append(children, child)
			}
			for _, name := range []string{"copy-default", "copy-html", "copy-failure"} {
				copy, err := typographyAuditEndpoint[event.DOMEvent](mux, app, name+"/copy")
				if err != nil {
					return nil, err
				}
				p := block("typography-"+name, content.Text("Explicit copy"))
				q := &typography.CopyConfig{OnCopy: copy}
				switch name {
				case "copy-default":
					p.Content, p.Nodes, p.Disabled = content.Node{}, []content.Node{content.Text("Copy "), content.Number(0), content.Text(" text")}, true
					q.Text, q.Tooltips = "", []content.Node{content.Bool(false), content.Text("Copied custom")}
				case "copy-html":
					q.Text, q.Format, q.TabIndex = "<b>HTML</b>", "text/html", option.Some(0)
					q.Tooltips = []content.Node{content.Text("Copy HTML"), content.Text("Done")}
				case "copy-failure":
					p.Content = content.Text("Failure source")
					q.Text, q.Tooltips = "Failed write", false
				}
				p.Copyable = q
				var child templ.Component = typography.Text(p)
				if name == "copy-html" {
					child = typography.Paragraph(p)
				}
				children = append(children, frame(p.ID, child))
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/typography/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("typography-bound-region", element.HTML("div")(templ.Attributes{"id": "typography-bound-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("typography-bound-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "typography-remove", OnClick: remove.Binding()}, antgo.Text("Remove editing Region")), element.HTML("button")(templ.Attributes{"id": "typography-outside", "type": "button"}, antgo.Text("Outside")))
		case "ellipsis":
			long := strings.Repeat("A😀中 Text with real browser measurement, punctuation, and UTF-16 🐟 boundaries. ", 7)
			line := block("typography-css-text", content.Text(long))
			line.Ellipsis, line.Style = true, semantic.Style{"width": "180px", "display": "inline-block"}
			rows := block("typography-css-lines", content.Text(long))
			rows.Ellipsis, rows.Style = &typography.EllipsisConfig{Rows: option.Some(2.0), Tooltip: true}, semantic.Style{"width": "240px"}
			change, err := typographyAuditEndpoint[bool](mux, app, "js/ellipsis")
			if err != nil {
				return nil, err
			}
			expand, err := typographyAuditEndpoint[typography.Expand](mux, app, "js/expand")
			if err != nil {
				return nil, err
			}
			measured := block("typography-js", content.Text(long))
			measured.Ellipsis = &typography.EllipsisConfig{Rows: option.Some(2.0), Suffix: option.Some("Tail"), Expandable: "collapsible", Tooltip: true, OnEllipsis: change, OnExpand: expand, Symbol: func(expanded bool) content.Node {
				if expanded {
					return content.Text("Close")
				}
				return content.Text("More")
			}}
			measured.Actions, measured.Style = &typography.ActionsConfig{Placement: "start"}, semantic.Style{"width": "240px"}
			children = append(children, frame(line.ID, typography.Text(line)), frame(rows.ID, typography.Paragraph(rows)), frame(measured.ID, typography.Paragraph(measured)))
		}
		scenes = append(scenes, Scenario{ID: "typography-" + profile + "-demo", Title: profile, Description: "Native Typography " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "typography-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "20px", "width": "600px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}
