package demos

import (
	"context"
	"fmt"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/image"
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

const imageAuditBase = "/fixtures/image-audit/"

func imageAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/image/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func imageAuditInput(id, value string) templ.Component {
	return element.New("input", element.Props{ID: id, Attrs: templ.Attributes{"type": "text", "value": value, "aria-label": id}})
}

func imageAuditFrame(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{ID: id + "-frame", Style: semantic.Style{"box-sizing": "content-box"}}, child)
}

func imageAuditPreview(mux *http.ServeMux, app *antgo.App, name string) (image.Preview, error) {
	open, err := imageAuditEndpoint[bool](mux, app, name+"/open")
	if err != nil {
		return image.Preview{}, err
	}
	after, err := imageAuditEndpoint[bool](mux, app, name+"/after")
	if err != nil {
		return image.Preview{}, err
	}
	transform, err := imageAuditEndpoint[image.TransformInfo](mux, app, name+"/transform")
	if err != nil {
		return image.Preview{}, err
	}
	return image.Preview{OnOpenChange: open, AfterOpenChange: after, OnTransform: transform, ClassNames: semantic.ClassNames{"root": "local-popup", "body": "local-body", "actions": "local-actions"}, Styles: semantic.Styles{"body": {"outline-color": "rgb(30, 60, 90)"}, "actions": {"border-radius": "8px"}}}, nil
}

