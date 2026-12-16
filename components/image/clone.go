package image

import (
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

func clonePreview(p Preview) Preview {
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	return p
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.WrapperStyle = maps.Clone(p.WrapperStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	if v, ok := p.Preview.(Preview); ok {
		p.Preview = clonePreview(v)
	}
	return p
}
func cloneGroup(p GroupProps) GroupProps {
	p.Items = slices.Clone(p.Items)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = cloneStyles(p.Styles)
	if v, ok := p.Preview.(GroupPreview); ok {
		v.Preview = clonePreview(v.Preview)
		p.Preview = v
	}
	return p
}

func cloneStyles(v semantic.Styles) semantic.Styles {
	if v == nil {
		return nil
	}
	out := semantic.Styles{}
	for k, s := range v {
		out[k] = maps.Clone(s)
	}
	return out
}
