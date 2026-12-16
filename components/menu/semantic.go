package menu

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
)

var parts = []string{"root", "itemTitle", "list", "item", "itemIcon", "itemContent", "popup.root", "subMenu.item", "subMenu.itemTitle", "subMenu.list", "subMenu.itemContent", "subMenu.itemIcon"}

const ownerWeight = 8

func itemPart(index int, part string) string { return "item-" + strconv.Itoa(index) + "-" + part }
func effectiveMode(mode Mode, collapsed bool) Mode {
	if collapsed && (mode == Inline || mode == Vertical) {
		return Vertical
	}
	return mode
}
func semantics(ctx context.Context, p Props, defaults *semantic.Config, items []preparedItem, collapsed bool, override *menucontext.Frame) (protocol.SemanticState, error) {
	inherited, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		inherited, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: semanticProps(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		snapshot, err := cloneProps(p)
		if err != nil {
			return protocol.SemanticState{}, err
		}
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: semanticProps(snapshot)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, inherited, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	state := protocol.SemanticState{Key: "expanded", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, inherited.ClassNames, p.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
	if collapsed {
		state.Key = "collapsed"
	}
	layers := func(part string) []semantic.Style {
		values := []semantic.Style{defaults.Styles[part], inherited.Styles[part]}
		if part == "root" {
			values = append(values, defaults.Style)
		}
		values = append(values, p.Styles[part], local.Styles[part])
		if part == "root" {
			values = append(values, p.Style)
		}
		return values
	}
	ordered := func(part string) protocol.SemanticStyle {
		if override == nil {
			return semanticstyles.OrderedStyle(part, layers(part)...)
		}
		before := []semantic.Style{defaults.Styles[part], inherited.Styles[part]}
		after := []semantic.Style{local.Styles[part]}
		if part == "root" {
			before = append(before, defaults.Style)
			after = append(after, p.Style)
		}
		middle := protocol.SemanticStyle{Part: part}
		for _, style := range override.OrderedStyles {
			if style.Part == part {
				middle = style
				break
			}
		}
		return semanticstyles.MergeOrderedStyles(part, semanticstyles.OrderedStyle(part, before...), middle, semanticstyles.OrderedStyle(part, after...))
	}
	state.Styles = append(state.Styles, ordered("root"))
	for _, item := range items {
		nested := item.Level > 1
		name := func(part string) string {
			if nested {
				return "subMenu." + part
			}
			return part
		}
		root := []semantic.Style{}
		if item.Kind == MenuItem {
			if effectiveMode(p.Mode, collapsed) == Inline {
				side := "padding-left"
				if p.rtl {
					side = "padding-right"
				}
				root = append(root, semantic.Style{side: themeengine.NumberString(float64(item.Level)*p.InlineIndent.Or(24)) + "px"})
			}
		}
		itemStyle := semanticstyles.OrderedStyle(itemPart(item.Index, "root"), root...)
		if item.Kind == MenuItem {
			itemStyle = semanticstyles.MergeOrderedStyles(itemStyle.Part, itemStyle, ordered(name("item")))
		}
		itemStyle = semanticstyles.MergeOrderedStyles(itemStyle.Part, itemStyle, semanticstyles.OrderedStyle(itemStyle.Part, item.Item.Style))
		state.Styles = append(state.Styles, itemStyle)
		title := []semantic.Style{}
		if item.Kind == SubMenu && effectiveMode(p.Mode, collapsed) == Inline {
			side := "padding-left"
			if p.rtl {
				side = "padding-right"
			}
			title = append(title, semantic.Style{side: themeengine.NumberString(float64(item.Level)*p.InlineIndent.Or(24)) + "px"})
		}
		state.Styles = append(state.Styles, semanticstyles.OrderedStyle(itemPart(item.Index, "title"), title...))
		for _, entry := range []struct{ part, public string }{{"content", name("itemContent")}, {"group-title", name("itemTitle")}, {"group-list", name("list")}, {"icon", name("itemIcon")}} {
			alias := entry.public
			if item.Kind == SubMenu && entry.part == "icon" {
				alias = "itemIcon"
			}
			state.ClassNames[itemPart(item.Index, entry.part)] = state.ClassNames[alias]
			state.Styles = append(state.Styles, semanticstyles.MergeOrderedStyles(itemPart(item.Index, entry.part), ordered(alias)))
		}
		if item.Kind == MenuItem {
			state.ClassNames[itemPart(item.Index, "root")] = state.ClassNames[name("item")]
		}
		state.ClassNames[itemPart(item.Index, "popup")] = state.ClassNames["popup.root"]
		state.Styles = append(state.Styles, semanticstyles.MergeOrderedStyles(itemPart(item.Index, "popup"), semanticstyles.OrderedStyle("popup.root", item.Item.PopupStyle), ordered("popup.root")))
	}
	valid := append([]string{}, parts...)
	for _, item := range items {
		for _, part := range []string{"root", "title", "content", "group-title", "group-list", "icon", "popup"} {
			valid = append(valid, itemPart(item.Index, part))
		}
	}
	if err = semanticstyles.Validate([]protocol.SemanticState{state}, valid...); err != nil {
		return state, fmt.Errorf("menu: %w", err)
	}
	return state, nil
}

func semanticProps(p Props) Props { p.Mode = p.declaredMode; return p }
