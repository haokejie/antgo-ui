package timeline

import (
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

func cloneStyles(styles semantic.Styles) semantic.Styles {
	if styles == nil {
		return nil
	}
	result := make(semantic.Styles, len(styles))
	for name, style := range styles {
		result[name] = maps.Clone(style)
	}
	return result
}

func cloneItem(item Item) Item {
	item.Style = maps.Clone(item.Style)
	item.Styles = cloneStyles(item.Styles)
	item.ClassNames = maps.Clone(item.ClassNames)
	item.Attrs = maps.Clone(item.Attrs)
	item.Events = slices.Clone(item.Events)
	return item
}

func cloneProps(p Props) Props {
	p.Items = slices.Clone(p.Items)
	for i := range p.Items {
		p.Items[i] = cloneItem(p.Items[i])
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	return p
}
