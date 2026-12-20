package tagdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func pack(tags ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: 8, Wrap: true, Align: "center"}, tags...)
}

// Demo: basic
func Basic() templ.Component {
	return pack(
		tag.New(tag.Props{}, antgo.Text("Tag 1")),
		tag.New(tag.Props{Href: "https://github.com/ant-design/ant-design/issues/1862", Target: "_blank"}, antgo.Text("Link")),
		tag.New(tag.Props{Closable: option.Some(true), CancelClose: true}, antgo.Text("Prevent Default")),
		tag.New(tag.Props{Closable: option.Some(true), CloseIcon: content.View(icons.CloseCircleOutlined())}, antgo.Text("Tag 2")),
		tag.New(
			tag.Props{
				Closable:   option.Some(true),
				CloseIcon:  content.View(icons.DeleteOutlined()),
				CloseAttrs: templ.Attributes{"aria-label": "Close Button"},
			},
			antgo.Text("Tag 3"),
		),
	)
}

func palette(title string, variant tag.Variant, colors []string, glyphs []icons.Component) templ.Component {
	var tags []templ.Component
	for i, color := range colors {
		p := tag.Props{Color: option.Some(color), Variant: variant}
		if len(glyphs) > 0 {
			p.Icon = icons.Renderer(glyphs[i])
		}
		tags = append(tags, tag.New(p, antgo.Text(color)))
	}
	return antgo.Group(
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(title+" ("+string(variant)+")")),
		pack(tags...),
	)
}

// Demo: colorful
func Colorful() templ.Component {
	var groups []templ.Component
	for _, variant := range []tag.Variant{tag.Filled, tag.Solid, tag.Outlined} {
		groups = append(
			groups,
			palette(
				"Presets",
				variant,
				[]string{"magenta", "red", "volcano", "orange", "gold", "lime", "green", "cyan", "blue", "geekblue", "purple"},
				nil,
			),
			palette("Custom", variant, []string{"#f50", "#2db7f5", "#87d068", "#108ee9"}, nil),
		)
	}
	return antgo.Group(groups...)
}

