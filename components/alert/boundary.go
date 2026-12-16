package alert

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
)

// BoundaryProps is an explicit Go error state. It does not catch rendering errors,
// panics or asynchronous events. React's componentDidCatch is CSR-only and cannot
// execute in Go SSR; render failures retain the application's normal error path.
type BoundaryProps struct {
	ID                          string
	Error                       error
	Stack                       string
	Title, Message, Description content.Node
}

func ErrorBoundary(p BoundaryProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, nodes := render.Children(ctx, children)
		if p.Error == nil {
			return render.Group(nodes...).Render(ctx, w)
		}
		title := nullish(p.Title, p.Message)
		if title.IsNullish() {
			title = content.Text(p.Error.Error())
		}
		description := p.Description
		if description.IsNullish() {
			description = content.Text(p.Stack)
		}
		pre := element.HTML("pre")(templ.Attributes{"class": "antgo-alert-error-stack"}, contents.Render(description, nil))
		return New(Props{ID: p.ID, Type: Error, Title: title, Description: content.View(pre)}).Render(ctx, w)
	})
}
