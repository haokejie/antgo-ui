package breadcrumbdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/breadcrumb"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func items() []breadcrumb.ItemType {
	return []breadcrumb.ItemType{
		{Title: "Home"},
		{Title: "Application Center", Href: option.Some("")},
		{Title: "Application List", Href: option.Some("")},
		{Title: "An Application"},
	}
}

// Demo: basic
func Basic() templ.Component {
	return breadcrumb.New(breadcrumb.Props{Items: items()})
}

// Demo: withIcon
func WithIcon() templ.Component {
	return breadcrumb.New(breadcrumb.Props{Items: []breadcrumb.ItemType{
		{Href: option.Some(""), Title: icons.HomeOutlined()},
		{Href: option.Some(""), Title: antgo.Group(icons.UserOutlined(), antgo.Text(" Application List"))},
		{Href: option.Some(""), Title: antgo.Group(icons.LineChartOutlined(), antgo.Text(" Dashboard"))},
		{Title: "Application"},
	}})
}

// Demo: withParams
func WithParams() templ.Component {
	return breadcrumb.New(breadcrumb.Props{
		Items:  []breadcrumb.ItemType{{Title: "Users"}, {Title: ":id", Href: option.Some("")}},
		Params: map[string]any{"id": 1},
	})
}

// Demo: separator
func Separator() templ.Component {
	return breadcrumb.New(breadcrumb.Props{Separator: content.Text(">"), Items: items()})
}

// Demo: overlay
func Overlay() templ.Component {
	var links []breadcrumb.MenuItem
	for i, label := range []string{"General", "Layout", "Navigation"} {
		url := []string{"https://www.alipay.com/", "https://www.taobao.com/", "https://www.tmall.com/"}[i]
		links = append(
			links,
			breadcrumb.MenuItem{Item: menu.Item{
				Key: key.String(label),
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": url}},
					antgo.Text(label),
				)),
			}},
		)
	}
	return breadcrumb.New(breadcrumb.Props{Items: []breadcrumb.ItemType{
		{Title: "Ant Design"},
		{Title: "Component", Href: option.Some("")},
		{Title: "General", Href: option.Some(""), Menu: &breadcrumb.Menu{Items: links}},
		{Title: "Button"},
	}})
}

// Demo: separator-component
func SeparatorComponent() templ.Component {
	return breadcrumb.New(breadcrumb.Props{
		Separator: content.Text(""),
		Items: []breadcrumb.ItemType{
			{Title: "Location"},
			{Type: "separator", Separator: content.Text(":")},
			{Title: "Application Center", Href: option.Some("")},
			{Type: "separator"},
			{Title: "Application List", Href: option.Some("")},
			{Type: "separator"},
			{Title: "An Application"},
		},
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		breadcrumb.New(breadcrumb.Props{
			Items: items(),
			Styles: semantic.Styles{
				"root":      {"border": "1px solid #f0f0f0", "padding": "8px", "border-radius": "4px"},
				"item":      {"color": "#1890ff"},
				"separator": {"color": "rgba(0,0,0,.45)"},
			},
		}),
		breadcrumb.New(breadcrumb.Props{
			Items: items(),
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{
					"root": {"padding": "8px", "background-color": "#e6f4ff", "border-radius": "4px"},
					"item": {"font-weight": "500"},
				}}
			},
		}),
	)
}

// Demo: debug-routes
func DebugRoutes() templ.Component {
	return breadcrumb.New(breadcrumb.Props{Routes: []breadcrumb.ItemType{
		{Path: option.Some("/home"), BreadcrumbName: option.Some("Home")},
		{
			Path:           option.Some("/user"),
			BreadcrumbName: option.Some("User"),
			Children: []breadcrumb.ItemType{
				{Path: option.Some("/user1"), BreadcrumbName: option.Some("User1")},
				{Path: option.Some("/user2"), BreadcrumbName: option.Some("User2")},
			},
		},
	}})
}
