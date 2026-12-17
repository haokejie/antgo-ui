package drawerdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
	"strconv"
	"time"
)

func paragraphs() templ.Component {
	p := element.New("p", element.Props{}, antgo.Text("Some contents..."))
	return antgo.Group(p, p, p)
}

func show(id, label string, p drawer.Props, extra bool, body ...templ.Component) templ.Component {
	open := state.New("drawer-"+id, false)
	p.Bind = state.Bind(open)
	p.OnClose = event.Do[drawer.Close](state.Set(open, false))
	if extra {
		close := event.Do[button.Click](state.Set(open, false))
		p.Extra = content.View(flex.New(
			flex.Props{Gap: "small"},
			button.New(button.Props{OnClick: close}, antgo.Text("Cancel")),
			button.New(button.Props{Type: button.Primary, OnClick: close}, antgo.Text("OK")),
		))
	}
	if len(body) == 0 {
		body = []templ.Component{paragraphs()}
	}
	return antgo.Group(trigger(label, state.Set(open, true)), drawer.New(p, body...))
}

// Demo: basic-right
func BasicRight() templ.Component {
	return show("basic", "Open", drawer.Props{Title: content.Text("Basic Drawer"), Placement: "right"}, false)
}

// Demo: closable-placement
func ClosablePlacement() templ.Component {
	return show(
		"closable",
		"Open Drawer",
		drawer.Props{Title: content.Text("Drawer Closable Placement"), Closable: drawer.ClosableConfig{Placement: "end"}},
		false,
	)
}

// Demo: render-in-current
func RenderInCurrent() templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{
			"position":      "relative",
			"height":        "200px",
			"overflow":      "hidden",
			"padding":       "48px",
			"text-align":    "center",
			"border":        "1px solid #e6f4ff",
			"background":    "rgba(22,119,255,.04)",
			"border-radius": "8px",
		}},
		antgo.Text("Render in this "),
		show("inline", "Open", drawer.Props{
			Title:        content.Text("Basic Drawer"),
			Closable:     false,
			GetContainer: false,
			RootStyle:    semantic.Style{"position": "absolute"},
		}, false),
	)
}

// Demo: multi-level-drawer
func MultiLevelDrawer() templ.Component {
	return show(
		"parent",
		"Open drawer",
		drawer.Props{Title: content.Text("Multi-level drawer"), Size: 520},
		false,
		show("child", "Two-level drawer", drawer.Props{Title: content.Text("Two-level Drawer"), Size: 320}, false),
	)
}

// Demo: mask
func Mask() templ.Component {
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		show(
			"blur",
			"Blur mask",
			drawer.Props{Title: content.Text("blur"), Mask: drawer.MaskConfig{Blur: option.Some(true)}},
			false,
		),
		show("dimmed", "Dimmed mask", drawer.Props{Title: content.Text("Dimmed mask"), Mask: true}, false),
		show("none", "No mask", drawer.Props{Title: content.Text("No mask"), Mask: false}, false),
	)
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"drawer-placement-preview",
		[]string{"left", "right", "top", "bottom"},
		func(value string) templ.Component {
			return show(
				"placement",
				"Open",
				drawer.Props{Title: content.Text("Basic Drawer"), Placement: drawer.Placement(value)},
				false,
			)
		},
	)
}

// Demo: extra
func Extra(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"drawer-extra-preview",
		[]string{"right", "left", "top", "bottom"},
		func(value string) templ.Component {
			return show(
				"extra",
				"Open",
				drawer.Props{Title: content.Text("Drawer with extra actions"), Placement: drawer.Placement(value)},
				true,
			)
		},
	)
}

// Demo: resizable
func Resizable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"drawer-resize-preview",
		[]string{"right", "left", "top", "bottom"},
		func(value string) templ.Component {
			return show(
				"resize",
				"Open Drawer",
				drawer.Props{
					Title:       content.Text("Resizable Drawer"),
					Placement:   drawer.Placement(value),
					Resizable:   true,
					DefaultSize: 256,
				},
				false,
			)
		},
	)
}

// Demo: size
func Size(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"drawer-size-preview",
		[]string{"default", "large", "256px", "500px", "50%", "20vw"},
		func(value string) templ.Component {
			return show("size", "Open Drawer", drawer.Props{Title: content.Text(value + " Drawer"), Size: value}, true)
		},
	)
}

// Demo: form-in-drawer
func FormInDrawer() templ.Component {
	field := func(label string, control templ.Component) templ.Component {
		return form.Item(form.ItemProps{Label: label}, control)
	}
	pick := func(names ...string) templ.Component {
		var options []selectbox.Option
		for _, name := range names {
			options = append(options, selectbox.Option{Value: name, Label: content.Text(name)})
		}
		return selectbox.New(selectbox.Props[string]{Options: options})
	}
	return show(
		"create",
		"New account",
		drawer.Props{Title: content.Text("Create a new account"), Size: 720},
		true,
		form.New(
			form.Props[struct{}]{Layout: "vertical"},
			field("Name", input.New(input.Props{Placeholder: "Please enter user name"})),
			field(
				"Url",
				space.Compact(
					space.CompactProps{Block: true},
					space.Addon(space.AddonProps{}, antgo.Text("http://")),
					input.New(input.Props{Placeholder: "Please enter url"}),
					space.Addon(space.AddonProps{}, antgo.Text(".com")),
				),
			),
			field("Owner", pick("Jack", "Tom")),
			field("Type", pick("private", "public")),
			field("Approver", pick("Jack", "Tom")),
			field("DateTime", datepicker.Range(datepicker.RangeProps{})),
			field("Description", input.TextArea(input.TextAreaProps{Placeholder: "please enter url description"})),
		),
	)
}

