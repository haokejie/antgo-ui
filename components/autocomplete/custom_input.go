package autocomplete

import (
	"context"
	"fmt"
	"io"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/autocompleteinput"
)

// WrapInput lets a custom Go view place the actual Input or TextArea within
// its own layout. The view must render the supplied control exactly once.
// AutoComplete forwards its value, focus and accessibility props to that control.
func WrapInput(control templ.Component, wrap func(templ.Component) templ.Component) templ.Component {
	return wrappedInput{control: control, wrap: wrap}
}

type wrappedInput struct {
	control templ.Component
	wrap    func(templ.Component) templ.Component
}

func (input wrappedInput) content(control templ.Component) (templ.Component, error) {
	if control == nil || input.wrap == nil {
		return nil, fmt.Errorf("autocomplete: WrapInput requires a control and a wrapper")
	}
	node := input.wrap(control)
	if node == nil {
		return nil, fmt.Errorf("autocomplete: WrapInput returned a nil wrapper")
	}
	return node, nil
}

func (input wrappedInput) Render(ctx context.Context, w io.Writer) error {
	node, err := input.content(input.control)
	if err != nil {
		return err
	}
	return node.Render(ctx, w)
}

func (input wrappedInput) AntGoAutoCompleteClone(override autocompleteinput.Override) (templ.Component, error) {
	clone, err := autocompleteinput.Clone(input.control, override)
	if err != nil {
		return nil, err
	}
	return input.content(clone)
}
