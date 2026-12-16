package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"strconv"
	"strings"
	"unicode/utf16"

	"github.com/a-h/templ"
)

func rendererComputed(wire protocol.ComputedValue) (value.Value, error) {
	raw, err := protocol.Marshal("ComputedValue", wire)
	var v value.Value
	if err == nil {
		err = json.Unmarshal(raw, &v)
	}
	return v, err
}

// Native ContextIsolator removes Compact and Form.Item input/feedback ownership,
// while leaving ordinary Provider, theme, locale and Form variant context intact.
func rendererContext(ctx context.Context) context.Context {
	return compact.With(control.WithoutStatus(control.WithoutField(templ.ClearChildren(ctx))), nil)
}

type rendererOwnerKey struct{}

// rendererText retains JavaScript string code units that UTF-8 cannot encode.
// Its temporary carrier is removed before client mounting and measurement.
type rendererText struct {
	units []uint16
	owner string
}

func rendererTextUnits(v value.Value) ([]uint16, error) {
	raw, err := v.JSON()
	if err != nil {
		return nil, err
	}
	key := rendererStringKey(raw)
	units := make([]uint16, len(key)/2)
	for i := range units {
		units[i] = uint16(key[i*2])<<8 | uint16(key[i*2+1])
	}
	return units, nil
}

func rendererTextJSON(units []uint16) json.RawMessage {
	var out strings.Builder
	out.WriteByte('"')
	for _, unit := range units {
		fmt.Fprintf(&out, `\u%04x`, unit)
	}
	out.WriteByte('"')
	return json.RawMessage(out.String())
}

func rendererHasLone(units []uint16) bool {
	for i := 0; i < len(units); i++ {
		unit := units[i]
		if unit >= 0xd800 && unit <= 0xdbff {
			if i+1 >= len(units) || units[i+1] < 0xdc00 || units[i+1] > 0xdfff {
				return true
			}
			i++
		} else if unit >= 0xdc00 && unit <= 0xdfff {
			return true
		}
	}
	return false
}

func rendererTextNode(units []uint16) content.Node {
	if rendererHasLone(units) {
		return content.View(&rendererText{units: append([]uint16{}, units...)})
	}
	return content.Text(string(utf16.Decode(units)))
}

func (text *rendererText) Render(ctx context.Context, w io.Writer) error {
	owner := text.owner
	if owner == "" {
		owner, _ = ctx.Value(rendererOwnerKey{}).(string)
	}
	if owner == "" {
		return fmt.Errorf("selectbox: exact text requires its renderer owner")
	}
	v, err := rendererComputed(protocol.ComputedValue{Kind: "string", Scalar: rendererTextJSON(text.units)})
	if err != nil {
		return err
	}
	raw, err := v.MarshalJSON()
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, `<span data-antgo-select-render-text="%s" data-antgo-select-render-text-value="%s">%s</span>`, html.EscapeString(owner), html.EscapeString(string(raw)), html.EscapeString(string(utf16.Decode(text.units))))
	return err
}

func (label RenderLabel) Kind() string {
	if _, ok := label.node.Component().(*rendererText); ok {
		return "text"
	}
	return label.node.Kind()
}

func (label RenderLabel) Value() (value.Value, error) {
	if text, ok := label.node.Component().(*rendererText); ok {
		return rendererComputed(protocol.ComputedValue{Kind: "string", Scalar: rendererTextJSON(text.units)})
	}
	if array, ok := label.node.Component().(*rendererArray); ok {
		return array.value, nil
	}
	var raw json.RawMessage
	var err error
	switch label.node.Kind() {
	case "":
		return value.Value{}, nil
	case "null":
		raw = json.RawMessage(`null`)
	case "text":
		raw, err = json.Marshal(label.node.TextValue())
	case "number":
		raw, err = json.Marshal(label.node.NumberValue())
	case "bool":
		raw, err = json.Marshal(label.node.BoolValue())
	default:
		return value.Value{}, fmt.Errorf("selectbox: Go element label has no serialized JavaScript value")
	}
	if err != nil {
		return value.Value{}, err
	}
	return rendererJSONValue(raw)
}

