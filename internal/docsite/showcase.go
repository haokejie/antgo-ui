package docsite

import (
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	doccontent "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/internal/docsite/reference"
	"github.com/haokejie/antgo-ui/theme"
)

type exampleFactory struct {
	render       func() templ.Component
	withContents func(*doccontent.Registry) (templ.Component, error)
	register     func(*http.ServeMux, *antgo.App) (templ.Component, error)
}

type showcase struct {
	reference.Page
	scenes []demos.Scenario
	tokens []apiField
}

func loadShowcases(mux *http.ServeMux, app *antgo.App) (map[string]*showcase, error) {
	data, err := content.ReadFile("content/reference_gen.json")
	if err != nil {
		return nil, err
	}
	var pages []reference.Page
	if err := json.Unmarshal(data, &pages); err != nil {
		return nil, err
	}
	defaults, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		return nil, err
	}
	// Serve the shared sorting behavior with the page's script so the code
	// shown in the example assets is the same code that runs in the browser.
	sortable, err := content.ReadFile("static/docs/sortable.js")
	if err != nil {
		return nil, err
	}
	result := map[string]*showcase{}
	for _, p := range pages {
		switch p.Slug {
		case "list", "listy", "table", "tag", "form", "upload":
			p.JS = string(sortable) + p.JS
		}
		page := &showcase{Page: p}
		route := "/components/" + p.Slug
		result[route] = page
		for _, e := range p.Examples {
			id := p.Slug + "-demo-" + e.Key
			factory, ok := showcaseFactories[id]
			if !ok {
				return nil, fmt.Errorf("missing %s, regenerate component examples", id)
			}
			scene := demos.Scenario{ID: id, Title: e.Title, Description: e.Description, Wide: e.Wide, Source: []demos.SourceFile{{Name: strings.ReplaceAll(e.Key, "-", "_") + ".go", Code: e.Code}}}
			if factory.withContents != nil {
				registry, err := demos.DocContentRegistry()
				if err != nil {
					return nil, err
				}
				scene.Content, err = factory.withContents(registry)
				if err != nil {
					return nil, fmt.Errorf("%s: %w", id, err)
				}
			}
			if factory.register != nil {
				scene.Content, err = factory.register(mux, app)
				if err != nil {
					return nil, fmt.Errorf("%s: %w", id, err)
				}
			}
			page.scenes = append(page.scenes, scene)
		}
		for _, key := range slices.Sorted(maps.Keys(p.Tokens)) {
			val, ok := defaults.Components[p.Name][key]
			if !ok {
				return nil, fmt.Errorf("unknown %s token %s", p.Name, key)
			}
			kind := "string"
			switch val.(type) {
			case int, float64:
				kind = "数值"
			case bool:
				kind = "bool"
			}
			page.tokens = append(page.tokens, apiField{Name: key, Type: kind, Description: p.Tokens[key], Default: fmt.Sprint(val)})
		}
		for file, asset := range map[string]string{"demo.css": p.CSS, "demo.js": p.JS} {
			if asset == "" {
				continue
			}
			mux.HandleFunc("GET /showcase/"+p.Slug+"/"+file, func(w http.ResponseWriter, r *http.Request) {
				mime := "text/javascript"
				if file == "demo.css" {
					mime = "text/css"
				}
				w.Header().Set("Content-Type", mime+"; charset=utf-8")
				fmt.Fprint(w, asset)
			})
		}
	}
	return result, nil
}

// Keep diagnostic routes and old ?example links independent of the public catalogue.
func (s *showcase) public(query url.Values) bool {
	if s == nil {
		return false
	}
	for key := range query {
		if strings.HasSuffix(key, "-audit") {
			return false
		}
		switch key {
		case "example":
			if id := query.Get(key); id != "" && !strings.HasPrefix(id, s.Slug+"-demo-") {
				return false
			}
		case "fixtures", "audit", "fixture", "profile", "capabilities", "workflow", "frame",
			"actorz", "ant-prefix", "app", "async", "autofocus", "cells", "content", "context",
			"copy", "custom", "default", "examples", "filters", "formComponent", "icon-prefix",
			"initial", "inputs", "legacy", "lifetime", "masks", "method", "mode", "modes", "periods",
			"pictures", "prefix", "prepared", "preview", "progress", "ref", "request", "selection",
			"selectionContent", "sticky", "summary", "tokens", "transform", "view", "virtual":
			return false
		}
	}
	return true
}

