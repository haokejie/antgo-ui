package resultdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/semantic"
)

func primary(label string) content.Node {
	return content.View(button.New(button.Props{Type: button.Primary}, antgo.Text(label)))
}

func actions() content.Node {
	return content.View(flex.New(
		flex.Props{Gap: "small", Wrap: true, Justify: "center"},
		button.New(button.Props{Type: button.Primary}, antgo.Text("Go Console")),
		button.New(button.Props{}, antgo.Text("Buy Again")),
	))
}

// Demo: success
func Success() templ.Component {
	return result.New(result.Props{
		Status:   "success",
		Title:    content.Text("Successfully Purchased Cloud Server ECS!"),
		SubTitle: content.Text("Order number: 2017182818828182881 Cloud server configuration takes 1-5 minutes, please wait."),
		Extra:    actions(),
	})
}

// Demo: info
func Info() templ.Component {
	return result.New(result.Props{
		Title: content.Text("Your operation has been executed"),
		Extra: primary("Go Console"),
	})
}

// Demo: warning
func Warning() templ.Component {
	return result.New(result.Props{
		Status: "warning",
		Title:  content.Text("There are some problems with your operation."),
		Extra:  primary("Go Console"),
	})
}

// Demo: 403
func Status403() templ.Component {
	return result.New(result.Props{
		Status:   "403",
		Title:    content.Text("403"),
		SubTitle: content.Text("Sorry, you are not authorized to access this page."),
		Extra:    primary("Back Home"),
	})
}

// Demo: 404
func Status404() templ.Component {
	return result.New(result.Props{
		Status:   "404",
		Title:    content.Text("404"),
		SubTitle: content.Text("Sorry, the page you visited does not exist."),
		Extra:    primary("Back Home"),
	})
}

// Demo: 500
func Status500() templ.Component {
	return result.New(result.Props{
		Status:   "500",
		Title:    content.Text("500"),
		SubTitle: content.Text("Sorry, something went wrong."),
		Extra:    primary("Back Home"),
	})
}

func issue(text, action string) templ.Component {
	return typography.Paragraph(
		typography.ParagraphProps{},
		element.New(
			"span",
			element.Props{Style: semantic.Style{"color": "#ff4d4f", "margin-inline-end": "8px"}},
			icons.CloseCircleOutlined(),
		),
		antgo.Text(text),
		element.New("a", element.Props{}, antgo.Text(action)),
	)
}

// Demo: error
func Error() templ.Component {
	return result.New(
		result.Props{
			Status:   "error",
			Title:    content.Text("Submission Failed"),
			SubTitle: content.Text("Please check and modify the following information before resubmitting."),
			Extra:    actions(),
		},
		typography.Paragraph(
			typography.ParagraphProps{Strong: true, Props: typography.Props{Style: semantic.Style{"font-size": "16px"}}},
			antgo.Text("The content you submitted has the following error:"),
		),
		issue("Your account has been frozen. ", "Thaw immediately >"),
		issue("Your account is not yet eligible to apply. ", "Apply Unlock >"),
	)
}

// Demo: customIcon
func CustomIcon() templ.Component {
	return result.New(result.Props{
		Title: content.Text("Great, we have done all the operations!"),
		Extra: primary("Next"),
		Icon:  content.View(icons.SmileOutlined()),
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	return antgo.Group(
		result.New(
			result.Props{
				Status:   result.Info,
				Title:    content.Text("classNames Object"),
				SubTitle: content.Text("This is a subtitle"),
				Extra:    primary("Action"),
				ClassNames: semantic.ClassNames{
					"root":     "demo-result-root",
					"title":    "demo-result-title",
					"subTitle": "demo-result-subtitle",
					"body":     "demo-result-body",
					"icon":     "demo-result-icon",
					"extra":    "demo-result-extra",
				},
				Styles: semantic.Styles{
					"root":     {"border-width": "2px", "border-style": "dashed", "padding": "16px"},
					"title":    {"font-style": "italic", "color": "#1890ff"},
					"subTitle": {"font-weight": "700"},
					"icon":     {"opacity": "0.8"},
					"extra":    {"padding": "8px", "background-color": "#f0f0f0"},
					"body":     {"padding": "12px", "background-color": "#fafafa"},
				},
			},
			antgo.Text("Content area"),
		),
		result.New(result.Props{
			Status:   result.Success,
			Title:    content.Text("classNames Function"),
			SubTitle: content.Text("Dynamic class names"),
			Extra:    content.View(button.New(button.Props{}, antgo.Text("Action"))),
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				status := info.Props.(result.Props).Status
				color, bg := "#52c41a", "#f6ffed"
				if status == result.Error {
					color, bg = "#ff4d4f", "#fff2f0"
				}
				return semantic.Slots{
					ClassNames: semantic.ClassNames{"root": "demo-result-root--" + string(status)},
					Styles:     semantic.Styles{"root": {"background-color": bg, "border-color": color}, "title": {"color": color}},
				}
			},
		}),
	)
}
