package timeline

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"slices"
)

func fallback(node, alias content.Node) content.Node {
	if node.IsNullish() {
		return alias
	}
	return node
}

func loadingIcon() content.Node {
	return content.View(icons.Icon("loading", nil, icons.Loading(nil)))
}

func normalizedMode(mode Mode) Mode {
	switch mode {
	case "", Left:
		return Start
	case Right:
		return End
	default:
		return mode
	}
}

func convertItems(items []Item, p Props, prefix, rootPrefix string) []Item {
	result := make([]Item, 0, len(items)+1)
	for index, source := range items {
		source = cloneItem(source)
		item := Item{Key: source.Key, Class: source.Class, Style: source.Style, ClassNames: source.ClassNames, Styles: source.Styles, Attrs: source.Attrs, Events: source.Events}
		if source.Color != "" {
			if slices.Contains([]string{"blue", "red", "green", "gray"}, source.Color) {
				item.Class = templ.Classes(item.Class, prefix+"-item-color-"+source.Color).String()
			} else {
				item.Style = semanticstyles.MergeStyle(map[string]string{"--" + rootPrefix + "-cmp-steps-item-icon-dot-color": source.Color}, item.Style)
			}
		}
		placement := source.Placement
		if placement == "" {
			placement = source.Position
		}
		if placement == "" {
			placement = p.Mode
			if placement == Alternate {
				placement = Start
				if index%2 != 0 {
					placement = End
				}
			}
		}
		item.Class = templ.Classes(item.Class, prefix+"-item-placement-"+string(placement)).String()
		item.Title = fallback(source.Title, source.Label)
		item.Content = fallback(source.Content, source.Children)
		item.Icon = fallback(source.Icon, source.Dot)
		item.status = steps.Finish
		if source.Loading {
			item.status = steps.Process
			if !item.Icon.Truthy() {
				item.Icon = loadingIcon()
			}
		}
		result = append(result, item)
	}
	if p.Pending.Truthy() {
		dot := p.PendingDot
		if dot.IsNullish() {
			dot = loadingIcon()
		}
		result = append(result, Item{Content: p.Pending, Icon: dot, status: steps.Process})
	}
	if p.Reverse {
		slices.Reverse(result)
	}
	return result
}

func stepItems(items []Item) []steps.Item {
	result := make([]steps.Item, len(items))
	for i, item := range items {
		result[i] = steps.Item{Key: item.Key, Title: item.Title, Content: item.Content, Icon: item.Icon, Status: item.status, Class: item.Class, Style: item.Style, ClassNames: item.ClassNames, Styles: item.Styles, Attrs: item.Attrs, Events: item.Events}
	}
	return result
}
