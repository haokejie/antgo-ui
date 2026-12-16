package form

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/inputeval"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

// CustomControlProps connects one native input, textarea or select to a named
// Item. Tag defaults to input. GetValueFromEvent receives {type, value, checked,
// values}. Values contains the selected values of a multiple select.
type CustomControlProps struct {
	ID                               string
	Tag                              string
	Attrs                            templ.Attributes
	Render                           element.Renderer
	Options                          []ControlOption
	Multiple                         bool
	ValuePropName                    string
	Trigger                          string
	GetValueFromEvent, GetValueProps expr.Expression
}

type ControlOption struct {
	Value, Label string
	Disabled     bool
}

func CustomControl[T any](p CustomControlProps) templ.Component {
	p.Attrs = maps.Clone(p.Attrs)
	p.Options = slices.Clone(p.Options)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := render.Attributes(p.Attrs, "id", "value", "checked", "multiple"); err != nil {
			return err
		}
		tag := p.Tag
		if tag == "" {
			tag = "input"
		}
		switch tag {
		case "input", "textarea", "select":
		default:
			return fmt.Errorf("form: invalid custom control tag %q", tag)
		}
		if tag != "select" && (p.Options != nil || p.Multiple) {
			return fmt.Errorf("form: Options and Multiple require select")
		}
		id, err := control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		c, err := codec.For[T]()
		if err != nil {
			return err
		}
		initial, _, err := control.ClaimField(ctx, c)
		if err != nil {
			return err
		}
		valueProp, trigger := p.ValuePropName, p.Trigger
		if valueProp == "" {
			valueProp = "value"
		}
		if trigger == "" {
			trigger = "input"
			if tag == "select" {
				trigger = "change"
			}
		}
		fromEvent, err := expressionWire(p.GetValueFromEvent, false)
		if err != nil {
			return err
		}
		valueProps, err := expressionWire(p.GetValueProps, false)
		if err != nil {
			return err
		}
		adapter := protocol.FormControlAdapter{Tag: &tag, ValueProp: valueProp, Trigger: trigger, ValueProps: valueProps, FromEvent: fromEvent}
		if p.Multiple {
			adapter.Multiple = new(true)
		}
		wire, err := protocol.Marshal("FormControlAdapter", adapter)
		if err != nil {
			return err
		}
		attributes, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attributes == nil {
			attributes = make(templ.Attributes)
		}
		maps.Copy(attributes, control.FieldAttrs(ctx, attributes))
		maps.Copy(attributes, control.FieldRoot(ctx))
		attributes["id"] = id
		attributes["data-antgo-form-control-adapter"] = string(wire)
		props, err := inputeval.FormControl(ctx, adapter, c, initial)
		if err != nil {
			return err
		}
		children, err := controlBody(p, tag, props, attributes)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if err := scope.ClaimID(id); err != nil {
			return err
		}
		factory := p.Render
		if factory == nil {
			switch tag {
			case "textarea":
				factory = customTextarea
			case "select":
				factory = customSelect
			default:
				factory = element.HTML("input")
			}
		}
		if tag == "input" && attributes["type"] == "file" {
			return fmt.Errorf("form: custom control requires a writable input")
		}
		return contents.NativeSlot("form.CustomControl", "div", []string{tag}, factory, attributes, children).Render(control.WithoutField(ctx), w)
	})
}

func controlBody(p CustomControlProps, tag string, props map[string]any, attrs templ.Attributes) (templ.Component, error) {
	switch tag {
	case "input":
		maps.Copy(attrs, props)
		return nil, nil
	case "textarea":
		text, _ := props["value"].(string)
		if strings.HasPrefix(text, "\n") {
			text = "\n" + text
		}
		return templ.Raw(templ.EscapeString(text)), nil
	}
	if p.Multiple {
		attrs["multiple"] = true
	}
	selected := map[string]bool{}
	switch value := props["value"].(type) {
	case string:
		selected[value] = true
	case []any:
		for _, item := range value {
			text, ok := item.(string)
			if !ok {
				return nil, fmt.Errorf("form: invalid normalized select option")
			}
			selected[text] = true
		}
	case nil:
	default:
		return nil, fmt.Errorf("form: invalid normalized select value")
	}
	options := make([]templ.Component, 0, len(p.Options)+1)
	seen := map[string]bool{}
	matched := false
	for _, choice := range p.Options {
		if seen[choice.Value] {
			return nil, fmt.Errorf("form: duplicate select option %q", choice.Value)
		}
		seen[choice.Value] = true
		chosen := selected[choice.Value]
		matched = matched || chosen
		options = append(options, customOption(templ.Attributes{"value": choice.Value, "disabled": choice.Disabled, "selected": chosen}, choice.Label))
	}
	if !p.Multiple && !matched {
		placeholder := customOption(templ.Attributes{"value": "", "hidden": true, "disabled": true, "selected": true}, "")
		options = append([]templ.Component{placeholder}, options...)
	}
	return render.Group(options...), nil
}
