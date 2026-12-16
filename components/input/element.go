package input

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/autocompleteinput"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

type inputDeclaration struct {
	props        Props
	presentation *autocompleteinput.Override
}

type textAreaDeclaration struct {
	props        TextAreaProps
	presentation *autocompleteinput.Override
}

func New(props Props) templ.Component { return &inputDeclaration{props: cloneProps(props)} }

func TextArea(props TextAreaProps) templ.Component {
	return &textAreaDeclaration{props: cloneTextAreaProps(props)}
}

func (node *inputDeclaration) Render(ctx context.Context, w io.Writer) error {
	if node.presentation != nil {
		ctx = autocompleteinput.With(ctx, node.presentation)
	}
	return renderInput(node.props).Render(ctx, w)
}

func (node *textAreaDeclaration) Render(ctx context.Context, w io.Writer) error {
	if node.presentation != nil {
		ctx = autocompleteinput.With(ctx, node.presentation)
	}
	return renderTextArea(node.props).Render(ctx, w)
}

func cloneAutoComplete(props Props, override autocompleteinput.Override) (Props, *autocompleteinput.Override, error) {
	p := cloneProps(props)
	if p.Ref.id != "" {
		if p.ID != "" && p.ID != p.Ref.id {
			return Props{}, nil, fmt.Errorf("input: ID and Ref disagree")
		}
		p.ID = p.Ref.id
	}
	if p.ID == "" {
		p.ID = override.ID
	}
	if p.Disabled.IsNull() || p.Value.IsNull() || p.DefaultValue.IsNull() {
		return Props{}, nil, fmt.Errorf("autocomplete: custom input declarations cannot be null")
	}
	override.ValueOwned = p.Value.IsSet() || p.Bind.IsSet()
	owned := map[string]bool{}
	for name := range p.Attrs {
		owned[strings.ToLower(name)] = true
	}
	for name, present := range map[string]bool{"disabled": p.Disabled.IsSet(), "readonly": p.ReadOnly, "autofocus": p.AutoFocus, "autocomplete": p.AutoComplete.IsSet(), "placeholder": p.Placeholder != "", "class": p.Class != "", "style": p.Style != nil} {
		if present {
			owned[name] = true
		}
	}
	override.OwnedAttrs = nil
	for name := range owned {
		override.OwnedAttrs = append(override.OwnedAttrs, name)
	}
	slices.Sort(override.OwnedAttrs)
	if !override.ValueOwned {
		// The cloned controlled value takes precedence over defaultValue.
		p.Value = option.Some(override.Value)
	}
	if !p.Disabled.IsSet() {
		p.Disabled = option.Some(override.Disabled)
	}
	p.ReadOnly, p.AutoFocus = p.ReadOnly || override.ReadOnly, p.AutoFocus || override.AutoFocus
	if p.Placeholder == "" {
		p.Placeholder = override.Placeholder
	}
	if p.Class == "" {
		p.Class = override.Class
	}
	if p.Style == nil {
		p.Style = maps.Clone(override.Style)
	}
	attrs := maps.Clone(override.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	for name := range attrs {
		if strings.HasPrefix(strings.ToLower(name), "data-antgo-") || name == "id" || name == "class" || name == "style" {
			return Props{}, nil, fmt.Errorf("autocomplete: parent custom input attribute %q is reserved", name)
		}
	}
	if p.AutoComplete.IsSet() {
		delete(attrs, "autocomplete")
	}
	for name := range p.Attrs {
		if strings.EqualFold(name, "autocomplete") {
			delete(attrs, "autocomplete")
		}
	}
	maps.Copy(attrs, p.Attrs)
	p.Attrs = attrs
	return p, &override, nil
}

func (node *inputDeclaration) AntGoAutoCompleteClone(override autocompleteinput.Override) (templ.Component, error) {
	p, presentation, err := cloneAutoComplete(node.props, override)
	if err != nil {
		return nil, err
	}
	return &inputDeclaration{props: p, presentation: presentation}, nil
}

func (node *textAreaDeclaration) AntGoAutoCompleteClone(override autocompleteinput.Override) (templ.Component, error) {
	p := cloneTextAreaProps(node.props)
	common, presentation, err := cloneAutoComplete(p.common(), override)
	if err != nil {
		return nil, err
	}
	p.ID, p.Class, p.Value, p.DefaultValue = common.ID, common.Class, common.Value, common.DefaultValue
	p.Placeholder = common.Placeholder
	p.Disabled, p.ReadOnly, p.AutoFocus = common.Disabled, common.ReadOnly, common.AutoFocus
	p.Attrs, p.Style = common.Attrs, common.Style
	return &textAreaDeclaration{props: p, presentation: presentation}, nil
}