// ImageAudit 使用真实图片请求、预览变换和 Region；Go 包装角色只准备一次。
func ImageAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"presentation", "preview", "group", "current"} {
		provider := config.Props{ID: "image-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "image-audit"}}, Image: &config.ImageConfig{Config: semantic.Config{Class: "provider-image", ClassNames: semantic.ClassNames{"root": "provider-root", "image": "provider-img", "cover": "provider-cover"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "image": {"outline-color": "rgb(80, 100, 130)"}, "cover": {"font-weight": "600"}}}, Fallback: option.Some(imageAuditBase + "red160x90.svg")}}
		children := []templ.Component{}
		switch profile {
		case "current":
			urls := []string{imageAuditBase + "blue120x80.svg", imageAuditBase + "green80x120.svg", imageAuditBase + "red160x90.svg"}
			current := state.New("image-gallery-position", 0.0)
			opened := state.New("image-gallery-open", false)
			group := image.GroupProps{
				ID: "image-gallery", Items: image.Sources(urls...),
				Preview: image.GroupPreview{Preview: image.Preview{Bind: state.Bind(opened)}, BindCurrent: state.Bind(current)},
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					q := info.Props.(image.GroupProps).Preview.(image.GroupPreview)
					i := int(q.Current.Or(0))
					colors := []string{"#1677ff", "#52c41a", "#f5222d"}
					return semantic.Slots{ClassNames: semantic.ClassNames{"popup.root": fmt.Sprintf("gallery-%d", i)}, Styles: semantic.Styles{"popup.footer": {"color": colors[i]}}}
				},
			}
			children = append(children, image.PreviewGroup(group, image.New(image.Props{ID: "image-gallery-start", Src: urls[0], Alt: option.Some("图库"), Width: 120, Height: 80})))
		case "presentation":
			basic := image.Props{ID: "image-basic", Src: imageAuditBase + "blue120x80.svg", Width: 120, Height: 80, Alt: option.Some("Blue tile"), Class: "caller-image", RootClass: "caller-root", Preview: false, Style: semantic.Style{"object-fit": "cover", "border-radius": "4px"}, WrapperStyle: semantic.Style{"outline-color": "rgb(30, 60, 90)"}, ClassNames: semantic.ClassNames{"root": "local-root", "image": "local-img"}}
			loaded, err := imageAuditEndpoint[event.DOMEvent](mux, app, "loading/load")
			if err != nil {
				return nil, err
			}
			failed, err := imageAuditEndpoint[event.DOMEvent](mux, app, "fallback/error")
			if err != nil {
				return nil, err
			}
			loading := image.Props{ID: "image-loading", Src: imageAuditBase + "slow120x80.svg", Width: 120, Height: 80, Alt: option.Some("Slow tile"), Preview: false, OnLoad: loaded, Placeholder: content.View(imageAuditInput("image-placeholder-input", "Placeholder draft"))}
			fallback := image.Props{ID: "image-fallback", Src: imageAuditBase + "missing.svg", Fallback: option.Some(imageAuditBase + "green80x120.svg"), Width: 80, Height: 120, Alt: option.Some("Fallback tile"), Preview: false, OnError: failed}
			progress := image.Props{ID: "image-progress", Width: 120, Height: 80, Class: "caller-image", RootClass: "caller-root", Placeholder: image.Placeholder{Progress: &image.Progress{Percent: option.Some(35.0)}}, ClassNames: semantic.ClassNames{"root": "ignored-local-root", "placeholder.progress.root": "ignored-progress", "placeholder.progress.content": "ignored-content", "placeholder.progress.rail": "ignored-rail", "placeholder.progress.indicator": "ignored-indicator"}, Styles: semantic.Styles{"root": {"outline-color": "rgb(30, 60, 90)"}, "placeholder.progress.root": {"border-radius": "6px"}, "placeholder.progress.rail": {"height": "7px"}, "placeholder.progress.indicator": {"font-weight": "600"}}}
			for _, item := range []image.Props{basic, loading, fallback, progress} {
				children = append(children, imageAuditFrame(item.ID, image.New(item)))
			}
		case "preview":
			preview, err := imageAuditPreview(mux, app, "preview")
			if err != nil {
				return nil, err
			}
			preview.Src = option.Some(imageAuditBase + "green80x120.svg")
			preview.Cover = image.Cover{Placement: "bottom", Node: content.View(element.HTML("strong")(templ.Attributes{"id": "image-preview-cover"}, antgo.Text("Open preview")))}
			preview.ActionsRender = func(info image.ActionsInfo) content.Node {
				return content.View(element.HTML("div")(templ.Attributes{"id": "image-preview-actions-wrapper"}, antgo.Group(info.Origin.Component(), imageAuditInput("image-action-note", "Action draft"))))
			}
			clicked, err := imageAuditEndpoint[event.DOMEvent](mux, app, "preview/click")
			if err != nil {
				return nil, err
			}
			keydown, err := imageAuditEndpoint[event.DOMEvent](mux, app, "preview/key")
			if err != nil {
				return nil, err
			}
			controlled, err := imageAuditPreview(mux, app, "controlled")
			if err != nil {
				return nil, err
			}
			controlled.Open = option.Some(false)
			children = append(children, imageAuditFrame("image-preview", image.New(image.Props{ID: "image-preview", Src: imageAuditBase + "blue120x80.svg", Width: 120, Height: 80, Alt: option.Some("Preview source"), Preview: preview, OnClick: clicked, OnKeyDown: keydown})), imageAuditFrame("image-controlled", image.New(image.Props{ID: "image-controlled", Src: imageAuditBase + "red160x90.svg", Width: 160, Height: 90, Alt: option.Some("Controlled source"), Preview: controlled})))
		case "group":
			provider.Direction = config.RTL
			opened, current := state.New("image-group-open", false), state.New("image-group-current", float64(0))
			open, err := imageAuditEndpoint[image.GroupOpenInfo](mux, app, "group/open")
			if err != nil {
				return nil, err
			}
			change, err := imageAuditEndpoint[image.ChangeInfo](mux, app, "group/change")
			if err != nil {
				return nil, err
			}
			after, err := imageAuditEndpoint[bool](mux, app, "group/after")
			if err != nil {
				return nil, err
			}
			transform, err := imageAuditEndpoint[image.TransformInfo](mux, app, "group/transform")
			if err != nil {
				return nil, err
			}
			base := image.Preview{Bind: state.Bind(opened), AfterOpenChange: after, OnTransform: transform, ClassNames: semantic.ClassNames{"root": "local-popup", "body": "local-body", "actions": "local-actions"}, Styles: semantic.Styles{"body": {"outline-color": "rgb(30, 60, 90)"}, "actions": {"border-radius": "8px"}}}
			var refreshBinding, removeBinding event.Binding[button.Click]
			base.ActionsRender = func(info image.ActionsInfo) content.Node {
				return content.View(element.HTML("div")(templ.Attributes{"id": "image-group-actions-wrapper"}, antgo.Group(info.Origin.Component(), imageAuditInput("image-group-note", "Group draft"), button.New(button.Props{ID: "image-group-refresh", OnClick: refreshBinding}, antgo.Text("Refresh group")), button.New(button.Props{ID: "image-group-remove", OnClick: removeBinding}, antgo.Text("Remove group")))))
			}
			group := func(version bool) templ.Component {
				label := "0"
				if version {
					label = "1"
				}
				return antgo.Group(element.HTML("span")(templ.Attributes{"id": "image-group-revision"}, antgo.Text(label)), image.PreviewGroup(image.GroupProps{ID: "image-group", Key: key.String("image-group"), Preview: image.GroupPreview{Preview: base, BindCurrent: state.Bind(current), OnOpenChange: open, OnChange: change}}, image.New(image.Props{ID: "image-group-blue", Src: imageAuditBase + "blue120x80.svg", Width: 120, Height: 80, Alt: option.Some("Blue group")}), image.New(image.Props{ID: "image-group-green", Src: imageAuditBase + "green80x120.svg", Width: 80, Height: 120, Alt: option.Some("Green group")}), image.New(image.Props{ID: "image-group-disabled", Src: imageAuditBase + "red160x90.svg", Width: 160, Height: 90, Alt: option.Some("No preview"), Preview: false})))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/image/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("image-group-region", group(true))}}, nil
			}, event.WithRegions("image-group-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/image/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("image-group-region", element.HTML("div")(templ.Attributes{"id": "image-group-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("image-group-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			refreshBinding, removeBinding = refresh.Binding(), remove.Binding()
			children = append(children, antgo.Region("image-group-region", group(false)))
		}
		hostStyle := semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "20px", "width": "600px", "max-width": "100%"}
		if profile == "group" {
			hostStyle["align-self"] = "flex-start"
		}
		scenes = append(scenes, Scenario{ID: "image-" + profile + "-demo", Title: profile, Description: "Native Image " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "image-audit-host", Style: hostStyle}, children...))})
	}
	return scenes, nil
}