func (label RenderLabel) Content() content.Node {
	if text, ok := label.node.Component().(*rendererText); ok {
		return content.View(&rendererText{units: append([]uint16{}, text.units...), owner: label.owner})
	}
	return label.node
}

func (s *rendererState) renderLabelValue(node content.Node) RenderLabel {
	return RenderLabel{node: node, owner: s.ref.RootID()}
}

func rendererTextValue(node content.Node) (string, bool) {
	if text, ok := node.Component().(*rendererText); ok {
		return string(utf16.Decode(text.units)), true
	}
	if node.Kind() == "text" {
		return node.TextValue(), true
	}
	return "", false
}

func rendererJSONValue(raw json.RawMessage) (value.Value, error) {
	var encode func(json.RawMessage, int) (protocol.ComputedValue, error)
	encode = func(raw json.RawMessage, depth int) (protocol.ComputedValue, error) {
		if depth > 16 {
			return protocol.ComputedValue{}, fmt.Errorf("selectbox: renderer callback value nesting limit")
		}
		raw = bytes.TrimSpace(raw)
		if len(raw) == 0 {
			return protocol.ComputedValue{Kind: "undefined"}, nil
		}
		if !json.Valid(raw) {
			return protocol.ComputedValue{}, fmt.Errorf("selectbox: invalid renderer JSON")
		}
		switch raw[0] {
		case 'n':
			return protocol.ComputedValue{Kind: "null"}, nil
		case 't', 'f':
			return protocol.ComputedValue{Kind: "boolean", Scalar: append(json.RawMessage{}, raw...)}, nil
		case '"':
			return protocol.ComputedValue{Kind: "string", Scalar: append(json.RawMessage{}, raw...)}, nil
		case '[':
			var list []json.RawMessage
			if err := json.Unmarshal(raw, &list); err != nil {
				return protocol.ComputedValue{}, err
			}
			items := map[string]protocol.ComputedValue{}
			for i, item := range list {
				wire, err := encode(item, depth+1)
				if err != nil {
					return wire, err
				}
				items[strconv.Itoa(i)] = wire
			}
			return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(list), Items: items}}, nil
		case '{':
			var object map[string]json.RawMessage
			if err := json.Unmarshal(raw, &object); err != nil {
				return protocol.ComputedValue{}, err
			}
			fields := map[string]protocol.ComputedValue{}
			for name, item := range object {
				wire, err := encode(item, depth+1)
				if err != nil {
					return wire, err
				}
				fields[name] = wire
			}
			return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}, nil
		default:
			n, err := strconv.ParseFloat(string(raw), 64)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			text := strconv.FormatFloat(n, 'g', -1, 64)
			return protocol.ComputedValue{Kind: "number", Number: &text}, nil
		}
	}
	wire, err := encode(raw, 0)
	if err != nil {
		return value.Value{}, err
	}
	return rendererComputed(wire)
}

func rendererNode(v value.Value) (content.Node, error) {
	switch v.Kind() {
	case "undefined":
		return content.Node{}, nil
	case "null":
		return content.Null(), nil
	case "string":
		units, err := rendererTextUnits(v)
		if err != nil {
			return content.Node{}, err
		}
		return rendererTextNode(units), nil
	case "boolean":
		var b bool
		if err := v.Decode(&b); err != nil {
			return content.Node{}, err
		}
		return content.Bool(b), nil
	case "number":
		n, err := v.Float64()
		return content.Number(n), err
	case "array":
		length, err := v.Len()
		if err != nil || length > 100000 {
			return content.Node{}, fmt.Errorf("selectbox: renderer label array limit")
		}
		children := make([]content.Node, 0, length)
		for i := 0; i < length; i++ {
			item, _, err := v.Lookup(i)
			if err != nil {
				return content.Node{}, err
			}
			node, err := rendererNode(item)
			if err != nil {
				return content.Node{}, err
			}
			children = append(children, node)
		}
		return content.View(&rendererArray{value: v, children: children}), nil
	default:
		return content.Node{}, fmt.Errorf("selectbox: renderer label object is not a declared Go source")
	}
}

