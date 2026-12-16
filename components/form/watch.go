package form

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"io"
)

func watchComponent[R any](props WatchProps[R]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if props.Query.err != nil {
			return props.Query.err
		}
		if props.Query.resolve == nil {
			return fmt.Errorf("form: zero watch query")
		}
		read, err := props.Query.resolve(ctx)
		if err != nil {
			return err
		}
		format := props.Format
		if format == "" {
			format = "text"
		}
		if format != "text" && format != "json" {
			return fmt.Errorf("form: invalid watch format")
		}
		change, err := control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		if change != nil && change.Kind == "validation" {
			return fmt.Errorf("form: watch cannot use a validation endpoint")
		}
		descriptor := protocol.FormWatch{Read: read, Format: format, Preserve: props.Preserve, Placeholder: props.Placeholder, OnChange: change}
		raw, err := protocol.Marshal("FormWatch", descriptor)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, props.ID, "form-watch", key.Value{})
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		scope.Require("form")
		return watchTemplate(id, props.Class, theme, string(raw), props.Placeholder).Render(templ.ClearChildren(control.WithoutField(ctx)), w)
	})
}
