package button

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/searchcontrol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"

	"github.com/a-h/templ"
)

type element struct {
	props        Props
	children     []templ.Component
	presentation *searchcontrol.Override
}
type presentationKey struct{}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.Events = slices.Clone(p.Events)
	if p.Styles != nil {
		styles := make(semantic.Styles, len(p.Styles))
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	return p
}

// New returns an immutable Button declaration. Search can clone this declaration
// and preserve its own children, events and semantics without parsing HTML.
func New(props Props, children ...templ.Component) templ.Component {
	return &element{props: cloneProps(props), children: slices.Clone(children)}
}
func (node *element) Render(ctx context.Context, w io.Writer) error {
	if node.presentation != nil {
		ctx = context.WithValue(ctx, presentationKey{}, node.presentation)
	}
	return renderButton(node.props, node.children...).Render(ctx, w)
}
func (node *element) AntGoSearchClone(override searchcontrol.Override) (searchcontrol.Clone, bool, error) {
	p := cloneProps(node.props)
	if p.Disabled.IsNull() {
		return searchcontrol.Clone{}, true, fmt.Errorf("button: disabled cannot be null")
	}
	override.RawID = node.props.ID
	// React replaces the child key with enterButton. The Go identity is scoped
	// by this Search's actual clone ID rather than the original element key.
	p.Key = key.Value{}
	if p.ID == "" {
		p.ID = override.ID
	}
	p.Size = Size(override.Size)
	p.Disabled = option.Some(override.Disabled || p.Disabled.Or(false))
	p.DisabledWhen = searchcontrol.Condition(override.DisabledWhen, p.DisabledWhen)
	if override.Loading {
		// JavaScript's `Search.loading || original.loading` replaces the complete
		// original object when Search.loading is true, including delay and icon.
		p.Loading = LoadingConfig{Active: true}
	}
	override.Variants = slices.Clone(override.Variants)
	return searchcontrol.Clone{Component: &element{props: p, children: slices.Clone(node.children), presentation: &override}, ID: p.ID, Kind: "antd"}, true, nil
}
