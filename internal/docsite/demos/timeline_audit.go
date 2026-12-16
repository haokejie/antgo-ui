package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/timeline"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func timelineAuditTheme(updated bool) theme.Config {
	result := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "timeline-audit"}}
	if updated {
		result.Token = theme.Token{"colorPrimary": "#722ed1", "fontSize": 16, "controlHeight": 40}
	}
	return result
}

func timelineAuditItems() []timeline.Item {
	return []timeline.Item{
		{Key: key.String("a"), Content: nodes.Text("Created")},
		{Key: key.String("b"), Content: nodes.Text("Reviewed")},
		{Key: key.String("c"), Content: nodes.Text("Published")},
	}
}

func timelineAuditLayout() templ.Component {
	roots := []templ.Component{}
	for _, name := range []string{"plain", "title", "alternate", "horizontal"} {
		p := timeline.Props{ID: "timeline-layout-" + name, Items: timelineAuditItems()}
		switch name {
		case "title":
			p.TitleSpan = 2
			for i, title := range []string{"09:00", "10:00", "11:00"} {
				p.Items[i].Title = nodes.Text(title)
			}
		case "alternate":
			p.Mode = timeline.Alternate
			p.TitleSpan = "45%"
			for i, title := range []string{"First", "Second", "Third"} {
				p.Items[i].Title = nodes.Text(title)
			}
		case "horizontal":
			p.Orientation = timeline.Horizontal
			for i, title := range []string{"First", "Second", "Third"} {
				p.Items[i].Title = nodes.Text(title)
			}
		}
		roots = append(roots, timeline.New(p))
	}
	return timelineAuditStack(roots...)
}

func timelineAuditVariants() templ.Component {
	reverse := timeline.Props{ID: "timeline-variants-reverse", Mode: timeline.Alternate, Reverse: true, Pending: nodes.Text("Pending"), PendingDot: nodes.Text("…"), Items: []timeline.Item{
		{Key: key.String("a"), Title: nodes.Text("First"), Content: nodes.Text("Blue"), Color: "blue"},
		{Key: key.String("b"), Title: nodes.Text("Second"), Content: nodes.Text("Loading"), Color: "red", Loading: true},
		{Key: key.String("c"), Title: nodes.Text("Third"), Content: nodes.Text("Custom"), Color: "#722ed1", Style: semantic.Style{"--ant-cmp-steps-item-icon-dot-color": "orange"}},
		{Key: key.String("d"), Title: nodes.Text("Fourth"), Content: nodes.Text("Gray"), Color: "gray", Placement: timeline.End},
	}}
	legacy := timeline.New(timeline.Props{ID: "timeline-variants-legacy", Mode: timeline.Left, TitleSpan: "32%"}, timeline.Fragment(
		timeline.Child(timeline.Item{Key: key.String("a"), Title: nodes.Number(0), Label: nodes.Text("Ignored"), Content: nodes.Text(""), Children: nodes.Text("Ignored")}),
		timeline.Child(timeline.Item{Key: key.String("b"), Label: nodes.Text("Legacy time"), Children: nodes.Text("Old entry"), Position: timeline.End, Dot: nodes.Text("•"), Color: "green"}),
	))
	responsive := timeline.Props{ID: "timeline-variants-responsive", Orientation: timeline.Horizontal, TitleSpan: "40%", Items: timelineAuditItems()}
	for i, title := range []string{"First", "Second", "Third"} {
		responsive.Items[i].Title = nodes.Text(title)
	}
	return timelineAuditStack(timeline.New(reverse), legacy, timeline.New(responsive))
}

func timelineAuditRegion(updated bool) templ.Component {
	p := timeline.Props{ID: "timeline-region", Key: key.String("timeline-region-owner"), TitleSpan: 2, Items: timelineAuditItems(), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		props := info.Props.(timeline.Props)
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "timeline-mode-" + string(props.Mode)}}
	}}
	for i, title := range []string{"09:00", "10:00", "11:00"} {
		p.Items[i].Title = nodes.Text(title)
	}
	if updated {
		p.Mode = timeline.End
		p.Reverse = true
		p.Orientation = timeline.Horizontal
		p.TitleSpan = "28%"
		p.Items[1].Color = "red"
		p.Items[1].Content = nodes.Text("Updated review")
	}
	return timelineAuditStack(timeline.New(p))
}

func timelineAuditStack(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "720px", "max-width": "100%"}}, antgo.Group(children...))
}

func TimelineAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"layout", "variants", "region"} {
		id := "timeline-" + profile
		themeConfig := timelineAuditTheme(false)
		provider := config.Props{ID: id + "-scope", Theme: &themeConfig, Timeline: &semantic.Config{ClassNames: semantic.ClassNames{"itemContent": "timeline-provider-content"}, Styles: semantic.Styles{"itemContent": {"color": "rgb(89, 89, 89)"}}}}
		var body templ.Component
		switch profile {
		case "layout":
			body = timelineAuditLayout()
		case "variants":
			provider.Direction = config.RTL
			body = timelineAuditVariants()
		case "region":
			const regionID = "timeline-audit-region"
			endpoint, err := event.NewEndpoint[button.Click]("/actions/timeline/region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(regionID, timelineAuditRegion(true))}}, nil
			}, event.WithRegions(regionID))
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			body = antgo.Group(
				antgo.Region(regionID, timelineAuditRegion(false)),
				button.New(button.Props{ID: "timeline-region-refresh", OnClick: endpoint.Binding()}, antgo.Text("Refresh")),
				button.New(button.Props{ID: "timeline-region-theme", OnClick: event.Do[button.Click](config.SetTheme(id+"-scope", timelineAuditTheme(true)))}, antgo.Text("Theme")),
			)
		}
		result = append(result, Scenario{ID: id + "-demo", Title: "Timeline " + profile, Wide: true, Content: config.Provider(provider, body)})
	}
	return result, nil
}