// A default JSON array is still an array when a Label callback returns it.
// Preserve that provenance without expanding the public content.Node API.
type rendererArray struct {
	value    value.Value
	children []content.Node
}

func (a *rendererArray) Render(ctx context.Context, w io.Writer) error {
	for _, child := range a.children {
		if err := contents.Render(child, nil).Render(ctx, w); err != nil {
			return err
		}
	}
	return nil
}

func rendererArrayText(v value.Value, join bool) string {
	switch v.Kind() {
	case "string", "number":
		n, err := rendererNode(v)
		if err == nil {
			if text, ok := rendererTextValue(n); ok {
				return text
			}
			return slotTitle(n)
		}
	case "boolean":
		if join {
			var b bool
			if v.Decode(&b) == nil {
				return strconv.FormatBool(b)
			}
		}
	case "array":
		n, err := v.Len()
		if err != nil {
			return ""
		}
		items := make([]string, n)
		for i := range n {
			item, _, _ := v.Lookup(i)
			items[i] = rendererArrayText(item, join)
		}
		separator := ""
		if join {
			separator = ","
		}
		return strings.Join(items, separator)
	}
	return ""
}

func (s *rendererState) defaultLabel(v value.Value, source rendererSource, exists bool) (content.Node, error) {
	if v.Kind() != "object" {
		return rendererNode(v)
	}
	if exists {
		raw, err := v.JSON()
		if err != nil {
			return content.Node{}, err
		}
		var marker map[string]string
		if json.Unmarshal(raw, &marker) == nil && len(marker) == 1 && marker["content"] != "" {
			for field, id := range source.labels {
				if marker["content"] != id {
					continue
				}
				var registered map[string]string
				if json.Unmarshal(source.record[field], &registered) != nil || registered["content"] != id {
					continue
				}
				for _, item := range s.data.Content {
					if item.ID == id {
						return item.Node, nil
					}
				}
			}
		}
	}
	return content.Node{}, fmt.Errorf("selectbox: renderer label object is not a declared matching Go source")
}

func (s *rendererState) labelInfo(slot rendererSlot) (LabelRenderInfo, error) {
	source, exists, err := s.source(slot, false)
	if err != nil {
		return LabelRenderInfo{}, err
	}
	label, err := s.defaultLabel(slot.Label, source, exists)
	if err != nil {
		return LabelRenderInfo{}, err
	}
	info := LabelRenderInfo{Value: slot.Value, Key: slot.Value, DefaultLabel: label, Disabled: slot.Disabled, Closable: slot.Closable}
	if exists {
		info.Option, err = source.optionValue()
		if err != nil {
			return info, err
		}
		info.Title, err = source.property("title")
		if err != nil {
			return info, err
		}
	}
	return info, nil
}

func (s *rendererState) renderLabel(ctx context.Context, info LabelRenderInfo) (content.Node, error) {
	if err := ctx.Err(); err != nil {
		return content.Node{}, err
	}
	label := info.DefaultLabel
	if s.config.Label != nil {
		info.Closable = false // labelRender precedes Tag's close interaction.
		var err error
		label, err = s.config.Label(ctx, info)
		if err != nil {
			return content.Node{}, err
		}
	}
	if err := label.Validate(); err != nil {
		return content.Node{}, err
	}
	if label.IsNullish() {
		return rendererNode(info.Value)
	}
	return label, nil
}

func (s *rendererState) truncate(label content.Node) RenderLabel {
	result := s.renderLabelValue(label)
	n, ok := s.maxText.Get()
	if !ok || result.Kind() != "text" && result.Kind() != "number" {
		return result
	}
	var units []uint16
	if text, ok := label.Component().(*rendererText); ok {
		units = append([]uint16{}, text.units...)
	} else {
		units = utf16.Encode([]rune(slotTitle(label)))
	}
	if float64(len(units)) > n {
		units = append(units[:sliceEnd(len(units), n)], '.', '.', '.')
		result.node = rendererTextNode(units)
	}
	return result
}

