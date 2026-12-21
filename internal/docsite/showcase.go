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
	"github.com/haokejie/antgo-ui/internal/docsite/shared"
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
	tokens []reference.Field
	render func(shared.Page) templ.Component
}

func loadShowcases(mux *http.ServeMux, app *antgo.App) (map[string]*showcase, error) {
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
	for _, registration := range componentRegistry {
		p, err := registration.read()
		if err != nil {
			return nil, err
		}
		if p.Sortable {
			p.JS = string(sortable) + p.JS
		}
		page := &showcase{Page: p, render: registration.render}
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
			page.tokens = append(page.tokens, reference.Field{Name: key, Type: kind, Description: p.Tokens[key], Default: fmt.Sprint(val)})
		}
		for file, asset := range map[string]string{"demo.css": p.CSS + p.PageCSS, "demo.js": p.JS + p.PageJS} {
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

// Diagnostic requests select test scenarios while using the same component article.
func (s *showcase) public(query url.Values) bool {
	if s == nil {
		return false
	}
	for key := range query {
		if strings.HasSuffix(key, "-audit") {
			return false
		}
		switch key {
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

func (s *showcase) article(d documentNav, scenes []demos.Scenario) templ.Component {
	return s.render(shared.Page{
		Page: s.Page, TokenRows: s.tokens, Full: len(scenes) == len(s.Examples),
		Gallery: shared.Gallery(shared.GalleryOptions{Route: d.Route, Section: d.Section, Page: &s.Page}, scenes),
	})
}

type componentRegistration struct {
	slug   string
	render func(shared.Page) templ.Component
}

func (c componentRegistration) read() (reference.Page, error) {
	var p reference.Page
	data, err := content.ReadFile("components/" + c.slug + "/reference_gen.json")
	if err != nil {
		return p, err
	}
	if err = json.Unmarshal(data, &p); err != nil {
		return p, err
	}
	if p.Slug != c.slug {
		return p, fmt.Errorf("unexpected component %s in %s", p.Slug, c.slug)
	}
	return p, nil
}
