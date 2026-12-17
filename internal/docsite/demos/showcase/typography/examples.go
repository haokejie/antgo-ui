package typographydemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"
	"time"
)

// Demo: basic
func Basic() templ.Component {
	return typography.New(
		typography.Props{},
		typography.Title(typography.TitleProps{Level: option.Some(1.0)}, antgo.Text("Introduction")),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("In the process of internal desktop applications development, many different design specs and implementations would be involved, which might cause designers and developers difficulties and duplication and reduce the efficiency of development."),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("After massive project practice and summaries, Ant Design, a design language for background applications, is refined by Ant UED Team, which aims to "),
			typography.Text(
				typography.TextProps{Strong: true},
				antgo.Text("uniform the user interface specs for internal background projects, lower the unnecessary cost of design differences and implementation and liberate the resources of design and front-end development"),
			),
			antgo.Text("."),
		),
		typography.Title(typography.TitleProps{Level: option.Some(2.0)}, antgo.Text("Guidelines and Resources")),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("We supply a series of design principles, practical patterns and high quality design resources ("),
			typography.Text(typography.TextProps{Code: true}, antgo.Text("Sketch")),
			antgo.Text(" and "),
			typography.Text(typography.TextProps{Code: true}, antgo.Text("Axure")),
			antgo.Text("), to help people create their product prototypes beautifully and efficiently."),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			element.New(
				"ul",
				element.Props{},
				element.New(
					"li",
					element.Props{},
					typography.Link(typography.LinkProps{Href: option.Some("https://ant.design/docs/spec/proximity")}, antgo.Text("Principles")),
				),
				element.New(
					"li",
					element.Props{},
					typography.Link(typography.LinkProps{Href: option.Some("https://ant.design/docs/spec/overview")}, antgo.Text("Patterns")),
				),
				element.New(
					"li",
					element.Props{},
					typography.Link(typography.LinkProps{Href: option.Some("https://ant.design/docs/resources")}, antgo.Text("Resource Download")),
				),
			),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("Press "),
			typography.Text(typography.TextProps{Keyboard: true}, antgo.Text("Esc")),
			antgo.Text(" to exit..."),
		),
		divider.New(divider.Props{}),
		typography.Title(typography.TitleProps{Level: option.Some(1.0)}, antgo.Text("介绍")),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("蚂蚁的企业级产品是一个庞大且复杂的体系。这类产品不仅量级巨大且功能复杂，而且变动和并发频繁，常常需要设计与开发能够快速的做出响应。同时这类产品中有存在很多类似的页面以及组件，可以通过抽象得到一些稳定且高复用性的内容。"),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("随着商业化的趋势，越来越多的企业级产品对更好的用户体验有了进一步的要求。带着这样的一个终极目标，我们（蚂蚁集团体验技术部）经过大量的项目实践和总结，逐步打磨出一个服务于企业级产品的设计体系 Ant Design。基于"),
			typography.Text(typography.TextProps{Mark: true}, antgo.Text("『确定』和『自然』")),
			antgo.Text("的设计价值观，通过模块化的解决方案，降低冗余的生产成本，让设计者专注于"),
			typography.Text(typography.TextProps{Strong: true}, antgo.Text("更好的用户体验")),
			antgo.Text("。"),
		),
		typography.Title(typography.TitleProps{Level: option.Some(2.0)}, antgo.Text("设计资源")),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("我们提供完善的设计原则、最佳实践和设计资源文件（"),
			typography.Text(typography.TextProps{Code: true}, antgo.Text("Sketch")),
			antgo.Text("和"),
			typography.Text(typography.TextProps{Code: true}, antgo.Text("Axure")),
			antgo.Text("），来帮助业务快速设计出高质量的产品原型。"),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			element.New(
				"ul",
				element.Props{},
				element.New(
					"li",
					element.Props{},
					typography.Link(
						typography.LinkProps{Href: option.Some("https://ant.design/docs/spec/proximity-cn")},
						antgo.Text("设计原则"),
					),
				),
				element.New(
					"li",
					element.Props{},
					typography.Link(
						typography.LinkProps{Href: option.Some("https://ant.design/docs/spec/overview-cn")},
						antgo.Text("设计模式"),
					),
				),
				element.New(
					"li",
					element.Props{},
					typography.Link(typography.LinkProps{Href: option.Some("https://ant.design/docs/resources-cn")}, antgo.Text("设计资源")),
				),
			),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			element.New(
				"blockquote",
				element.Props{},
				antgo.Text("AntV 是蚂蚁集团全新一代数据可视化解决方案，致力于提供一套简单方便、专业可靠、不限可能的数据可视化最佳实践。得益于丰富的业务场景和用户需求挑战，AntV 经历多年积累与不断打磨，已支撑整个阿里集团内外 20000+ 业务系统，通过了日均千万级 UV 产品的严苛考验。 我们正在基础图表，图分析，图编辑，地理空间可视化，智能可视化等各个可视化的领域耕耘，欢迎同路人一起前行。"),
			),
			element.New(
				"pre",
				element.Props{},
				antgo.Text("AntV 是蚂蚁集团全新一代数据可视化解决方案，致力于提供一套简单方便、专业可靠、不限可能的数据可视化最佳实践。得益于丰富的业务场景和用户需求挑战，AntV 经历多年积累与不断打磨，已支撑整个阿里集团内外 20000+ 业务系统，通过了日均千万级 UV 产品的严苛考验。 我们正在基础图表，图分析，图编辑，地理空间可视化，智能可视化等各个可视化的领域耕耘，欢迎同路人一起前行。"),
			),
		),
		typography.Paragraph(
			typography.ParagraphProps{},
			antgo.Text("按"),
			typography.Text(typography.TextProps{Keyboard: true}, antgo.Text("Esc")),
			antgo.Text("键退出阅读……"),
		),
	)
}

