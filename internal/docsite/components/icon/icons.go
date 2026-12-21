package icondemo

import (
	"maps"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/icons"
)

type iconEntry struct {
	Name, Style, Tags string
}

type iconGroup struct {
	Title string
	Icons []iconEntry
}

// Keep the upstream ordering within a family even when a style is absent.
func iconGroups() []iconGroup {
	styles := []string{"Outlined", "Filled", "TwoTone"}
	remaining := map[string]bool{}
	for _, name := range icons.Names() {
		for _, style := range styles {
			if base, ok := strings.CutSuffix(name, style); ok {
				remaining[base] = true
				break
			}
		}
	}
	var groups []iconGroup
	add := func(title string, names []string) {
		group := iconGroup{Title: title}
		for _, base := range names {
			if !remaining[base] {
				continue
			}
			for _, style := range styles {
				if _, ok := icons.Lookup(base + style); ok {
					group.Icons = append(group.Icons, iconEntry{base + style, style, iconKeywords[base]})
				}
			}
			delete(remaining, base)
		}
		groups = append(groups, group)
	}
	for _, category := range iconCategories {
		add(category.title, strings.Fields(category.names))
	}
	add("网站通用图标", slices.Sorted(maps.Keys(remaining)))
	return groups
}
