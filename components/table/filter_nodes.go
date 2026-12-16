package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"strings"

	"github.com/a-h/templ"
)

// 原 FilterDropdown 的有限节点计划只负责选择组件及其 props；实际 DOM、资源与
// 控件状态仍由对应的公共组件生成，不复制其结构或重算筛选条件。
type nativeFilterNode struct {
	Type     string         `json:"type"`
	Props    map[string]any `json:"props"`
	Children any            `json:"children,omitempty"`
}

type filterNodeBuilder struct {
	id                          string
	custom, icon                templ.Component
	menu, empty                 templ.Component
	menuPrepared, emptyPrepared bool
	treeFilterKeys              []any
	labels                      map[string]content.Node
	emptyContent                content.Node
}

func collectFilterLabels(filters []Filter, labels map[string]content.Node) error {
	for _, filter := range filters {
		if filter.Label.IsSet() {
			raw, err := json.Marshal(filter.Value)
			if err != nil {
				return err
			}
			id := string(raw)
			if id[0] == '"' {
				if err := json.Unmarshal(raw, &id); err != nil {
					return err
				}
			}
			if labels[id].IsSet() {
				return fmt.Errorf("table: duplicate rich filter label for %q", id)
			}
			labels[id] = filter.Label
		}
		if err := collectFilterLabels(filter.Children, labels); err != nil {
			return err
		}
	}
	return nil
}

func filterNode(value any) (nativeFilterNode, bool, error) {
	if value == nil {
		return nativeFilterNode{}, false, nil
	}
	object, ok := value.(map[string]any)
	if !ok {
		return nativeFilterNode{}, false, nil
	}
	typ, ok := object["type"].(string)
	if !ok || typ == "" {
		return nativeFilterNode{}, false, fmt.Errorf("table: invalid filter node type")
	}
	props, ok := object["props"].(map[string]any)
	if !ok {
		return nativeFilterNode{}, false, fmt.Errorf("table: invalid filter node props")
	}
	return nativeFilterNode{Type: typ, Props: props, Children: object["children"]}, true, nil
}