// Demo: title
func Title() templ.Component {
	var headings []templ.Component
	for i := 1; i <= 5; i++ {
		headings = append(
			headings,
			typography.Title(typography.TitleProps{Level: option.Some(float64(i))}, antgo.Text(fmt.Sprintf("h%d. Ant Design", i))),
		)
	}
	return antgo.Group(headings...)
}

// Demo: text
func Text() templ.Component {
	return space.New(
		space.Props{Orientation: "vertical"},
		typography.Text(typography.TextProps{}, antgo.Text("Ant Design (default)")),
		typography.Text(typography.TextProps{Type: "secondary"}, antgo.Text("Ant Design (secondary)")),
		typography.Text(typography.TextProps{Type: "success"}, antgo.Text("Ant Design (success)")),
		typography.Text(typography.TextProps{Type: "warning"}, antgo.Text("Ant Design (warning)")),
		typography.Text(typography.TextProps{Type: "danger"}, antgo.Text("Ant Design (danger)")),
		typography.Text(typography.TextProps{Disabled: true}, antgo.Text("Ant Design (disabled)")),
		typography.Text(typography.TextProps{Mark: true}, antgo.Text("Ant Design (mark)")),
		typography.Text(typography.TextProps{Code: true}, antgo.Text("Ant Design (code)")),
		typography.Text(typography.TextProps{Keyboard: true}, antgo.Text("Ant Design (keyboard)")),
		typography.Text(typography.TextProps{Underline: true}, antgo.Text("Ant Design (underline)")),
		typography.Text(typography.TextProps{Delete: true}, antgo.Text("Ant Design (delete)")),
		typography.Text(typography.TextProps{Strong: true}, antgo.Text("Ant Design (strong)")),
		typography.Text(typography.TextProps{Italic: true}, antgo.Text("Ant Design (italic)")),

		typography.Link(
			typography.LinkProps{Href: option.Some("https://ant.design"), Target: option.Some("_blank")},
			antgo.Text("Ant Design (Link)"),
		),
	)
}

// Demo: shimmer
func Shimmer() templ.Component {
	return typography.Text(typography.TextProps{Shimmer: true}, antgo.Text("Thinking..."))
}

