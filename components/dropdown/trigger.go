package dropdown

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"

	"github.com/a-h/templ"
)

// ButtonTrigger将Dropdown属性交给现有Button；Button保留自己的控制器、内容和语义。
func ButtonTrigger(props button.Props) element.Renderer {
	p := props
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.Events = slices.Clone(p.Events)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return func(attrs templ.Attributes, children templ.Component) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			current := p
			id, ok := attrs["id"].(string)
			if !ok || id == "" {
				return fmt.Errorf("dropdown: missing forwarded trigger identity")
			}
			if current.ID != "" && current.ID != id {
				return fmt.Errorf("dropdown: Button trigger ID must use the Dropdown identity")
			}
			current.ID = id
			current.Class = templ.Classes(attrs["class"], current.Class).String()
			if !current.Disabled.IsSet() {
				if disabled, ok := attrs["disabled"].(bool); ok {
					current.Disabled = option.Some(disabled)
				}
			}
			forward := maps.Clone(attrs)
			delete(forward, "id")
			delete(forward, "class")
			delete(forward, "disabled")
			delete(forward, "data-antgo-reset")
			forward["data-antgo-dropdown-trigger-baseclass"] = templ.Classes(attrs["data-antgo-dropdown-trigger-baseclass"], p.Class).String()
			return button.New(current, children).Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", Attributes: forward}), w)
		})
	}
}
