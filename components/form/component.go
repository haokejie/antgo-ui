package form

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/element"
	"io"
	"regexp"
	"slices"
	"strings"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

type nativeFormKey struct{}
type formElement struct {
	tag         string
	render      element.Renderer
	transparent bool
}

func (view formView) rootAttrs() templ.Attributes {
	attrs := templ.Attributes{}
	for name, value := range view.Attrs {
		attrs[name] = value
	}
	for name, value := range (templ.Attributes{
		"id": view.ID, "class": templ.Classes(view.CSSVar, view.rootClasses()).String(),
		"data-antgo-css-var-user": view.rootClasses(), "data-antgo-component": "form",
		"data-antgo-prefix": view.Prefix, "data-antgo-props": view.Config,
		"data-antgo-state-key": view.StateKey, "data-antgo-form-layout": view.Layout,
		"data-antgo-form-size": view.Size, "dir": view.Direction,
	}) {
		attrs[name] = value
	}
	attrs["data-antgo-form-root-prefix"] = view.Style.RootPrefix
	attrs["data-antgo-form-icon-prefix"] = view.Style.IconPrefix
	attrs["data-antgo-form-hash"] = view.Style.Hash
	if view.Style.Consumer {
		attrs["data-antgo-token-consumer"] = "Form"
	}
	if view.Element.tag == "form" {
		attrs["novalidate"] = true
	}
	return attrs
}

var formTag = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

func resolveFormElement(raw any) (formElement, error) {
	switch value := raw.(type) {
	case nil:
		return formElement{tag: "form"}, nil
	case bool:
		if !value {
			return formElement{transparent: true}, nil
		}
	case string:
		if formTag.MatchString(value) && !slices.Contains([]string{"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr", "script", "style", "textarea", "title", "template", "html", "head"}, value) {
			return formElement{tag: value}, nil
		}
	case element.Renderer:
		if value != nil {
			return formElement{render: value}, nil
		}
	case func(templ.Attributes, templ.Component) templ.Component:
		if value != nil {
			return formElement{render: element.Renderer(value)}, nil
		}
	}
	return formElement{}, fmt.Errorf("form: Component requires a container tag, element.Renderer or false")
}

func (root formElement) component(attrs templ.Attributes, body templ.Component) templ.Component {
	if root.render != nil {
		component := root.render(attrs, body)
		if component != nil {
			return component
		}
		return templ.ComponentFunc(func(context.Context, io.Writer) error {
			return fmt.Errorf("form: Component must return a native root")
		})
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, err := io.WriteString(w, "<"+root.tag); err != nil {
			return err
		}
		if err := templ.RenderAttributes(ctx, w, attrs); err != nil {
			return err
		}
		if _, err := io.WriteString(w, ">"); err != nil {
			return err
		}
		if err := body.Render(ctx, w); err != nil {
			return err
		}
		_, err := io.WriteString(w, "</"+root.tag+">")
		return err
	})
}

// A custom renderer determines its native tag only when it renders. Check the
// actual output as well as the known default tag, without parsing or rewriting it.
func validateNativeForms(body string, inForm bool) error {
	depth := 0
	if inForm {
		depth = 1
	}
	var templates []int
	tokens := htmlnode.NewTokenizer(strings.NewReader(body))
	for {
		kind := tokens.Next()
		if kind == htmlnode.ErrorToken {
			if tokens.Err() == io.EOF {
				return nil
			}
			return tokens.Err()
		}
		if kind != htmlnode.StartTagToken && kind != htmlnode.EndTagToken && kind != htmlnode.SelfClosingTagToken {
			continue
		}
		name, _ := tokens.TagName()
		switch string(name) {
		case "template":
			if kind == htmlnode.EndTagToken {
				if len(templates) == 0 {
					return fmt.Errorf("form: unbalanced template boundary")
				}
				depth, templates = templates[len(templates)-1], templates[:len(templates)-1]
			} else {
				templates = append(templates, depth)
				depth = 0
			}
		case "form":
			if kind == htmlnode.EndTagToken {
				depth--
			} else {
				if depth > 0 {
					return fmt.Errorf("form: nested form elements are invalid")
				}
				depth++
			}
		}
	}
}