// Demo: editable
func Editable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var fields []templ.Component
	for i, row := range []struct {
		text    string
		options typography.EditConfig
	}{
		{"This is an editable text.", typography.EditConfig{}},
		{"This is a loooooooooooooooooooooooooooooooong editable text with suffix.", typography.EditConfig{}},
		{
			"Custom Edit icon and replace tooltip text.",
			typography.EditConfig{Icon: content.Text("✎"), Tooltip: content.Text("click to edit text")},
		},
		{
			"Text or icon as trigger - click to start editing.",
			typography.EditConfig{TriggerType: []string{"icon", "text"}},
		},
		{
			"Editable text with a custom enter icon in edit field.",
			typography.EditConfig{EnterIcon: content.Text("✓")},
		},
		{"Editable text with no enter icon in edit field.", typography.EditConfig{EnterIcon: content.Null()}},
		{"Hide Edit tooltip.", typography.EditConfig{Tooltip: content.Bool(false)}},
		{
			"This is an editable text with limited length.",
			typography.EditConfig{MaxLength: option.Some(50), AutoSize: true},
		},
	} {
		id := fmt.Sprintf("typography-edit-field-%d", i)
		var save event.Binding[string]
		render := func(text string) templ.Component {
			options := row.options
			options.OnChange = save
			p := typography.ParagraphProps{Props: typography.Props{Content: content.Text(text)}, Editable: options}
			if i == 1 {
				chars := []rune(text)
				offset := max(len(chars)-12, 0)
				options.Text = option.Some(text)
				p.Editable = options
				p.Content = content.Text(string(chars[:offset]))
				p.Ellipsis = typography.EllipsisConfig{Suffix: option.Some(string(chars[offset:]))}
				p.Style = semantic.Style{"width": "280px", "max-width": "100%"}
			}
			return typography.Paragraph(p)
		}
		var err error
		save, err = update(mux, app, id, id, render)
		if err != nil {
			return nil, err
		}
		fields = append(fields, antgo.Region(id, render(row.text)))
	}
	return antgo.Group(fields...), nil
}

// Demo: copyable
func Copyable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const source = "/sources/showcase/typography-copy"
	mux.HandleFunc(
		"POST "+source,
		func(w http.ResponseWriter, r *http.Request) {
			select {
			case <-r.Context().Done():
				return
			case <-time.After(500 * time.Millisecond):
				w.Header().Set("Content-Type", "application/json")
				fmt.Fprint(w, `"Request text"`)
			}
		},
	)
	paragraph := func(label string, copyable any) templ.Component {
		return typography.Paragraph(typography.ParagraphProps{Props: typography.Props{Content: content.Text(label)}, Copyable: copyable})
	}
	return antgo.Group(
		paragraph("This is a copyable text.", true),
		paragraph("Replace copy text.", typography.CopyConfig{Text: "Hello, Ant Design!"}),
		paragraph(
			"Custom Copy icon and replace tooltips text.",
			typography.CopyConfig{
				Icon:     []content.Node{content.Text("☺"), content.Text("☻")},
				Tooltips: []content.Node{content.Text("click here"), content.Text("you clicked!!")},
			},
		),
		paragraph("Hide Copy tooltips.", typography.CopyConfig{Tooltips: false}),
		paragraph("Request copy text.", typography.CopyConfig{Text: typography.CopyTextSource{URL: source}}),
		typography.Paragraph(typography.ParagraphProps{
			Props:    typography.Props{Content: content.Text("Copy action at the start.")},
			Copyable: true,
			Actions:  &typography.ActionsConfig{Placement: "start"},
		}),
		typography.Text(typography.TextProps{Copyable: typography.CopyConfig{Text: "text to be copied"}}),
	), nil
}

// Demo: ellipsis
func Ellipsis(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "typography-ellipsis"
	const sentence = "Ant Design, a design language for background applications, is refined by Ant UED Team. "
	show := func(enabled bool) templ.Component {
		p := typography.ParagraphProps{Props: typography.Props{Content: content.Text(strings.Repeat(sentence, 6))}, Ellipsis: enabled}
		first := typography.Paragraph(p)
		if enabled {
			p.Ellipsis = typography.EllipsisConfig{Rows: option.Some(2.0), Expandable: true, Symbol: content.Text("more")}
		}
		second := typography.Paragraph(p)
		t := typography.TextProps{Props: typography.Props{Content: content.Text(sentence)}}
		if enabled {
			t.Style = semantic.Style{"width": "200px"}
			t.Ellipsis = typography.EllipsisConfig{Tooltip: content.Text("I am ellipsis now!")}
		}
		third := typography.Text(t)
		t.Code = true
		return antgo.Group(first, second, third, typography.Text(t))
	}
	toggle, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return show(e.Checked) })
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: toggle}),
		antgo.Region(id, show(true)),
	), nil
}