func (b *filterNodeBuilder) node(value any, choice *string) (templ.Component, error) {
	if value == nil {
		return templ.NopComponent, nil
	}
	switch value := value.(type) {
	case bool:
		return templ.NopComponent, nil
	case string:
		return contents.Render(content.Text(value), nil), nil
	case float64:
		return contents.Render(content.Number(value), nil), nil
	case []any:
		children := make([]templ.Component, 0, len(value))
		for _, child := range value {
			node, err := b.node(child, choice)
			if err != nil {
				return nil, err
			}
			children = append(children, node)
		}
		return render.Group(children...), nil
	}
	node, ok, err := filterNode(value)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("table: invalid filter node value %T", value)
	}
	p := node.Props
	if node.Type == "span" && choice != nil && len(p) == 0 && b.labels[*choice].IsSet() {
		return element.HTML("span")(nil, contents.Render(b.labels[*choice], nil)), nil
	}
	switch node.Type {
	case "AntgoFilterContent":
		if b.custom == nil {
			return nil, fmt.Errorf("table: filter content source is missing")
		}
		return b.custom, nil
	case "AntgoFilterIcon":
		if b.icon == nil {
			return nil, fmt.Errorf("table: filter icon source is missing")
		}
		return b.icon, nil
	case "Fragment":
		return b.node(node.Children, choice)
	case "OverrideProvider":
		child, err := b.node(node.Children, choice)
		if err != nil {
			return nil, err
		}
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			ctx, frame := menucontext.Consume(ctx)
			if frame != nil {
				frame.Selectable = nil
				ctx = menucontext.With(ctx, *frame)
			}
			return child.Render(ctx, w)
		}), nil
	case "FilterFilled", "SearchOutlined":
		name := "filter"
		if node.Type == "SearchOutlined" {
			name = "search"
		}
		attrs, err := filterNativeAttrs(p)
		if err != nil {
			return nil, err
		}
		return icons.Builtin(name, attrs), nil
	case "Checkbox", "Radio":
		checked, err := filterBool(p, "checked")
		if err != nil {
			return nil, err
		}
		disabled, err := filterBool(p, "disabled")
		if err != nil {
			return nil, err
		}
		class, err := filterString(p, "className")
		if err != nil {
			return nil, err
		}
		attrs := templ.Attributes{}
		id := b.id + "-check-all"
		if choice != nil {
			id = b.id + "-choice-" + shortKey([]byte(*choice))
			attrs["data-table-filter-choice"] = *choice
		}
		child, err := b.node(node.Children, choice)
		if err != nil {
			return nil, err
		}
		if node.Type == "Radio" {
			return radio.New(radio.Props{ID: id, Class: class, Attrs: attrs, Checked: checked, Disabled: disabled, HasLabel: option.Some(node.Children != nil)}, child), nil
		}
		indeterminate, err := filterBool(p, "indeterminate")
		if err != nil {
			return nil, err
		}
		return checkbox.New(checkbox.Props{ID: id, Class: class, Attrs: attrs, SkipGroup: true, Checked: checked, Disabled: disabled, Indeterminate: indeterminate.Or(false)}, child), nil
	case "Button":
		typ, err := filterString(p, "type")
		if err != nil {
			return nil, err
		}
		size, err := filterString(p, "size")
		if err != nil {
			return nil, err
		}
		disabled, err := filterBool(p, "disabled")
		if err != nil {
			return nil, err
		}
		class, err := filterString(p, "className")
		if err != nil {
			return nil, err
		}
		id := b.id + "-confirm"
		if typ == "link" {
			id = b.id + "-reset"
		}
		child, err := b.node(node.Children, nil)
		if err != nil {
			return nil, err
		}
		return button.New(button.Props{ID: id, Class: class, Type: button.Type(typ), Size: button.Size(size), Disabled: disabled}, child), nil
	case "Input":
		value, err := filterString(p, "value")
		if err != nil {
			return nil, err
		}
		placeholder, err := filterString(p, "placeholder")
		if err != nil {
			return nil, err
		}
		class, err := filterString(p, "className")
		if err != nil {
			return nil, err
		}
		prefix, err := b.node(p["prefix"], nil)
		if err != nil {
			return nil, err
		}
		attrs := templ.Attributes{}
		if size, exists := p["htmlSize"]; exists {
			attrs["size"] = size
		}
		return input.New(input.Props{ID: b.id + "-search", Class: class, Placeholder: placeholder, Value: option.Some(value), Prefix: content.View(prefix), Attrs: attrs}), nil
	case "Menu":
		if b.menuPrepared {
			return b.menu, nil
		}
		items, err := b.menuItems(p["items"])
		if err != nil {
			return nil, err
		}
		class, err := filterString(p, "className")
		if err != nil {
			return nil, err
		}
		prefix, err := filterString(p, "prefixCls")
		if err != nil {
			return nil, err
		}
		multiple, err := filterBool(p, "multiple")
		if err != nil {
			return nil, err
		}
		selectable, err := filterBool(p, "selectable")
		if err != nil {
			return nil, err
		}
		selected, err := filterStringKeys(p["selectedKeys"])
		if err != nil {
			return nil, err
		}
		open, err := filterStringKeys(p["openKeys"])
		if err != nil {
			return nil, err
		}
		return menu.New(menu.Props{ID: b.id + "-menu", Class: class, PrefixCls: prefix, Items: items, Multiple: multiple.Or(false), Selectable: selectable, SelectedKeys: option.Some(selected), OpenKeys: option.Some(open)}), nil
	case "Tree":
		data, err := b.treeNodes(p["treeData"])
		if err != nil {
			return nil, err
		}
		class, err := filterString(p, "className")
		if err != nil {
			return nil, err
		}
		checked, err := filterStringKeys(p["checkedKeys"])
		if err != nil {
			return nil, err
		}
		selected, err := filterStringKeys(p["selectedKeys"])
		if err != nil {
			return nil, err
		}
		boolean := map[string]option.Value[bool]{}
		for _, name := range []string{"checkable", "selectable", "blockNode", "multiple", "checkStrictly", "showIcon", "autoExpandParent", "defaultExpandAll"} {
			value, err := filterBool(p, name)
			if err != nil {
				return nil, err
			}
			boolean[name] = value
		}
		props := tree.Props[string]{ID: b.id + "-tree", Class: class, TreeData: data, CheckedKeys: checked, SelectedKeys: option.Some(selected), Checkable: boolean["checkable"].Or(false), Selectable: boolean["selectable"], BlockNode: boolean["blockNode"], Multiple: boolean["multiple"].Or(false), CheckStrictly: boolean["checkStrictly"].Or(false), ShowIcon: boolean["showIcon"], AutoExpandParent: boolean["autoExpandParent"].Or(false), DefaultExpandAll: boolean["defaultExpandAll"].Or(false)}
		return filterTreeParent(props, p, b.treeFilterKeys), nil
	case "Empty":
		if b.emptyPrepared {
			return b.empty, nil
		}
		if b.emptyContent.IsSet() {
			return contents.Render(b.emptyContent, nil), nil
		}
		if p["image"] != "__empty_simple" {
			return nil, fmt.Errorf("table: unknown original Empty image")
		}
		description, err := b.content(p["description"])
		if err != nil {
			return nil, err
		}
		style, err := filterStyle(p["style"])
		if err != nil {
			return nil, err
		}
		styles := semantic.Styles{}
		if raw, exists := p["styles"]; exists {
			slots, ok := raw.(map[string]any)
			if !ok {
				return nil, fmt.Errorf("table: invalid Empty styles")
			}
			for name, value := range slots {
				styles[name], err = filterStyle(value)
				if err != nil {
					return nil, err
				}
			}
		}
		return empty.New(empty.Props{ID: b.id + "-empty", Image: empty.PresentedImageSimple(), Description: description, Style: style, Styles: styles}), nil
	default:
		if node.Type != "div" && node.Type != "span" {
			return nil, fmt.Errorf("table: unsupported original filter node %q", node.Type)
		}
		attrs, err := filterNativeAttrs(p)
		if err != nil {
			return nil, err
		}
		child, err := b.node(node.Children, choice)
		if err != nil {
			return nil, err
		}
		style, err := filterStyle(p["style"])
		if err != nil {
			return nil, err
		}
		if len(style) != 0 {
			delete(attrs, "style")
			class, _ := attrs["class"].(string)
			delete(attrs, "class")
			return element.New(node.Type, element.Props{Class: class, Attrs: attrs, Style: style}, child), nil
		}
		return element.HTML(node.Type)(attrs, child), nil
	}
}