// Demo: user-profile
func UserProfile() templ.Component {
	var details []templ.Component
	for _, row := range [][2]string{
		{"Full Name", "Lily"},
		{"Account", "AntDesign@example.com"},
		{"City", "HangZhou"},
		{"Country", "China🇨🇳"},
		{"Birthday", "February 2,1900"},
		{"Website", "-"},
		{"Message", "Make things as simple as possible but no simpler."},
		{"Position", "Programmer"},
		{"Responsibilities", "Coding"},
		{"Department", "XTech"},
		{
			"Skills",
			"C / C + +, data structures, software engineering, operating systems, computer networks, databases, compiler theory, computer architecture, Microcomputer Principle and Interface Technology, Computer English, Java, ASP, etc.",
		},
		{"Email", "AntDesign@example.com"},
		{"Phone Number", "+86 181 0000 0000"},
	} {
		details = append(
			details,
			element.New("div", element.Props{}, element.New("strong", element.Props{}, antgo.Text(row[0]+"  ")), antgo.Text(row[1])),
		)
	}
	var rows []templ.Component
	for i := range 2 {
		rows = append(
			rows,
			flex.New(
				flex.Props{
					Justify: "space-between",
					Align:   "center",
					Style:   semantic.Style{"padding": "16px", "border-bottom": "1px solid #ddd"},
				},
				antgo.Text("Lily"),
				show(
					"profile-"+strconv.Itoa(i),
					"View Profile",
					drawer.Props{Title: content.Text("User Profile"), Size: 640},
					false,
					flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"}, details...),
				),
			),
		)
	}
	return antgo.Group(rows...)
}

// Demo: style-class
func StyleClass() templ.Component {
	p := drawer.Props{
		Title:  content.Text("Object styles"),
		Styles: semantic.Styles{"header": {"background-color": "#e6f4ff"}, "body": {"padding": "28px", "line-height": "28px"}},
	}
	text := antgo.Text("Following the Ant Design specification, we developed a React UI library antd that contains a set of high quality components and demos for building rich, interactive user interfaces.")
	first := show("object", "Object styles", p, false, text)
	p.Title = content.Text("Function styles")
	p.Styles = nil
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		return semantic.Slots{Styles: semantic.Styles{"header": {"background-color": "#f6ffed"}, "body": {"line-height": "28px"}}}
	}
	return flex.New(flex.Props{Gap: "small", Wrap: true}, first, show("function", "Function styles", p, false, text))
}

func choose(mux *http.ServeMux, app *antgo.App, id string, choices []string, render func(string) templ.Component) (templ.Component, error) {
	var options []segmented.Option[string]
	for _, label := range choices {
		options = append(options, segmented.Option[string]{Label: content.Text(label), Value: label})
	}
	change, err := event.NewEndpoint[string](
		"/actions/showcase/"+id,
		func(_ context.Context, value string) (event.Result, error) {
			if !slices.Contains(choices, value) {
				return event.Result{}, errors.New("unknown option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		segmented.New(segmented.Props[string]{
			Options:  options,
			OnChange: change.Binding(),
			Style:    semantic.Style{"max-width": "100%", "overflow-x": "auto"},
		}),
		antgo.Region(id, render(choices[0])),
	), nil
}

func trigger(text string, action event.Action) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
}

// Demo: loading
func Loading(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "drawer-loading-preview"
	open := state.New(id+"-open", false)
	var start event.Binding[button.Click]
	done, err := event.NewEndpoint[struct{}]("/actions/showcase/"+id+"-done", func(context.Context, struct{}) (event.Result, error) {
		reload := button.New(button.Props{Type: button.Primary, OnClick: start, Style: semantic.Style{"margin-bottom": "16px"}}, antgo.Text("Reload"))
		return event.Result{Fragments: []event.Fragment{event.Replace(id, antgo.Group(reload, paragraphs()))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(done.Path(), app.EventHandler(done))
	load, err := event.NewEndpoint[button.Click]("/actions/showcase/"+id, func(context.Context, button.Click) (event.Result, error) {
		timer := statistic.Timer(statistic.TimerProps{
			Props: statistic.Props{Value: time.Now().Add(2 * time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
			Type:  statistic.CountDown, OnFinish: done.Binding(),
		})
		skeletonBody := skeleton.New(skeleton.Props{Active: true, Title: false, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(5)}})
		return event.Result{
			Commands:  []event.Command{event.Send(state.Set(open, true))},
			Fragments: []event.Fragment{event.Replace(id, antgo.Group(skeletonBody, timer))},
		}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(load.Path(), app.EventHandler(load))
	start = load.Binding()
	return antgo.Group(
		button.New(button.Props{Type: button.Primary, OnClick: start}, antgo.Text("Open Drawer")),
		drawer.New(drawer.Props{Title: content.Text("Loading Drawer"), Bind: state.Bind(open), ForceRender: true,
			OnClose: event.Do[drawer.Close](state.Set(open, false)),
		}, antgo.Region(id)),
	), nil
}
