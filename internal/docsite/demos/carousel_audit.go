package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/carousel"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func carouselAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/carousel/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func carouselAuditCard(index, height int, children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Attrs: templ.Attributes{"data-drag-surface": fmt.Sprint(index)}, Style: semantic.Style{"height": fmt.Sprintf("%dpx", height), "box-sizing": "border-box", "background": "#364d79", "color": "#fff", "padding": "20px", "display": "flex", "flex-direction": "column", "align-items": "center", "justify-content": "center", "gap": "8px", "text-align": "center"}}, children...)
}
func carouselAuditSlides(count int) []carousel.Slide {
	slides := make([]carousel.Slide, count)
	for index := range slides {
		slides[index] = carousel.Slide{Key: key.String(fmt.Sprint(index)), Content: carouselAuditCard(index, 140, antgo.Text(fmt.Sprintf("Slide %d", index)))}
	}
	return slides
}
func carouselAuditWrap(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{Attrs: templ.Attributes{"data-audit-csl": id}, Style: semantic.Style{"width": "480px", "max-width": "100%", "min-width": "0"}}, child)
}
func carouselAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (carousel.Props, error) {
	before, err := carouselAuditEndpoint[carousel.BeforeChange](mux, app, profile, id+"/before")
	if err != nil {
		return carousel.Props{}, err
	}
	after, err := carouselAuditEndpoint[carousel.AfterChange](mux, app, profile, id+"/after")
	if err != nil {
		return carousel.Props{}, err
	}
	swipe, err := carouselAuditEndpoint[carousel.Swipe](mux, app, profile, id+"/swipe")
	if err != nil {
		return carousel.Props{}, err
	}
	return carousel.Props{Ref: carousel.NewRef(id), Key: key.String(id), Slides: carouselAuditSlides(4), Arrows: true, Speed: option.Some(120.0), OnBeforeChange: before, OnAfterChange: after, OnSwipe: swipe}, nil
}
func carouselAuditControls(ref carousel.Ref) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: ref.ID() + "-next", OnClick: event.Do[button.Click](ref.Next())}, antgo.Text("Next")), button.New(button.Props{ID: ref.ID() + "-prev", OnClick: event.Do[button.Click](ref.Prev())}, antgo.Text("Prev")), button.New(button.Props{ID: ref.ID() + "-goto", OnClick: event.Do[button.Click](ref.GoTo(3, true))}, antgo.Text("Go 3")))
}

func CarouselAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "directions", "autoplay", "content", "lazy", "paging"} {
		provider := config.Props{ID: "carousel-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "carousel-audit"}}}
		children := []templ.Component{}
		switch profile {
		case "paging":
			p, err := carouselAuditProps(mux, app, profile, "cr-paging")
			if err != nil {
				return nil, err
			}
			p.Slides = carouselAuditSlides(6)
			p.Slides[0].Content = carouselAuditCard(0, 140, carouselAuditImage())
			p.Autoplay, p.AutoplaySpeed, p.Infinite = true, option.Some(1250.0), option.Some(false)
			p.SlidesToScroll = option.Some(2.0)
			p.Responsive = []carousel.Breakpoint{{MaxWidth: 480, Dots: option.Some(false)}, {MaxWidth: 800, SlidesToScroll: option.Some(1.0)}}
			p.CustomPaging = func(i int) element.Renderer {
				return func(a templ.Attributes, _ templ.Component) templ.Component {
					a["type"] = "button"
					a["aria-label"] = fmt.Sprintf("转到第 %d 组", i+1)
					return element.HTML("button")(a, element.HTML("span")(nil, antgo.Text(fmt.Sprint(i+1))))
				}
			}
			p.AppendDots = func(a templ.Attributes, c templ.Component) templ.Component {
				a["aria-label"] = "轮播分页"
				return element.HTML("ol")(a, c)
			}
			p.OnLazyLoadError, err = carouselAuditEndpoint[carousel.Lifecycle](mux, app, profile, "cr-paging/error")
			if err != nil {
				return nil, err
			}
			children = append(children, carouselAuditWrap("cr-paging", carousel.New(p)), carouselAuditControls(p.Ref))
		case "lazy":
			p, err := carouselAuditProps(mux, app, profile, "cr-lazy")
			if err != nil {
				return nil, err
			}
			p.LazyLoad, p.Infinite, p.Draggable = carousel.LazyOnDemand, option.Some(false), option.Some(true)
			p.OnLazyLoad, err = carouselAuditEndpoint[[]float64](mux, app, profile, "cr-lazy/load")
			if err != nil {
				return nil, err
			}
			p.OnSwipeEnd, err = carouselAuditEndpoint[carousel.Swipe](mux, app, profile, "cr-lazy/swipe-end")
			if err != nil {
				return nil, err
			}
			children = append(children, carouselAuditWrap("cr-lazy", carousel.New(p)))
		case "basic":
			p, err := carouselAuditProps(mux, app, profile, "cr-basic")
			if err != nil {
				return nil, err
			}
			children = append(children, carouselAuditWrap("cr-basic", carousel.New(p)), carouselAuditControls(p.Ref))
		case "directions":
			provider.Direction = config.RTL
			for _, id := range []string{"cr-fade", "cr-vertical", "cr-rtl"} {
				p, err := carouselAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				switch id {
				case "cr-fade":
					p.RTL, p.Infinite, p.AdaptiveHeight, p.Effect = option.Some(false), option.Some(false), option.Some(true), carousel.Fade
					p.Slides = []carousel.Slide{}
					for index, height := range []int{100, 170, 140} {
						p.Slides = append(p.Slides, carousel.Slide{Key: key.String(fmt.Sprint(index)), Content: carouselAuditCard(index, height, antgo.Text(fmt.Sprintf("Slide %d", index)))})
					}
				case "cr-vertical":
					p.DotPlacement = carousel.Start
				case "cr-rtl":
					p.InitialSlide = option.Some(1)
				}
				children = append(children, carouselAuditWrap(id, carousel.New(p)))
			}
		case "autoplay":
			p, err := carouselAuditProps(mux, app, profile, "cr-time")
			if err != nil {
				return nil, err
			}
			p.Autoplay, p.AutoplaySpeed, p.PauseOnFocus = carousel.AutoplayOptions{DotDuration: true}, option.Some(10000.0), option.Some(true)
			children = append(children, carouselAuditWrap("cr-time", carousel.New(p)), button.New(button.Props{ID: "cr-time-pause", OnClick: event.Do[button.Click](p.Ref.Pause())}, antgo.Text("Pause")), button.New(button.Props{ID: "cr-time-play", OnClick: event.Do[button.Click](p.Ref.Play())}, antgo.Text("Play")), button.New(button.Props{ID: "cr-time-reset", OnClick: event.Do[button.Click](p.Ref.GoTo(0, true))}, antgo.Text("Reset")))
		case "content":
			provider.Carousel = &config.CarouselConfig{Class: "provider-inner", Style: semantic.Style{"border-radius": "6px"}}
			p, err := carouselAuditProps(mux, app, profile, "cr-content")
			if err != nil {
				return nil, err
			}
			p.Draggable, p.Class, p.RootClass = option.Some(true), "caller-inner", "caller-root"
			p.Style = semantic.Style{"letter-spacing": "0.2px"}
			shared := state.New("cr-content-shared", "Shared initial")
			p.Slides = []carousel.Slide{}
			for index := 0; index < 3; index++ {
				draft, err := carouselAuditEndpoint[input.Change](mux, app, profile, fmt.Sprintf("cr-content/draft-%d", index))
				if err != nil {
					return nil, err
				}
				changed, err := carouselAuditEndpoint[input.Change](mux, app, profile, fmt.Sprintf("cr-content/shared-%d", index))
				if err != nil {
					return nil, err
				}
				p.Slides = append(p.Slides, carousel.Slide{Key: key.String(fmt.Sprint(index)), ContentFor: func(role carousel.Role, index int) templ.Component {
					identity := fmt.Sprintf("cr-content-%s-%d", role, index)
					return carouselAuditCard(index, 190, antgo.Text(fmt.Sprintf("Slide %d", index)), input.New(input.Props{Key: key.String(identity + "-draft"), DefaultValue: option.Some(fmt.Sprintf("Draft %d", index)), Attrs: templ.Attributes{"data-draft": fmt.Sprint(index), "aria-label": "Draft"}, OnChange: draft, Style: semantic.Style{"width": "160px"}}), input.New(input.Props{Key: key.String(identity + "-shared"), Bind: state.Bind(shared), Attrs: templ.Attributes{"data-shared": fmt.Sprint(index), "aria-label": "Shared"}, OnChange: changed, Style: semantic.Style{"width": "160px"}}))
				}})
			}
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "cr-content-revision"}, antgo.Text(revision)), carouselAuditWrap("cr-content", carousel.New(p)))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/carousel/content/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("cr-content-region", body("1"))}}, nil
			}, event.WithRegions("cr-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/carousel/content/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("cr-content-region", element.New("div", element.Props{ID: "cr-content-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("cr-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "cr-content-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "cr-content-remove", OnClick: remove.Binding()}, antgo.Text("Remove")), antgo.Region("cr-content-region", body("0")))
		}
		scenes = append(scenes, Scenario{ID: "carousel-" + profile + "-demo", Title: profile, Description: "Native Carousel " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "carousel-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "stretch", "gap": "16px", "width": "720px", "max-width": "100%", "min-width": "0"}}, children...))})
	}
	return scenes, nil
}