func (s *showcase) examples(selected string) []demos.Scenario {
	var result []demos.Scenario
	for _, scene := range s.scenes {
		if selected != "" && selected != scene.ID {
			continue
		}
		if scene.Content == nil {
			scene.Content = showcaseFactories[scene.ID].render()
		}
		result = append(result, scene)
	}
	return result
}

func (d documentNav) upstreamURL(id string) string {
	slug := "button"
	if d.Showcase != nil {
		slug = d.Showcase.Upstream
		id = slug + strings.TrimPrefix(id, d.Showcase.Slug)
	}
	if slug == "docs-back-top" {
		return "https://github.com/ant-design/ant-design/tree/6.7.4/components/back-top/demo"
	}
	return "https://ant.design/components/" + slug + "-cn#" + id
}

func (d documentNav) columns() int {
	if d.Showcase != nil {
		return d.Showcase.Columns
	}
	return 2
}

func apiTarget(id string, f apiField) string {
	if f.Target != "" {
		return f.Target
	}
	target := buttonTypeAnchor(f.Type)
	if target != "" && !strings.HasPrefix(id, "button-") {
		return "/components/button" + target
	}
	return target
}

// The short usage examples also appear on the detailed integration pages.
var usageExamples = map[string]string{
	"float-button": demos.FloatButtonExample,
	"icon": `import (
    "github.com/haokejie/antgo-ui/icons"
    "github.com/haokejie/antgo-ui/components/button"
    antgo "github.com/haokejie/antgo-ui"
)

button.New(button.Props{
    Icon: icons.SearchOutlined(),
}, antgo.Text("搜索"))`,
	"typography":   demos.TypographyExample,
	"divider":      dividerExample,
	"flex":         flexExample,
	"grid":         gridExample,
	"layout":       layoutExample,
	"masonry":      demos.MasonryExample,
	"space":        spaceExample,
	"splitter":     demos.SplitterExample,
	"anchor":       demos.AnchorExample,
	"breadcrumb":   demos.BreadcrumbExample,
	"dropdown":     demos.DropdownExample,
	"menu":         demos.MenuExample,
	"pagination":   demos.PaginationExample,
	"steps":        demos.StepsExample,
	"tabs":         tabsExample,
	"autocomplete": demos.AutoCompleteExample,
	"cascader":     demos.CascaderExample,
	"color-picker": demos.ColorPickerExample,
	"date-picker":  demos.DatePickerExample,
	"form":         formExample,
	"input":        inputExample,
	"input-number": demos.InputNumberExample,
	"mentions":     demos.MentionsExample,
	"radio":        radioExample,
	"rate":         demos.RateExample,
	"select":       demos.SelectExample,
	"slider":       demos.SliderExample,
	"time-picker":  demos.TimePickerExample,
	"transfer":     demos.TransferExample,
	"tree-select":  demos.TreeSelectExample,
	"upload":       demos.UploadExample,
	"avatar":       avatarExample,
	"badge":        badgeExample,
	"calendar":     demos.CalendarExample,
	"card":         cardExample,
	"carousel":     demos.CarouselExample,
	"collapse":     demos.CollapseExample,
	"descriptions": demos.DescriptionsExample,
	"empty":        emptyExample,
	"image":        demos.ImageExample,
	"list":         demos.ListExample,
	"listy":        demos.ListyExample,
	"popover":      popoverExample,
	"qr-code":      demos.QRCodeExample,
	"segmented":    demos.SegmentedExample,
	"statistic":    demos.StatisticExample,
	"table":        demos.TableExample,
	"tag":          tagExample,
	"timeline":     demos.TimelineExample,
	"tour":         demos.TourExample,
	"tree":         demos.TreeExample,
	"alert":        alertExample,
	"drawer":       demos.DrawerExample,
	"message":      demos.MessageExample,
	"modal":        demos.ModalExample,
	"notification": demos.NotificationExample,
	"popconfirm":   demos.PopconfirmExample,
	"progress":     progressExample,
	"result":       resultExample,
	"skeleton":     skeletonExample,
	"spin":         spinExample,
	"watermark":    demos.WatermarkExample,
	"affix":        affixExample,
	"app":          demos.AppExample,
	"docs-back-top":     demos.BackTopExample,
	"border-beam":  demos.BorderBeamExample,
}

func (s *showcase) usage() string {
	if code, ok := usageExamples[s.Slug]; ok {
		return strings.ReplaceAll(code, `"antgo-ui`, `"github.com/haokejie/antgo-ui`)
	}
	return s.Examples[0].Code
}
