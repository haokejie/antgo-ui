package steps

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
	for part, style := range styles {
		result[part] = maps.Clone(style)
	}
	return result
}

func cloneItem(p Item) Item {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	return p
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	p.Style = maps.Clone(p.Style)
	p.Items = slices.Clone(p.Items)
	for i := range p.Items {
		p.Items[i] = cloneItem(p.Items[i])
	}
	return p
}
