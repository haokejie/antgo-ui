package tour

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

func prepareActions(ctx context.Context, owner, prefix string, index, total int, primary bool, s Step, language locale.Locale) (templ.Component, error) {
	buttons := []templ.Component{}
	for _, name := range []string{"prev", "next"} {
		if name == "prev" && index == 0 {
			continue
		}
		options := s.NextButton
		label := "Next"
		if index == total-1 {
			label = "Finish"
		}
		if name == "prev" {
			options = s.PrevButton
			label = "Previous"
		}
		p := options.Props
		if p.Size == "" {
			p.Size = button.Small
		}
		if p.Type == "" {
			if name == "next" && !primary {
				p.Type = button.Primary
			} else {
				p.Type = button.Default
			}
		}
		if name == "prev" && primary {
			p.Ghost = true
		}
		p.Class = templ.Classes(prefix+"-"+name+"-btn", p.Class).String()
		child := options.Children
		if child.IsNullish() {
			text, e := language.Text("Tour", label)
			if e != nil {
				return nil, e
			}
			child = content.Text(text)
		}
		p.HasContent = option.Some(child.Renderable())
		frame := buttonfamily.Frame{Component: "button", Attributes: templ.Attributes{"data-antgo-tour-action": name, "data-antgo-tour-action-owner": owner}}
		node := button.New(p, contents.Render(child, nil))
		buttons = append(buttons, withButtonFrame(frame, node))
	}
	return render.Group(buttons...), nil
}

func withButtonFrame(frame buttonfamily.Frame, node templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return node.Render(buttonfamily.With(control.WithoutField(ctx), frame), w)
	})
}
