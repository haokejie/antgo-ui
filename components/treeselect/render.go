package treeselect

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"strconv"
)

func element(tag string, attrs templ.Attributes, body templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, e := io.WriteString(w, "<"+tag); e != nil {
			return e
		}
		if e := templ.RenderAttributes(ctx, w, attrs); e != nil {
			return e
		}
		if _, e := io.WriteString(w, ">"); e != nil {
			return e
		}
		if body != nil {
			if e := body.Render(ctx, w); e != nil {
				return e
			}
		}
		_, e := io.WriteString(w, "</"+tag+">")
		return e
	})
}
func group(nodes ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		for _, node := range nodes {
			if node != nil {
				if e := node.Render(ctx, w); e != nil {
					return e
				}
			}
		}
		return nil
	})
}
func writeText(w io.Writer, text string) error {
	_, e := io.WriteString(w, html.EscapeString(text))
	return e
}
func controllerTemplate(v view) templ.Component {
	sources := []templ.Component{}
	for _, source := range v.Sources {
		sources = append(sources, element("template", templ.Attributes{"data-antgo-treeselect-source": source.ID, "data-antgo-content-owner": source.ID}, source.Body))
	}
	return element("template", templ.Attributes{"id": v.ID, "data-antgo-component": "treeselect", "data-antgo-prefix": v.Prefix, "data-antgo-theme": v.Theme, "data-antgo-state-key": v.StateKey, "data-antgo-props": v.Config, "data-antgo-token-consumer": "TreeSelect", "data-antgo-css-var": v.CSSVar, "data-antgo-treeselect-rendered": strconv.FormatBool(v.Rendered)}, group(sources...))
}
func optionListTemplate(v view) templ.Component {
	attrs := templ.Attributes{"data-antgo-treeselect-list": v.ID}
	body := []templ.Component{}
	if v.Initial.PopupPresentation.Tree == nil {
		attrs["class"] = v.SelectPrefix + "-empty"
		attrs["role"] = "listbox"
		attrs["data-antgo-treeselect-empty-active"] = "true"
		for _, source := range v.Sources {
			if source.ID == v.ID+"-empty" {
				body = append(body, source.Body)
			}
		}
	} else {
		body = append(body, ariaLive(v), templ.Raw(v.TreeHTML))
	}
	body = append(body, element("template", templ.Attributes{"data-antgo-treeselect-tree-source": v.ID}, templ.Raw(v.TreeHTML)))
	return element("div", attrs, group(body...))
}
func ariaLive(v view) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var node value.Value
		if e := json.Unmarshal(v.Initial.PopupPresentation.EncodedAriaLive, &node); e != nil {
			return e
		}
		if node.IsNull() || node.IsUndefined() {
			return nil
		}
		body, _, e := node.Lookup("content")
		if e != nil {
			return e
		}
		return element("span", templ.Attributes{"aria-live": "assertive", "data-antgo-treeselect-live": v.ID, "data-antgo-semantic-owner": v.ID, "data-antgo-semantic-state": "aria"}, renderValue(body, v.ByID)).Render(ctx, w)
	})
}

type popupOrigin struct {
	component templ.Component
	used      bool
}

func (p *popupOrigin) source() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if p.used {
			return fmt.Errorf("treeselect: PopupRender Origin may only render once")
		}
		p.used = true
		return p.component.Render(ctx, w)
	})
}
