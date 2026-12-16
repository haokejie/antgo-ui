package anchor

import (
	"context"
	"io"
	"reflect"
	"slices"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Link is the legacy child form and can also render outside an Anchor. Outside
// an Anchor it updates history, as native Anchor.Link does, without scroll state.
func Link(props LinkProps, children ...templ.Component) templ.Component {
	validationErr := validateHref(props.Href)
	if validationErr == nil {
		validationErr = newDeclarationValidator().title(props.Title, 0)
	}
	var frozen LinkProps
	var nodes []templ.Component
	if validationErr == nil {
		frozen, nodes = cloneLink(props), slices.Clone(children)
	}
	return templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
		if validationErr != nil {
			return validationErr
		}
		p := cloneLink(frozen)
		ctx, body := render.Children(ctx, nodes)
		offset, err := numeric("Link.TargetOffset", p.TargetOffset)
		if err != nil {
			return err
		}
		component, titleValue, titleAttribute, err := title(p.Title)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "anchor", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "anchorlink", p.Key)
		if err != nil {
			return err
		}
		if err = scope.ClaimID(id + "-title"); err != nil {
			return err
		}
		frame := anchorcontext.Current(ctx)
		var owner *string
		classes, titleClasses := []string{prefix + "-link", p.Class}, []string{prefix + "-link-title"}
		direction := "vertical"
		if frame != nil {
			owner = &frame.Owner
			direction = frame.Direction
			classes = append(classes, frame.Semantics.ClassNames["item"])
			titleClasses = append(titleClasses, frame.Semantics.ClassNames["itemTitle"])
		}
		warnings := []protocol.DevWarning{}
		if direction == "horizontal" {
			for _, child := range body {
				if child != nil {
					v := reflect.ValueOf(child)
					if v.Kind() != reflect.Func || v.Pointer() != reflect.ValueOf(templ.NopComponent).Pointer() {
						warnings = append(warnings, devwarning.Add(ctx, "Anchor.Link", "usage", "`Anchor.Link children` is not supported when `Anchor` direction is horizontal.", false)...)
						break
					}
				}
			}
			body = nil
		}
		wire := protocol.AnchorLinkConfig{Owner: owner, Prefix: prefix, Href: p.Href, Title: titleValue, TargetOffset: offset, Replace: p.Replace.Or(false), Warnings: warnings}
		encoded, err := protocol.Marshal("AnchorLinkConfig", wire)
		if err != nil {
			return err
		}
		attrs := templ.Attributes{"id": id, "class": templ.Classes(classes).String(), "data-antgo-component": "anchor", "data-antgo-theme": theme, "data-antgo-anchor-kind": "link", "data-antgo-state-key": render.StateKey(p.ID, p.Key), "data-antgo-props": string(encoded), "data-antgo-reset": "false"}
		titleAttrs := templ.Attributes{"id": id + "-title", "class": templ.Classes(titleClasses).String(), "href": p.Href, "data-antgo-reset": "false"}
		if p.Target != "" {
			titleAttrs["target"] = p.Target
		}
		if titleAttribute != nil {
			titleAttrs["title"] = *titleAttribute
		}
		if owner != nil {
			attrs["data-antgo-anchor-owner"] = *owner
			attrs["data-antgo-semantic-part"] = "item"
			attrs["data-antgo-semantic-part-owner"] = *owner
			titleAttrs["data-antgo-semantic-part"] = "itemTitle"
			titleAttrs["data-antgo-semantic-part-owner"] = *owner
		}
		scope.Require("anchor")
		return tag(ctx, out, "div", attrs, templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
			if err := tag(ctx, out, "a", titleAttrs, component); err != nil {
				return err
			}
			return render.Group(body...).Render(ctx, out)
		}))
	})
}
