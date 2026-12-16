package progress

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"maps"
)

func tinyTooltip(v view, title content.Node) templ.Component {
	return tooltip.New(tooltip.Props{ID: v.ID + "-tooltip", Title: title, TriggerClass: v.bodyClasses(), RenderTrigger: func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs = maps.Clone(attrs)
		if class, ok := attrs["class"].(string); ok {
			v.BodyExtra = class
		}
		delete(attrs, "class")
		return bodyTemplate(v, attrs)
	}})
}
