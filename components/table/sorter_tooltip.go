package table

import (
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"

	"github.com/a-h/templ"
)

type sorterTip struct {
	Title    string
	Up, Down bool
}

func cloneSorterTooltip(value any) any {
	if options, ok := value.(SorterTooltipOptions); ok {
		options.Props = tooltip.CloneProps(options.Props)
		return options
	}
	return value
}

func prepareSorter(id, prefix, container string, h headerView, tip sorterTip, declaration any) (templ.Component, error) {
	options := SorterTooltipOptions{}
	switch v := declaration.(type) {
	case nil:
	case bool:
		if !v {
			return nil, nil
		}
	case SorterTooltipOptions:
		options = v
	default:
		return nil, fmt.Errorf("table: ShowSorterTooltip requires bool or SorterTooltipOptions")
	}
	if options.Target != "" && options.Target != "full-header" && options.Target != "sorter-icon" {
		return nil, fmt.Errorf("table: invalid sorter tooltip target")
	}
	p := tooltip.CloneProps(options.Props)
	if p.ID != "" || p.Ref.ID() != "" || p.RenderTrigger != nil || p.TriggerID != "" {
		return nil, fmt.Errorf("table: sorter tooltip trigger and identity are owned by Table")
	}
	p.ID = id + "-sort-tip-" + shortKey([]byte(h.Key))
	if p.PopupContainer == "" {
		p.PopupContainer = container
	}
	dynamic := !p.Title.IsSet() && !p.Overlay.IsSet() && !p.BindTitle.IsSet() && p.PrepareTitle == nil
	if dynamic {
		p.Title = content.Text(tip.Title)
	}
	if options.Target == "sorter-icon" {
		body := sorterIcons(prefix, h)
		if h.SortIcon == nil {
			p.TriggerClass = templ.Classes(p.TriggerClass, prefix+"-column-sorter", templ.KV(prefix+"-column-sorter-full", h.ShowUp && h.ShowDown)).String()
		} else {
			body = h.SortIcon
		}
		p.RenderTrigger = func(attrs templ.Attributes, body templ.Component) templ.Component {
			if dynamic {
				attrs["data-antgo-table-sort-tip"] = h.Key
			}
			if h.SortIcon != nil {
				return customSorterIcon(h, attrs)
			}
			return element.HTML("span")(attrs, body)
		}
		return sorterHeader(prefix, h, templ.Attributes{"class": prefix + "-column-sorters " + prefix + "-column-sorters-tooltip-target-sorter", "data-antgo-table-sort": h.Key}, tooltip.New(p, body)), nil
	}
	p.TriggerClass = templ.Classes(p.TriggerClass, prefix+"-column-sorters").String()
	p.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs["data-antgo-table-sort"] = h.Key
		if dynamic {
			attrs["data-antgo-table-sort-tip"] = h.Key
		}
		return sorterHeader(prefix, h, attrs, nil)
	}
	return tooltip.New(p), nil
}