// Demo: ellipsis-controlled
func EllipsisControlled(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "typography-rows"
	expanded := state.New("typography-expanded", false)
	show := func(rows float64) templ.Component {
		return typography.Paragraph(typography.ParagraphProps{
			Props:    typography.Props{Content: content.Text(strings.Repeat("Ant Design ", 100))},
			Copyable: true,
			Ellipsis: typography.EllipsisConfig{Rows: option.Some(rows), Expandable: "collapsible", ExpandedBind: state.Bind(expanded)},
		})
	}
	change, err := update(mux, app, id, id, func(e slider.Change[float64]) templ.Component { return show(e.Value) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: 16},
		flex.New(
			flex.Props{Gap: 16, Align: "center"},
			switcher.New(switcher.Props{Bind: state.Bind(expanded)}),
			slider.New(slider.Props[float64]{
				Min:          option.Some(1.0),
				Max:          option.Some(20.0),
				DefaultValue: option.Some(2.0),
				OnChange:     change,
				Style:        semantic.Style{"flex": "auto"},
			}),
		),
		antgo.Region(id, show(2)),
	), nil
}

// Demo: ellipsis-middle
func EllipsisMiddle() templ.Component {
	const text = "In the process of internal desktop applications development, many different design specs and implementations would be involved, which might cause designers and developers difficulties and duplication and reduce the efficiency of development."
	return typography.Text(typography.TextProps{
		Props:    typography.Props{Content: content.Text(text[:len(text)-12]), Style: semantic.Style{"max-width": "100%"}},
		Ellipsis: typography.EllipsisConfig{Suffix: option.Some(text[len(text)-12:])},
	})
}

// Demo: suffix
func Suffix(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "typography-suffix"
	const article = "To be, or not to be, that is the question: Whether it is nobler in the mind to suffer. The slings and arrows of outrageous fortune Or to take arms against a sea of troubles, And by opposing end them? To die: to sleep; No more; and by a sleep to say we end The heart-ache and the thousand natural shocks That flesh is heir to, 'tis a consummation Devoutly to be wish'd. To die, to sleep To sleep- perchance to dream: ay, there's the rub! For in that sleep of death what dreams may come When we have shuffled off this mortal coil, Must give us pause. There 's the respect That makes calamity of so long life"
	show := func(rows float64) templ.Component {
		return typography.Paragraph(typography.ParagraphProps{
			Props:    typography.Props{Content: content.Text(article)},
			Title:    option.Some(article + "--William Shakespeare"),
			Ellipsis: typography.EllipsisConfig{Rows: option.Some(rows), Expandable: true, Suffix: option.Some("--William Shakespeare")},
		})
	}
	change, err := update(mux, app, id, id, func(e slider.Change[float64]) templ.Component { return show(e.Value) })
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		slider.New(slider.Props[float64]{Min: option.Some(1.0), Max: option.Some(10.0), DefaultValue: option.Some(1.0), OnChange: change}),
		antgo.Region(id, show(1)),
	), nil
}

// Demo: table
func Table() templ.Component {
	row := func(tag string, values ...string) templ.Component {
		var cells []templ.Component
		for _, text := range values {
			cells = append(cells, element.New(tag, element.Props{}, antgo.Text(text)))
		}
		return element.New("tr", element.Props{}, cells...)
	}
	return typography.New(
		typography.Props{},
		typography.Title(typography.TitleProps{Level: option.Some(4.0)}, antgo.Text("Typography with Table")),
		element.New(
			"table",
			element.Props{},
			element.New("thead", element.Props{}, row("th", "Plan", "Price", "Features")),
			element.New(
				"tbody",
				element.Props{},
				row("td", "Basic", "Free", "1GB Storage, Basic Support"),
				row("td", "Pro", "$9.99/month", "100GB Storage, Priority Support"),
				row("td", "Enterprise", "Contact us", "Unlimited Storage, 24/7 Support"),
			),
		),
	)
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
