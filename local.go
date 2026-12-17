package antgo

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"

	"github.com/a-h/templ"
)

// ShowWhen keeps its children mounted and hides their wrapper while the
// condition is false. Both branches are present in the document.
func ShowWhen(condition state.Condition, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		test, visible, err := control.Condition(ctx, condition)
		if err != nil {
			return err
		}
		if test == nil {
			return fmt.Errorf("antgo: ShowWhen requires a condition")
		}
		ctx, nodes := render.Children(ctx, children)
		return stateView(ctx, w, protocol.StateViewConfig{Show: test}, visible, render.Group(nodes...))
	})
}

// TextBind renders a string as escaped text and subscribes to local changes.
func TextBind(binding state.Binding[string]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw, initial, err := binding.Source(ctx)
		if err != nil {
			return err
		}
		source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = control.ValidateStringBinding(ctx, &source, "antgo.TextBind"); err != nil {
			return err
		}
		return stateView(ctx, w, protocol.StateViewConfig{Text: &source}, true, Text(initial))
	})
}

func stateView(ctx context.Context, w io.Writer, config protocol.StateViewConfig, visible bool, body templ.Component) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	id, err := scope.InstanceID(ctx, "", "stateview", key.Value{})
	if err != nil {
		return err
	}
	data, err := protocol.Marshal("StateViewConfig", config)
	if err != nil {
		return err
	}
	tag, hidden := "div", ""
	if config.Text != nil {
		tag = "span"
	}
	if !visible {
		hidden = " hidden"
	}
	theme, err := render.ThemeID(ctx)
	if err != nil {
		return err
	}
	scope.Require("stateview")
	if _, err = fmt.Fprintf(w, `<%s id="%s" data-antgo-component="stateview" data-antgo-theme="%s" data-antgo-props="%s" data-antgo-reset="false"%s>`, tag, html.EscapeString(id), html.EscapeString(theme), html.EscapeString(string(data)), hidden); err != nil {
		return err
	}
	if err = body.Render(ctx, w); err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, "</%s>", tag)
	return err
}