func (s *rendererState) displayLabel(ctx context.Context, slot rendererSlot, cache map[int]content.Node) (LabelRenderInfo, content.Node, error) {
	info, err := s.labelInfo(slot)
	if err != nil {
		return info, content.Node{}, err
	}
	if label, ok := cache[*slot.Index]; ok {
		return info, label, nil
	}
	label, err := s.renderLabel(ctx, info)
	if err == nil {
		cache[*slot.Index] = label
	}
	return info, label, err
}

func (s *rendererState) renderSlot(ctx context.Context, slot rendererSlot, search string, cache map[int]content.Node, display *content.Node) (content.Node, error) {
	if err := ctx.Err(); err != nil {
		return content.Node{}, err
	}
	switch slot.Kind {
	case "option":
		source, _, err := s.source(slot, true, search)
		if err != nil {
			return content.Node{}, err
		}
		field := s.fields.Label
		if source.group {
			field = s.fields.GroupLabel
		}
		labelValue, err := source.property(field)
		if err != nil {
			return content.Node{}, err
		}
		label, err := s.defaultLabel(labelValue, source, true)
		*display = label
		if err != nil || source.group || s.config.Option == nil {
			return label, err
		}
		original, err := source.optionValue()
		if err != nil {
			return content.Node{}, err
		}
		title, err := source.property("title")
		if err != nil {
			return content.Node{}, err
		}
		key, err := source.property("key")
		if err != nil {
			return content.Node{}, err
		}
		if key.IsUndefined() || key.IsNull() {
			key, err = source.property("value")
			if err != nil {
				return content.Node{}, err
			}
		}
		if key.IsUndefined() {
			encoded, _ := json.Marshal("rc-index-key-" + strconv.Itoa(*slot.Index))
			key, err = rendererJSONValue(encoded)
			if err != nil {
				return content.Node{}, err
			}
		}
		label, err = s.config.Option(ctx, OptionRenderInfo{Value: slot.Value, Key: key, Title: title, Option: original, Index: *slot.Index, Disabled: slot.Disabled, GroupOption: len(source.path) == 2, DefaultLabel: label})
		*display = label
		return label, err
	case "label", "tag":
		info, label, err := s.displayLabel(ctx, slot, cache)
		*display = label
		if err != nil {
			return label, err
		}
		if slot.Kind == "label" {
			if s.multiple {
				label = s.truncate(label).Content()
			}
			return label, nil
		}
		return s.config.Tag(ctx, TagRenderInfo{LabelRenderInfo: info, Index: option.Some(*slot.Index), Label: s.truncate(label), OnClose: s.ref.remove(slot.Value)})
	case "rest":
		omitted := make([]LabelRenderInfo, 0, len(slot.Omitted))
		for _, item := range slot.Omitted {
			info, label, err := s.displayLabel(ctx, item, cache)
			if err != nil {
				return content.Node{}, err
			}
			info.DefaultLabel = label
			omitted = append(omitted, info)
		}
		label := s.rest
		if label.IsNullish() {
			label = content.Text("+ " + strconv.Itoa(len(omitted)) + " ...")
		}
		var err error
		if s.config.MaxTagPlaceholder != nil {
			label, err = s.config.MaxTagPlaceholder(ctx, RestRenderInfo{Omitted: omitted, DefaultLabel: label, IsMaxTag: true})
			if err != nil {
				return content.Node{}, err
			}
			if err = label.Validate(); err != nil {
				return content.Node{}, err
			}
		}
		*display = label
		if s.config.Tag != nil {
			return s.config.Tag(ctx, TagRenderInfo{Label: s.renderLabelValue(label), IsMaxTag: true})
		}
		return label, nil
	case "popup":
		origin := &popupOrigin{owner: s.ref.RootID()}
		label, err := s.config.Popup(ctx, PopupRenderInfo{Search: search, origin: origin})
		*display = label
		return label, err
	}
	return content.Node{}, fmt.Errorf("selectbox: unsupported renderer slot kind")
}

