package dividerdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func paragraphs(lines ...templ.Component) templ.Component {
	p := element.New(
		"p",
		element.Props{},
		antgo.Text("Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed nonne merninisti licere mihi ista probare, quae sunt a te dicta? Refert tamen, quo modo."),
	)
	nodes := []templ.Component{p}
	for _, line := range lines {
		nodes = append(nodes, line, p)
	}
	return antgo.Group(nodes...)
}

// Demo: horizontal
func Horizontal() templ.Component {
	return paragraphs(divider.New(divider.Props{}), divider.New(divider.Props{Dashed: true}))
}

// Demo: with-text
func WithText() templ.Component {
	return paragraphs(
		divider.New(divider.Props{}, antgo.Text("Text")),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Left Text")),
		divider.New(divider.Props{TitlePlacement: divider.End}, antgo.Text("Right Text")),
		divider.New(
			divider.Props{TitlePlacement: divider.Start, Styles: semantic.Styles{"content": {"margin": "0"}}},
			antgo.Text("Left Text margin with 0"),
		),
		divider.New(
			divider.Props{TitlePlacement: divider.End, Styles: semantic.Styles{"content": {"margin": "0 50px"}}},
			antgo.Text("Right Text margin with 50px"),
		),
	)
}

// Demo: size
func Size() templ.Component {
	return paragraphs(
		divider.New(divider.Props{Size: "small"}),
		divider.New(divider.Props{Size: "medium"}),
		divider.New(divider.Props{Size: "large"}),
	)
}

// Demo: plain
func Plain() templ.Component {
	return paragraphs(
		divider.New(divider.Props{Plain: true}, antgo.Text("Text")),
		divider.New(divider.Props{Plain: true, TitlePlacement: divider.Start}, antgo.Text("Left Text")),
		divider.New(divider.Props{Plain: true, TitlePlacement: divider.End}, antgo.Text("Right Text")),
	)
}

// Demo: vertical
func Vertical() templ.Component {
	link := element.New(
		"a",
		element.Props{Attrs: templ.Attributes{"href": "#", "aria-label": "Ant Design component examples"}},
		antgo.Text("Link"),
	)
	return antgo.Group(
		antgo.Text("Text"),
		divider.New(divider.Props{Orientation: divider.Vertical}),
		link,
		divider.New(divider.Props{Vertical: option.Some(true)}),
		link,
	)
}

// Demo: variant
func Variant() templ.Component {
	style := semantic.Style{"border-color": "#7cb305"}
	return paragraphs(
		divider.New(divider.Props{Style: style}, antgo.Text("Solid")),
		divider.New(divider.Props{Style: style, Variant: divider.Dotted}, antgo.Text("Dotted")),
		divider.New(divider.Props{Style: style, Variant: divider.Dashed}, antgo.Text("Dashed")),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	return antgo.Group(
		divider.New(
			divider.Props{ClassNames: semantic.ClassNames{"root": "demo-divider-root", "content": "demo-divider-content", "rail": "demo-divider-rail"}},
			antgo.Text("classNames Object"),
		),
		divider.New(
			divider.Props{
				TitlePlacement: divider.Start,
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					name := "demo-divider-root--default"
					if info.Props.(divider.Props).TitlePlacement == divider.Start {
						name = "demo-divider-root--start"
					}
					return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}}
				},
			},
			antgo.Text("classNames Function"),
		),
		divider.New(
			divider.Props{Styles: semantic.Styles{
				"root":    {"border-width": "2px", "border-style": "dashed"},
				"content": {"font-style": "italic"},
				"rail":    {"opacity": "0.85"},
			}},
			antgo.Text("styles Object"),
		),
		divider.New(
			divider.Props{
				Size: "small",
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					root := semantic.Style{"background-color": "#fafafa", "border-color": "#d9d9d9"}
					if info.Props.(divider.Props).Size == "small" {
						root = semantic.Style{"opacity": "0.6", "cursor": "default"}
					}
					return semantic.Slots{Styles: semantic.Styles{"root": root}}
				},
			},
			antgo.Text("styles Function"),
		),
	)
}
