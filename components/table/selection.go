package table

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"maps"
	"slices"
)

func choiceNode(id string, choice nativeChoice, kind string) templ.Component {
	attrs := templ.Attributes{}
	class, name := "", ""
	autoFocus := false
	var nativeValue any
	if choice.Control != nil {
		class = choice.Control.ClassName
		attrs = maps.Clone(choice.Control.Attrs)
		for _, state := range []string{"checked", "defaultChecked", "disabled", "indeterminate", "skipGroup"} {
			delete(attrs, state)
		}
		if enabled, ok := attrs["autoFocus"].(bool); ok {
			autoFocus = enabled
			delete(attrs, "autoFocus")
		}
		if v, ok := attrs["value"]; ok {
			nativeValue = v
			delete(attrs, "value")
		}
		if declared, ok := attrs["name"].(string); ok {
			name = declared
			delete(attrs, "name")
		}
	}
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	if _, ok := attrs["aria-label"]; !ok && choice.AriaLabel != "" {
		attrs["aria-label"] = choice.AriaLabel
	}
	if kind == "radio" {
		props := radio.Props{ID: id, Class: class, AutoFocus: autoFocus, Checked: option.Some(choice.Checked), Disabled: option.Some(choice.Disabled), Attrs: attrs}
		if nativeValue != nil {
			props.Value = option.Some(nativeValue)
		}
		if name != "" {
			props.Name = option.Some(name)
		}
		return radio.New(props)
	}
	props := checkbox.Props{ID: id, Class: class, Name: name, AutoFocus: autoFocus, Checked: option.Some(choice.Checked), Disabled: option.Some(choice.Disabled), Indeterminate: choice.Indeterminate, SkipGroup: true, Attrs: attrs}
	if nativeValue != nil {
		props.Value = option.Some(fmt.Sprint(nativeValue))
	}
	return checkbox.New(props)
}

type selectionMenuItem struct {
	key     string
	action  SelectionAction
	text    content.Node
	binding func(context.Context) (*protocol.Binding, error)
}

func selectionHeader(id, prefix, rootClass, container string, locale map[string]any, choice templ.Component, declaration selectionSource, enabled bool) (templ.Component, error) {
	if declaration.tableColumnTitle().Truthy() {
		return choice, nil
	}
	if !enabled {
		return choice, nil
	}
	items, err := declaration.tableSelectionItems()
	if err != nil {
		return nil, err
	}
	menuItems := []menu.Item{}
	for _, item := range items {
		label := item.text
		if item.action != "" {
			name := map[SelectionAction]string{SelectionAll: "selectionAll", SelectionInvert: "selectInvert", SelectionNone: "selectNone"}[item.action]
			text, ok := locale[name].(string)
			if !ok {
				return nil, fmt.Errorf("table: missing Table locale %q", name)
			}
			label = content.Text(text)
		}
		menuItems = append(menuItems, menu.Item{Key: key.String(item.key), Label: label, OnClick: event.Do[menu.Info](event.NewCommand("table.control", id, map[string]any{"action": "selection", "key": item.key}))})
	}
	if items == nil {
		return element.HTML("div")(templ.Attributes{"class": prefix + "-selection"}, choice), nil
	}
	trigger := func(attrs templ.Attributes, _ templ.Component) templ.Component {
		return element.HTML("span")(attrs, icons.Icon("down", nil, icons.Glyph("down", nil)))
	}
	label, ok := locale["selectionMenu"].(string)
	if !ok {
		label = "Selection menu"
	}
	popup := dropdown.New(dropdown.Props{ID: id + "-selection-menu", Trigger: []dropdown.Trigger{dropdown.Click, dropdown.Hover}, TriggerAttrs: templ.Attributes{"role": "button", "tabindex": "0", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": label}, PopupContainer: container, RootClass: templ.Classes(rootClass, prefix+"-css-var").String(), Menu: &menu.Props{ID: id + "-selection-options", Items: menuItems, Selectable: option.Some(false)}, RenderTrigger: trigger})
	extra := element.HTML("div")(templ.Attributes{"class": prefix + "-selection-extra"}, popup)
	return element.HTML("div")(templ.Attributes{"class": prefix + "-selection"}, render.Group(choice, extra)), nil
}

func (s Selection[K]) tableSelectionClone() any {
	s.SelectedRowKeys = cloneList(s.SelectedRowKeys)
	s.DefaultSelectedRowKeys = cloneList(s.DefaultSelectedRowKeys)
	s.TitleCheckboxProps = maps.Clone(s.TitleCheckboxProps)
	switch items := s.Selections.(type) {
	case []SelectionAction:
		s.Selections = slices.Clone(items)
	case []SelectionItem[K]:
		s.Selections = slices.Clone(items)
	}
	return s
}

func (s Selection[K]) tableSelectionItems() ([]selectionMenuItem, error) {
	var items []SelectionItem[K]
	switch value := s.Selections.(type) {
	case nil:
		return nil, nil
	case bool:
		if !value {
			return nil, nil
		}
		items = []SelectionItem[K]{{Action: SelectionAll}, {Action: SelectionInvert}, {Action: SelectionNone}}
	case []SelectionAction:
		items = make([]SelectionItem[K], len(value))
		for i, action := range value {
			items[i].Action = action
		}
	case []SelectionItem[K]:
		items = value
	default:
		return nil, fmt.Errorf("table: Selections requires bool, []SelectionAction or []SelectionItem[K]")
	}
	out := []selectionMenuItem{}
	seen := map[string]bool{}
	for _, item := range items {
		key := item.Key
		if item.Action != "" {
			if item.Action != SelectionAll && item.Action != SelectionInvert && item.Action != SelectionNone {
				return nil, fmt.Errorf("table: invalid selection action")
			}
			if item.Key != "" || item.Text.IsSet() || item.OnSelect.IsSet() {
				return nil, fmt.Errorf("table: builtin selection action cannot override key, text or callback")
			}
			key = string(item.Action)
		}
		if key == "" || seen[key] {
			return nil, fmt.Errorf("table: selection menu requires unique nonempty keys")
		}
		seen[key] = true
		out = append(out, selectionMenuItem{key: key, action: item.Action, text: item.Text, binding: func(ctx context.Context) (*protocol.Binding, error) { return control.Event(ctx, item.OnSelect) }})
	}
	return out, nil
}
