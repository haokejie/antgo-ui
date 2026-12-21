package docsite

import (
	"net/http"
	"net/url"
	"strings"
)

const repositoryURL = "https://github.com/haokejie/antgo-ui"

var releases = []string{"v0.0.13", "v0.0.12", "v0.0.11", "v0.0.10", "v0.0.9", "v0.0.8", "v0.0.7", "v0.0.6", "v0.0.5", "v0.0.4", "v0.0.3", "v0.0.2", "v0.0.1"}

const colorSchemeHint = "Sec-CH-Prefers-Color-Scheme"

type siteNav struct {
	Showcase       *showcase
	Route, Section string
	Dark           bool
}

// A manual choice wins. Browsers without client hints report their system
// preference in a session cookie when it differs from the rendered page.
func siteDark(r *http.Request) bool {
	if c, err := r.Cookie("antgo_theme"); err == nil && (c.Value == "dark" || c.Value == "light") {
		return c.Value == "dark"
	}
	switch r.Header.Get(colorSchemeHint) {
	case "dark", `"dark"`:
		return true
	case "light", `"light"`:
		return false
	}
	c, err := r.Cookie("antgo_system_theme")
	return err == nil && c.Value == "dark"
}

func navigation(r *http.Request) siteNav {
	nav := siteNav{Route: r.URL.Path, Dark: siteDark(r)}
	switch {
	case nav.Route == "/":
		nav.Section = "首页"
	case nav.Route == "/conformance":
		nav.Section = "兼容性"
	case strings.HasPrefix(nav.Route, "/components/"):
		nav.Section = "组件"
	default:
		nav.Section = "开发文档"
	}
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
		case "icon":
			d.Package = "icons"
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

func (d documentNav) packagePath() string {
	if d.Package == "icons" {
		return d.Package
	}
	return "components/" + d.Package
}

func (d documentNav) exampleURL(id string) string {
	return d.Route + "?example=" + url.QueryEscape(id)
}