func (b *filterNodeBuilder) content(value any) (content.Node, error) {
	switch value := value.(type) {
	case nil:
		return content.Null(), nil
	case string:
		return content.Text(value), nil
	case bool:
		return content.Bool(value), nil
	case float64:
		return content.Number(value), nil
	}
	node, err := b.node(value, nil)
	return content.View(node), err
}

func (b *filterNodeBuilder) menuItems(value any) ([]menu.Item, error) {
	values, ok := value.([]any)
	if !ok {
		return nil, fmt.Errorf("table: invalid filter Menu.items")
	}
	items := make([]menu.Item, 0, len(values))
	for _, value := range values {
		if value == nil {
			continue
		}
		item, ok := value.(map[string]any)
		if !ok {
			return nil, fmt.Errorf("table: invalid filter Menu item")
		}
		id, err := filterKeyText(item["key"])
		if err != nil {
			return nil, err
		}
		label, err := b.node(item["label"], &id)
		if err != nil {
			return nil, err
		}
		out := menu.Item{Type: menu.MenuItem, Key: key.String(id), Label: content.View(label)}
		if children, exists := item["children"]; exists {
			out.Type = menu.SubMenu
			if label := b.labels[id]; label.IsSet() {
				out.Label = label
			}
			out.Children, err = b.menuItems(children)
			if err != nil {
				return nil, err
			}
		}
		if class, exists := item["popupClassName"]; exists {
			out.PopupClass, ok = class.(string)
			if !ok {
				return nil, fmt.Errorf("table: invalid Menu popup class")
			}
		}
		items = append(items, out)
	}
	return items, nil
}

