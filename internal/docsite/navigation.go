package docsite

import (
	"net/url"
	"strings"
)

const repositoryURL = "https://github.com/haokejie/antgo-ui"

var releases = []string{"v0.0.4", "v0.0.3", "v0.0.2", "v0.0.1"}

type siteNav struct {
	Route, Section, ThemeURL string
	Dark                     bool
}

func navigation(location *url.URL) siteNav {
	q := location.Query()
	nav := siteNav{Route: location.Path, Dark: q.Get("theme") == "dark"}
	switch {
	case location.Path == "/":
		nav.Section = "首页"
	case location.Path == "/conformance":
		nav.Section = "兼容性"
	case strings.HasPrefix(location.Path, "/components/"):
		nav.Section = "组件"
	default:
		nav.Section = "开发文档"
	}
	if nav.Dark {
		q.Del("theme")
	} else {
		q.Set("theme", "dark")
	}
	nav.ThemeURL = (&url.URL{Path: location.Path, RawQuery: q.Encode()}).String()
	return nav
}

type documentNav struct {
	siteNav
	Groups                  []pageGroup
	Current, Previous, Next componentPage
	Category, Package       string
}

func documentation(nav siteNav) documentNav {
	d := documentNav{siteNav: nav, Groups: guideGroups}
	if nav.Section == "组件" {
		d.Groups = componentGroups
	}
	var order []componentPage
	if nav.Section == "组件" {
		order = append(order, componentPage{overviewRoute, "组件总览"})
	}
	for _, group := range d.Groups {
		for _, page := range group.Pages {
			if nav.Route == page.Path || (nav.Section == "组件" && page.active(nav.Route)) {
				d.Category = group.Title
				d.Current = page
			}
			order = append(order, page)
		}
	}
	if nav.Route == overviewRoute {
		d.Current = order[0]
	}
	if nav.Section == "组件" && d.Category != "" {
		d.Package = strings.ToLower(d.Current.Name())
		switch d.Package {
		case "select":
			d.Package = "selectbox"
		case "switch":
			d.Package = "switcher"
		}
	}
	for i, page := range order {
		if page == d.Current {
			if i > 0 {
				d.Previous = order[i-1]
			}
			if i+1 < len(order) {
				d.Next = order[i+1]
			}
			break
		}
	}
	return d
}

func (d documentNav) exampleURL(id string) string {
	values := url.Values{"example": {id}}
	if d.Dark {
		values.Set("theme", "dark")
	}
	return d.Route + "?" + values.Encode()
}
