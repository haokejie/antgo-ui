package modal

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

func renderNode(id, role string, n content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(n, nil).Render(context.WithValue(ctx, roleKey{}, contentContext{id, role}), w)
	})
}
func raw(text string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, text); return err })
}
func once(name string, c templ.Component) content.Node {
	adopted := false
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if adopted {
			return fmt.Errorf("modal: %s may only be adopted once", name)
		}
		adopted = true
		return c.Render(ctx, w)
	}))
}
func footer(ctx context.Context, p Props, id string) (templ.Component, bool, error) {
	if p.Loading || p.Footer.Kind() == "null" {
		return templ.NopComponent, false, nil
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return nil, false, err
	}
	okText, cancelText := p.OkText, p.CancelText
	if !okText.IsSet() {
		v, err := settings.Locale.Text("Modal", "okText")
		if err != nil {
			return nil, false, err
		}
		okText = content.Text(v)
	}
	if !cancelText.IsSet() {
		v, err := settings.Locale.Text("Modal", "cancelText")
		if err != nil {
			return nil, false, err
		}
		cancelText = content.Text(v)
	}
	sequence := map[string]int{}
	makeButton := func(action string) templ.Component {
		sequence[action]++
		props := button.Props{}
		text := cancelText
		if action == "ok" {
			text = okText
			props.Type = p.OkType
			if props.Type == "" {
				props.Type = button.Primary
			}
			if props.Type == "danger" {
				props.Type = button.Default
				props.Danger = true
			}
			props.Loading.Active = p.ConfirmLoading
			if p.OkButtonProps != nil {
				v := cloneButton(p.OkButtonProps)
				v.Danger = v.Danger || props.Danger
				if v.Type == "" {
					v.Type = props.Type
				}
				if !v.Loading.Active && v.Loading.Delay == 0 && v.Loading.Icon == nil {
					v.Loading = props.Loading
				}
				props = *v
			}
			if p.OkButtonLoading != nil {
				props.Loading = *p.OkButtonLoading
			}
		} else {
			if p.CancelButtonProps != nil {
				props = *cloneButton(p.CancelButtonProps)
			}
			if p.CancelButtonLoading != nil {
				props.Loading = *p.CancelButtonLoading
			}
		}
		if props.ID == "" {
			props.ID = fmt.Sprintf("%s-%s-%d", id, action, sequence[action])
		}
		component := button.New(props, renderNode(id, action+"Text", text))
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return component.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", TransientLoading: p.methodParent != nil && ((action == "ok" && !p.methodParent.okLoadingOverride) || (action == "cancel" && !p.methodParent.cancelLoadingOverride)), Attributes: templ.Attributes{"data-antgo-modal-action": action, "data-antgo-modal-owner": id}}), w)
		})
	}
	ok, cancel := func() templ.Component { return makeButton("ok") }, func() templ.Component { return makeButton("cancel") }
	origin := once("footer Origin", templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := cancel().Render(ctx, w); err != nil {
			return err
		}
		return ok().Render(ctx, w)
	}))
	node := p.Footer
	if p.FooterRender != nil {
		if p.Footer.IsSet() {
			return nil, false, fmt.Errorf("modal: Footer and FooterRender are exclusive")
		}
		node = p.FooterRender(FooterRenderInfo{Origin: origin, OkBtn: ok, CancelBtn: cancel})
	} else if !node.IsSet() {
		node = origin
	}
	if err = node.Validate(); err != nil {
		return nil, false, err
	}
	return config.Provider(config.Props{ID: id + "-footer-scope", ComponentDisabled: option.Some(false)}, renderNode(id, "footer", node)), true, nil
}

func panelContent(v view, panel templ.Component) templ.Component {
	if v.Rendered {
		return modalRenderTemplate(v, panel)
	}
	return panel
}
func containerContent(v view) templ.Component {
	nodes := []templ.Component{}
	if v.Closable {
		nodes = append(nodes, closeTemplate(v))
	}
	if v.HasTitle {
		nodes = append(nodes, headerTemplate(v))
	}
	nodes = append(nodes, bodyTemplate(v))
	if v.HasFooter {
		nodes = append(nodes, footerTemplate(v))
	}
	return render.Group(nodes...)
}