func (b *filterNodeBuilder) treeNodes(value any) ([]tree.Node, error) {
	values, ok := value.([]any)
	if !ok {
		return nil, fmt.Errorf("table: invalid filter Tree data")
	}
	out := make([]tree.Node, len(values))
	for i, value := range values {
		node, ok := value.(map[string]any)
		if !ok {
			return nil, fmt.Errorf("table: invalid filter Tree node")
		}
		id, err := filterKeyText(node["key"])
		if err != nil {
			return nil, err
		}
		title, err := b.node(node["title"], nil)
		if err != nil {
			return nil, err
		}
		out[i] = tree.Node{Key: id, Title: content.View(title)}
		if label := b.labels[id]; label.IsSet() {
			out[i].Title = label
		}
		if children, exists := node["children"]; exists {
			out[i].Children, err = b.treeNodes(children)
			if err != nil {
				return nil, err
			}
		}
	}
	return out, nil
}

func filterKeyText(value any) (string, error) {
	switch value := value.(type) {
	case string:
		return value, nil
	case float64:
		raw, err := primitiveKey(value)
		return string(raw), err
	}
	return "", fmt.Errorf("table: invalid filter key %T", value)
}
func filterStringKeys(value any) ([]string, error) {
	if value == nil {
		return []string{}, nil
	}
	values, ok := value.([]any)
	if !ok {
		return nil, fmt.Errorf("table: invalid original filter keys")
	}
	out := []string{}
	// 原 filter item 的 key 是 String(value)；非字符串选中值不会命中这些 key。
	for _, value := range values {
		if value, ok := value.(string); ok {
			out = append(out, value)
		}
	}
	return out, nil
}
func filterBool(props map[string]any, name string) (option.Value[bool], error) {
	value, exists := props[name]
	if !exists {
		return option.Value[bool]{}, nil
	}
	flag, ok := value.(bool)
	if !ok {
		return option.Value[bool]{}, fmt.Errorf("table: filter %s must be boolean", name)
	}
	return option.Some(flag), nil
}
func filterString(props map[string]any, name string) (string, error) {
	value, exists := props[name]
	if !exists {
		return "", nil
	}
	text, ok := value.(string)
	if !ok {
		return "", fmt.Errorf("table: filter %s must be string", name)
	}
	return text, nil
}
func filterStyle(value any) (semantic.Style, error) {
	if value == nil {
		return nil, nil
	}
	style, ok := value.(map[string]any)
	if !ok {
		return nil, fmt.Errorf("table: invalid filter style")
	}
	out := semantic.Style{}
	for name, value := range style {
		if zero, ok := value.(float64); ok && zero == 0 {
			out[name] = "0"
			continue
		}
		text, present, err := semanticstyles.Scalar(value, "px")
		if err != nil {
			return nil, err
		}
		if present {
			out[name] = text
		}
	}
	return out, nil
}
func filterNativeAttrs(props map[string]any) (templ.Attributes, error) {
	attrs := templ.Attributes{}
	for name, value := range props {
		if name == "style" || name == "children" {
			continue
		}
		if strings.HasPrefix(name, "on") {
			return nil, fmt.Errorf("table: filter node contains a function prop")
		}
		switch name {
		case "className":
			name = "class"
		case "tabIndex":
			name = "tabindex"
		}
		switch value.(type) {
		case nil, bool, string, float64:
			attrs[name] = value
		default:
			return nil, fmt.Errorf("table: filter attribute %s must be scalar", name)
		}
	}
	return render.NativeAttributes(attrs)
}