func rendererDisplayJSON(label content.Node) (json.RawMessage, error) {
	if text, ok := label.Component().(*rendererText); ok {
		return json.Marshal(struct {
			Kind string          `json:"kind"`
			Text json.RawMessage `json:"text"`
		}{"text", rendererTextJSON(text.units)})
	}
	if array, ok := label.Component().(*rendererArray); ok {
		return json.Marshal(struct {
			Kind  string      `json:"kind"`
			Value value.Value `json:"value"`
		}{"array", array.value})
	}
	if label.Kind() == "view" || label.Kind() == "ref" || label.Kind() == "builtin" {
		return json.RawMessage(`{"kind":"element"}`), label.Validate()
	}
	return label.MarshalJSON()
}

func (s *rendererState) restInput(label content.Node) (value.Value, error) {
	var raw json.RawMessage
	var err error
	switch label.Kind() {
	case "", "null":
		raw = json.RawMessage("null")
	case "text":
		raw, err = json.Marshal(label.TextValue())
	case "number":
		raw, err = json.Marshal(label.NumberValue())
	case "bool":
		raw, err = json.Marshal(label.BoolValue())
	default:
		raw, err = json.Marshal(map[string]string{"content": s.ref.RootID() + "-slot-rest"})
	}
	if err != nil {
		return value.Value{}, err
	}
	return rendererJSONValue(raw)
}

func (s *rendererState) restPresentation() protocol.SelectSlot {
	label := s.rest
	wire := protocol.SelectSlot{Kind: label.Kind()}
	switch label.Kind() {
	case "":
		wire.Kind = "undefined"
	case "text":
		wire.Text = pointer(label.TextValue())
	case "number":
		wire.Number = pointer(label.NumberValue())
	case "bool":
		wire.Boolean = pointer(label.BoolValue())
	case "view", "ref", "builtin":
		wire.Kind = "element"
		wire.Content = pointer(s.ref.RootID() + "-slot-rest")
	}
	return wire
}

func (s *rendererState) frame(request rendererRequest, initial bool, initialDisplays ...map[string]content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = rendererContext(ctx)
		ctx = context.WithValue(ctx, rendererOwnerKey{}, s.ref.RootID())
		if _, err := fmt.Fprintf(w, `<div data-antgo-select-render-frame="%s" data-antgo-select-render-role="%s" data-antgo-select-render-version="%s">`, html.EscapeString(s.ref.RootID()), html.EscapeString(request.Role), html.EscapeString(s.config.Version)); err != nil {
			return err
		}
		cache := map[int]content.Node{}
		for _, slot := range request.Slots {
			input, err := json.Marshal(slot)
			if err != nil {
				return err
			}
			var label, display content.Node
			if !initial {
				label, err = s.renderSlot(ctx, slot, request.Search, cache, &display)
				if err != nil {
					return err
				}
				if err = ctx.Err(); err != nil {
					return err
				}
			} else if len(initialDisplays) != 0 {
				display = initialDisplays[0][slot.Key]
			}
			metadata, err := rendererDisplayJSON(display)
			if err != nil {
				return err
			}
			if _, err = fmt.Fprintf(w, `<div data-antgo-select-render-slot="%s" data-antgo-select-render-input="%s" data-antgo-select-render-label="%s">`, html.EscapeString(slot.Key), html.EscapeString(string(input)), html.EscapeString(string(metadata))); err != nil {
				return err
			}
			if !initial {
				if err = contents.Render(label, nil).Render(control.WithoutField(ctx), w); err != nil {
					return err
				}
			}
			if _, err = io.WriteString(w, `</div>`); err != nil {
				return err
			}
		}
		_, err := io.WriteString(w, `</div>`)
		return err
	})
}

type popupOrigin struct {
	owner string
	used  bool
}

func (o *popupOrigin) component() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if o == nil || o.used {
			return fmt.Errorf("selectbox: popup origin may be rendered only once")
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		o.used = true
		themeID, layout, err := render.RegionContext(ctx)
		if err != nil {
			return err
		}
		_, err = fmt.Fprintf(w, `<span data-antgo-select-render-origin="%s" data-antgo-theme="%s" data-antgo-layout="%s"></span>`, html.EscapeString(o.owner), html.EscapeString(themeID), html.EscapeString(layout))
		return err
	})
}