func editor(mux *http.ServeMux, app *antgo.App, id, class string, labels []string) (templ.Component, error) {
	props := selectbox.Props[[]string]{
		Ref:             selectbox.NewRef(id),
		Mode:            selectbox.Tags,
		DefaultValue:    option.Some(labels),
		TokenSeparators: []string{","},
		Placeholder:     "New Tag",
		Style:           semantic.Style{"width": "100%"},
	}
	renderer, err := selectbox.NewRenderer(
		"/actions/tag/"+id,
		props,
		selectbox.RendererConfig{
			Version: id + "@1",
			Tag: func(_ context.Context, info selectbox.TagRenderInfo) (content.Node, error) {
				p := tag.Props{Class: class, Content: info.Label.Content(), Closable: option.Some(info.Closable)}
				if info.Closable {
					p.OnClose = event.Do[event.DOMEvent](info.OnClose)
				}
				return content.View(tag.New(p)), nil
			},
		},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return renderer.Select(), nil
}

// Demo: control
func Control(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	control, err := editor(mux, app, "tag-control-editor", "", []string{"Tag 2", "Tag 3"})
	if err != nil {
		return nil, err
	}
	return flex.New(flex.Props{Gap: 8, Align: "center"}, tag.New(tag.Props{}, antgo.Text("Unremovable")), control), nil
}

func interests() []tag.GroupOption[string] {
	var options []tag.GroupOption[string]
	for _, label := range []string{"Movies", "Books", "Music", "Sports"} {
		options = append(options, tag.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	return options
}

// Demo: checkable
func Checkable() templ.Component {
	checked := state.New("tag-checkable-yes", true)
	return stack(
		pack(antgo.Text("Checkable"), tag.Checkable(tag.CheckableProps{Bind: state.Bind(checked)}, antgo.Text("Yes"))),
		pack(
			antgo.Text("Single"),
			tag.Group(tag.GroupProps[string]{DefaultValue: option.Some(new("Books")), Options: interests()}),
		),
		pack(
			antgo.Text("Multiple"),
			tag.MultipleGroup(tag.MultipleGroupProps[string]{DefaultValue: option.Some([]string{"Movies", "Music"}), Options: interests()}),
		),
	)
}

// Demo: animation
func Animation(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editor(mux, app, "tag-animated-editor", "demo-tag-animated", []string{"Tag 1", "Tag 2", "Tag 3"})
}

// Demo: icon
func Icon() templ.Component {
	var labels, checks []templ.Component
	for i, social := range []struct {
		name  string
		icon  icons.Component
		color string
	}{
		{"Twitter", icons.TwitterOutlined, "#55acee"},
		{"Youtube", icons.YoutubeOutlined, "#cd201f"},
		{"Facebook", icons.FacebookOutlined, "#3b5999"},
		{"LinkedIn", icons.LinkedinOutlined, "#55acee"},
	} {
		labels = append(
			labels,
			tag.New(tag.Props{Icon: icons.Renderer(social.icon), Color: option.Some(social.color)}, antgo.Text(social.name)),
		)
		checked := state.New("tag-social-"+social.name, i == 0)
		checks = append(
			checks,
			tag.Checkable(tag.CheckableProps{Icon: icons.Renderer(social.icon), Bind: state.Bind(checked)}, antgo.Text(social.name)),
		)
	}
	return antgo.Group(
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Tag with icon")),
		pack(labels...),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("CheckableTag with icon")),
		pack(checks...),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Tag with custom icon")),
		pack(
			tag.New(tag.Props{Icon: icons.Renderer(icons.StarFilled), Color: option.Some("#f50")}, antgo.Text("Star (em)")),
			tag.New(tag.Props{Icon: icons.Renderer(icons.HeartFilled, icons.Props{Size: 14}), Color: option.Some("#eb2f96")}, antgo.Text("Heart (px)")),
			tag.New(tag.Props{Icon: icons.Renderer(icons.HeartFilled, icons.Props{Size: 14}), Closable: option.Some(true)}, antgo.Text("Closable")),
		),
	)
}

// Demo: status
func Status() templ.Component {
	var groups []templ.Component
	statuses := []string{"success", "processing", "warning", "error", "default"}
	for _, variant := range []tag.Variant{tag.Filled, tag.Solid, tag.Outlined} {
		groups = append(
			groups,
			palette("Without icon", variant, statuses, nil),
			palette("With icon", variant, statuses, []icons.Component{icons.CheckCircleOutlined, icons.SyncOutlined, icons.ExclamationCircleOutlined, icons.CloseCircleOutlined, icons.ClockCircleOutlined}),
		)
	}
	return antgo.Group(groups...)
}

// Demo: draggable
func Draggable() templ.Component {
	var tags []templ.Component
	for _, label := range []string{"Tag 1", "Tag 2", "Tag 3"} {
		tags = append(
			tags,
			tag.New(
				tag.Props{
					Class: "demo-tag-sortable",
					Attrs: templ.Attributes{"draggable": "true"},
					Style: semantic.Style{"cursor": "move"},
				},
				antgo.Text(label),
			),
		)
	}
	return pack(tags...)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(tag.Props).Variant == tag.Filled {
			return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#F5EFFF"}, "content": {"color": "#8F87F1"}, "icon": {"color": "#8F87F1"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		pack(
			tag.New(
				tag.Props{
					Icon:   icons.Renderer(icons.CheckOutlined),
					Styles: semantic.Styles{"root": {"background-color": "#e6f7ff"}, "icon": {"color": "#52c41a"}, "content": {"color": "#262626"}},
				},
				antgo.Text("Object"),
			),
			tag.New(tag.Props{Variant: tag.Filled, Icon: icons.Renderer(icons.CloseCircleOutlined), ResolveSemantic: resolve}, antgo.Text("Function")),
		),
		tag.Group(tag.GroupProps[string]{
			Options: interests(),
			Styles: semantic.Styles{
				"root": {"gap": "12px", "padding": "8px 12px", "background-color": "rgba(82,196,26,0.08)"},
				"item": {"color": "#52c41a"},
			},
		}),
		tag.MultipleGroup(tag.MultipleGroupProps[string]{
			Options: interests(),
			ResolveSemantic: func(semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{
					"root": {"gap": "16px", "padding": "8px 12px", "background-color": "rgba(143,135,241,0.08)"},
					"item": {"color": "#8F87F1"},
				}}
			},
		}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
