package form

import (
	"context"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"io"

	"github.com/a-h/templ"
)

func formGridPart(attrs templ.Attributes, node templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return node.Render(gridcontext.WithRootAttributes(ctx, attrs), w)
	})
}

func (view itemView) row() templ.Component {
	children := []templ.Component{}
	if view.Label != "" || view.LabelNode != nil {
		if !view.explicitFor && view.Control == "" {
			view.omitFor = true
		}
		children = append(children, formGridPart(templ.Attributes{"data-antgo-part": "form-label"}, grid.Col(view.labelCol, itemLabelTemplate(view))))
	}
	children = append(children, formGridPart(templ.Attributes{"data-antgo-part": "form-control", "data-antgo-form-control-owner": view.FormID}, grid.Col(view.wrapperCol, itemControlTemplate(view))))
	return formGridPart(templ.Attributes{"data-antgo-form-row-owner": view.FormID}, grid.Row(grid.RowProps{ID: view.ID + "-row", Class: view.Prefix + "-item-row"}, children...))
}

func (view itemView) classes() string {
	return templ.Classes(view.Style.Key, view.userClasses()).String()
}

func (view itemView) userClasses() string {
	return templ.Classes(view.Prefix+"-item", view.Class, view.RootClass, view.Style.Hash, view.Prefix+"-css-var", view.Prefix+"-item-"+view.Layout,
		templ.KV(view.Prefix+"-item-hidden", view.Hidden), templ.KV(view.Prefix+"-item-has-feedback", view.HasFeedback && view.InitialStatus != ""),
		templ.KV(view.Prefix+"-item-has-success", view.InitialStatus == "success"), templ.KV(view.Prefix+"-item-has-warning", view.InitialStatus == "warning"),
		templ.KV(view.Prefix+"-item-has-error", view.InitialStatus == "error"), templ.KV(view.Prefix+"-item-is-validating", view.InitialStatus == "validating")).String()
}
