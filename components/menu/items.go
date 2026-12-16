package menu

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
	"strconv"
)

type preparedItem struct {
	Item                 Item
	Key                  string
	Original             protocol.ComputedValue
	Kind                 Kind
	Index, Parent, Level int
	Children             []int
	Path                 []string
	Data                 protocol.ComputedValue
}

func stringValue(text string) protocol.ComputedValue {
	raw, _ := json.Marshal(text)
	return protocol.ComputedValue{Kind: "string", Scalar: raw}
}
func boolValue(value bool) protocol.ComputedValue {
	raw, _ := json.Marshal(value)
	return protocol.ComputedValue{Kind: "boolean", Scalar: raw}
}
func numberValue(value float64) protocol.ComputedValue {
	text := themeengine.NumberString(value)
	if value == 0 && math.Signbit(value) {
		text = "-0"
	}
	return protocol.ComputedValue{Kind: "number", Number: &text}
}
func undefinedValue() protocol.ComputedValue { return protocol.ComputedValue{Kind: "undefined"} }
func nodeValue(node content.Node) protocol.ComputedValue {
	switch node.Kind() {
	case "":
		return undefinedValue()
	case "null":
		return protocol.ComputedValue{Kind: "null"}
	case "bool":
		return boolValue(node.Truthy())
	case "text":
		return stringValue(node.TextValue())
	case "number":
		return numberValue(node.NumberValue())
	default:
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{"kind": stringValue("element")}}}
	}
}
func rawValue(raw json.RawMessage) (protocol.ComputedValue, error) {
	raw = bytes.TrimSpace(raw)
	if !json.Valid(raw) {
		return protocol.ComputedValue{}, fmt.Errorf("menu: invalid JSON data")
	}
	switch raw[0] {
	case 'n':
		return protocol.ComputedValue{Kind: "null"}, nil
	case 't', 'f':
		return protocol.ComputedValue{Kind: "boolean", Scalar: slices.Clone(raw)}, nil
	case '"':
		return protocol.ComputedValue{Kind: "string", Scalar: slices.Clone(raw)}, nil
	case '[':
		var values []json.RawMessage
		if err := json.Unmarshal(raw, &values); err != nil {
			return protocol.ComputedValue{}, err
		}
		array := protocol.ComputedArray{Length: len(values), Items: map[string]protocol.ComputedValue{}}
		for i, value := range values {
			child, err := rawValue(value)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			array.Items[strconv.Itoa(i)] = child
		}
		return protocol.ComputedValue{Kind: "array", Array: &array}, nil
	case '{':
		var values map[string]json.RawMessage
		if err := json.Unmarshal(raw, &values); err != nil {
			return protocol.ComputedValue{}, err
		}
		object := protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{}}
		for name, value := range values {
			child, err := rawValue(value)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			object.Fields[name] = child
		}
		return protocol.ComputedValue{Kind: "object", Object: &object}, nil
	default:
		number, err := strconv.ParseFloat(string(raw), 64)
		if err != nil || math.IsInf(number, 0) || math.IsNaN(number) || math.Abs(number) > 9007199254740991 {
			return protocol.ComputedValue{}, fmt.Errorf("menu: data numbers must be finite and safe")
		}
		text := string(raw)
		return protocol.ComputedValue{Kind: "number", Number: &text}, nil
	}
}
func itemKey(k key.Value, index int) (string, protocol.ComputedValue, error) {
	if !k.IsSet() {
		text := "tmp-" + strconv.Itoa(index)
		return text, stringValue(text), nil
	}
	var parts []string
	if err := json.Unmarshal([]byte(k.Canonical()), &parts); err != nil {
		return "", protocol.ComputedValue{}, err
	}
	if parts[0] == "string" {
		return parts[1], stringValue(parts[1]), nil
	}
	number, err := strconv.ParseFloat(parts[1], 64)
	if err != nil || math.Abs(number) > 9007199254740991 {
		return "", protocol.ComputedValue{}, fmt.Errorf("menu: numeric keys must be safe")
	}
	return themeengine.NumberString(number), numberValue(number), nil
}
func cloneItem(item Item, seen map[*Item]bool) (Item, error) {
	item.Attrs = maps.Clone(item.Attrs)
	item.Events = slices.Clone(item.Events)
	item.Style = maps.Clone(item.Style)
	item.PopupStyle = maps.Clone(item.PopupStyle)
	item.PopupOffset = slices.Clone(item.PopupOffset)
	if item.Data != nil {
		raw, err := json.Marshal(item.Data)
		if err != nil {
			return Item{}, err
		}
		var record map[string]json.RawMessage
		if err = json.Unmarshal(raw, &record); err != nil || record == nil {
			return Item{}, fmt.Errorf("menu: Item.Data requires a JSON object")
		}
		item.Data = json.RawMessage(slices.Clone(raw))
	}
	if item.Children != nil {
		children := make([]Item, len(item.Children))
		for index := range item.Children {
			source := &item.Children[index]
			if seen[source] {
				return Item{}, fmt.Errorf("menu: cyclic Items")
			}
			seen[source] = true
			child, err := cloneItem(*source, seen)
			delete(seen, source)
			if err != nil {
				return Item{}, err
			}
			children[index] = child
		}
		item.Children = children
	}
	return item, nil
}
func cloneProps(p Props) (Props, error) {
	if tip, ok := p.Tooltip.(tooltip.Props); ok {
		p.Tooltip = cloneTooltip(tip)
	}
	if p.BuiltinPlacements != nil {
		placements := map[string]tooltip.Align{}
		for name, align := range p.BuiltinPlacements {
			align.Points = slices.Clone(align.Points)
			align.Offset = slices.Clone(align.Offset)
			align.TargetOffset = slices.Clone(align.TargetOffset)
			if align.Overflow != nil {
				copy := *align.Overflow
				align.Overflow = &copy
			}
			placements[name] = align
		}
		p.BuiltinPlacements = placements
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	if values, ok := p.SelectedKeys.Get(); ok {
		p.SelectedKeys = someKeys(values)
	}
	if values, ok := p.DefaultSelectedKeys.Get(); ok {
		p.DefaultSelectedKeys = someKeys(values)
	}
	if values, ok := p.OpenKeys.Get(); ok {
		p.OpenKeys = someKeys(values)
	}
	if values, ok := p.DefaultOpenKeys.Get(); ok {
		p.DefaultOpenKeys = someKeys(values)
	}
	if p.Items != nil {
		items := make([]Item, len(p.Items))
		for index := range p.Items {
			seen := map[*Item]bool{&p.Items[index]: true}
			item, err := cloneItem(p.Items[index], seen)
			if err != nil {
				return Props{}, err
			}
			items[index] = item
		}
		p.Items = items
	}
	return p, nil
}
func prepareItems(items []Item) ([]preparedItem, []int, error) {
	list := []preparedItem{}
	roots := []int{}
	keys := map[string]bool{}
	var visit func([]Item, int, []string, int) ([]int, error)
	visit = func(items []Item, parent int, path []string, level int) ([]int, error) {
		indices := []int{}
		for originalIndex, item := range items {
			if item.Type == Null {
				continue
			}
			for _, node := range []content.Node{item.Label, item.Icon, item.Extra} {
				if err := node.Validate(); err != nil {
					return nil, err
				}
			}
			text, original, err := itemKey(item.Key, originalIndex)
			if err != nil {
				return nil, err
			}
			kind := MenuItem
			if item.Type == Group {
				kind = Group
			} else if item.Children != nil {
				kind = SubMenu
			} else if item.Type == Divider {
				kind = Divider
			}
			if item.Type != "" && item.Type != MenuItem && item.Type != SubMenu && item.Type != Group && item.Type != Divider {
				return nil, fmt.Errorf("menu: invalid item type")
			}
			if kind == MenuItem || kind == SubMenu {
				if keys[text] {
					return nil, fmt.Errorf("menu: duplicate item key %q", text)
				}
				keys[text] = true
			}
			index := len(list)
			nextPath := slices.Clone(path)
			if kind == MenuItem || kind == SubMenu {
				nextPath = append(nextPath, text)
			}
			fields := map[string]protocol.ComputedValue{}
			if item.Data != nil {
				value, err := rawValue(item.Data.(json.RawMessage))
				if err != nil {
					return nil, err
				}
				maps.Copy(fields, value.Object.Fields)
			}
			for _, name := range []string{"key", "label", "children", "icon", "extra", "type", "disabled", "danger", "title"} {
				if _, exists := fields[name]; exists {
					return nil, fmt.Errorf("menu: Item.Data conflicts with typed field %q", name)
				}
			}
			if len(item.Attrs) > 0 {
				raw, err := json.Marshal(item.Attrs)
				if err != nil {
					return nil, err
				}
				attrs, err := rawValue(raw)
				if err != nil {
					return nil, err
				}
				for name, value := range attrs.Object.Fields {
					if _, exists := fields[name]; exists {
						return nil, fmt.Errorf("menu: Item.Data conflicts with Attrs %q", name)
					}
					fields[name] = value
				}
			}
			if item.Class != "" {
				fields["className"] = stringValue(item.Class)
			}
			fields["key"] = original
			if item.Label.IsSet() {
				fields["label"] = nodeValue(item.Label)
			}
			if item.Icon.IsSet() {
				fields["icon"] = nodeValue(item.Icon)
			}
			if item.Extra.IsSet() {
				fields["extra"] = nodeValue(item.Extra)
			}
			if item.Type != "" {
				fields["type"] = stringValue(string(item.Type))
			}
			if item.Disabled {
				fields["disabled"] = boolValue(true)
			}
			if item.Danger {
				fields["danger"] = boolValue(true)
			}
			if item.Title.IsSet() {
				if title, ok := item.Title.Get(); ok {
					fields["title"] = stringValue(title)
				} else {
					fields["title"] = protocol.ComputedValue{Kind: "null"}
				}
			}
			list = append(list, preparedItem{Item: item, Key: text, Original: original, Kind: kind, Index: index, Parent: parent, Level: level, Path: nextPath, Data: protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}})
			indices = append(indices, index)
			childLevel := level
			if kind == SubMenu {
				childLevel++
			}
			children, err := visit(item.Children, index, nextPath, childLevel)
			if err != nil {
				return nil, err
			}
			list[index].Children = children
			if item.Children != nil {
				array := protocol.ComputedArray{Length: len(item.Children), Items: map[string]protocol.ComputedValue{}}
				cursor := 0
				for offset, child := range item.Children {
					value := protocol.ComputedValue{Kind: "null"}
					if child.Type != Null {
						value = list[children[cursor]].Data
						cursor++
					}
					array.Items[strconv.Itoa(offset)] = value
				}
				list[index].Data.Object.Fields["children"] = protocol.ComputedValue{Kind: "array", Array: &array}
			}
		}
		return indices, nil
	}
	var err error
	roots, err = visit(items, -1, nil, 1)
	return list, roots, err
}
