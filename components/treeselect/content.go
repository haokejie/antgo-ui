package treeselect

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/treefamily"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"strconv"
)

func roleContext(ctx context.Context, role Role) context.Context {
	return context.WithValue(controlFree(ctx), roleKey{}, role)
}
func controlFree(ctx context.Context) context.Context { return control.WithoutField(ctx) }
func roleNode(node content.Node, role Role) content.Node {
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(node, nil).Render(roleContext(ctx, role), w)
	}))
}
func protoValue(v value.Value) (protocol.ComputedValue, error) {
	raw, e := v.MarshalJSON()
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	return computed.Decode(raw)
}
func contentComputed(node content.Node, id string) (protocol.ComputedValue, error) {
	raw, e := nodeJSON(node, id)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	if raw == nil {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	switch node.Kind() {
	case "null":
		return protocol.ComputedValue{Kind: "null"}, nil
	case "text":
		return protocol.ComputedValue{Kind: "string", Scalar: raw}, nil
	case "bool":
		return protocol.ComputedValue{Kind: "boolean", Scalar: raw}, nil
	case "number":
		number := string(raw)
		return protocol.ComputedValue{Kind: "number", Number: &number}, nil
	default:
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{"content": {Kind: "string", Scalar: json.RawMessage(strconv.Quote(id))}}}}, nil
	}
}
func valueEqual(a, b value.Value) bool {
	if a.Kind() != b.Kind() {
		return false
	}
	if a.Kind() == "number" {
		x, ex := a.Float64()
		y, ey := b.Float64()
		return ex == nil && ey == nil && x == y
	}
	x, ex := a.MarshalJSON()
	y, ey := b.MarshalJSON()
	return ex == nil && ey == nil && bytes.Equal(x, y)
}
func descriptor(v value.Value) (string, bool, error) {
	if v.Kind() != "object" {
		return "", false, nil
	}
	source, present, e := v.Lookup("content")
	if e != nil || !present {
		return "", false, e
	}
	var id string
	if e = source.Decode(&id); e != nil {
		return "", false, e
	}
	return id, true, nil
}
func sourceNode(v value.Value, sources map[string]content.Node) (content.Node, bool, error) {
	id, ok, e := descriptor(v)
	if e != nil || !ok {
		return content.Node{}, false, e
	}
	node, exists := sources[id]
	if !exists {
		return content.Node{}, false, fmt.Errorf("treeselect: unregistered Go source %s", id)
	}
	return node, true, nil
}
func lookup(node value.Value, field string) (value.Value, error) {
	if node.IsUndefined() {
		return value.Value{}, nil
	}
	v, _, e := node.Lookup(field)
	return v, e
}
func labelFor(node, value value.Value, fields protocol.TreeSelectFieldNames, labelProp string) (value.Value, error) {
	if labelProp != "" {
		label, e := lookup(node, labelProp)
		if e != nil {
			return label, e
		}
		if label.IsNull() || label.IsUndefined() {
			return value, nil
		}
		return label, nil
	}
	names := []string{fields.Label}
	if fields.Label == "" {
		names = []string{"title", "label"}
	}
	for _, name := range names {
		label, e := lookup(node, name)
		if e != nil {
			return label, e
		}
		if !label.IsUndefined() {
			if label.IsNull() {
				return value, nil
			}
			return label, nil
		}
	}
	return value, nil
}
func containsSource(v value.Value) bool {
	if v.Kind() == "object" {
		_, ok, e := descriptor(v)
		return e == nil && ok
	}
	if v.Kind() == "array" {
		n, e := v.Len()
		if e != nil {
			return false
		}
		for i := 0; i < n; i++ {
			child, exists, e := v.Lookup(i)
			if e == nil && exists && containsSource(child) {
				return true
			}
		}
	}
	return false
}
func renderValue(v value.Value, sources map[string]content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		switch v.Kind() {
		case "undefined", "null", "boolean":
			return nil
		case "string":
			var text string
			if e := v.Decode(&text); e != nil {
				return e
			}
			return writeText(w, text)
		case "number":
			n, e := v.Float64()
			if e != nil {
				return e
			}
			if n == 0 {
				n = 0
			}
			return writeText(w, strconv.FormatFloat(n, 'g', -1, 64))
		case "array":
			n, e := v.Len()
			if e != nil {
				return e
			}
			for i := 0; i < n; i++ {
				child, exists, e := v.Lookup(i)
				if e != nil {
					return e
				}
				if exists {
					if e = renderValue(child, sources).Render(ctx, w); e != nil {
						return e
					}
				}
			}
			return nil
		case "object":
			node, ok, e := sourceNode(v, sources)
			if e != nil {
				return e
			}
			if ok {
				return contents.Render(node, nil).Render(ctx, w)
			}
			return fmt.Errorf("treeselect: object labels require a declared Go source")
		}
		return fmt.Errorf("treeselect: invalid rendered value")
	})
}

// Keep scalar titles as values so the selection uses the native title and
// text node. Only rich content needs a physical Go source.
func titleContent(label value.Value, sources map[string]content.Node) (content.Node, error) {
	switch label.Kind() {
	case "string":
		var text string
		err := label.Decode(&text)
		return content.Text(text), err
	case "number":
		number, err := label.Float64()
		return content.Number(number), err
	case "boolean":
		var flag bool
		err := label.Decode(&flag)
		return content.Bool(flag), err
	case "null":
		return content.Null(), nil
	default:
		return content.View(renderValue(label, sources)), nil
	}
}

func sharedScalarTitle(row, display content.Node) bool {
	if row.Kind() != display.Kind() {
		return false
	}
	switch row.Kind() {
	case "text":
		return row.TextValue() == display.TextValue()
	case "number":
		return row.NumberValue() == display.NumberValue()
	case "bool":
		return row.BoolValue() == display.BoolValue()
	case "null":
		return true
	default:
		return false
	}
}

func prepareContent[T any](ctx context.Context, p Props[T], v *view, wrapperMultiple bool) error {
	rowLabels := map[string]content.Node{}
	var walk func([]forestNode) error
	walk = func(nodes []forestNode) error {
		for _, entry := range nodes {
			if p.TreeTitleRender != nil {
				role := Role{Owner: v.ID, PhysicalOwner: v.ID + "-title-" + pathKey(entry.Path), Part: "title", Value: entry.Value, Key: entry.Key, Path: entry.Path}
				defaultLabel, e := labelFor(entry.Node, entry.Value, v.Wire.FieldNames, "")
				if e != nil {
					return e
				}
				base, e := titleContent(defaultLabel, v.ByID)
				if e != nil {
					return e
				}
				node, e := p.TreeTitleRender(roleContext(ctx, role), TitleRenderInfo{Node: entry.Node, Default: base})
				if e != nil {
					return e
				}
				if !node.IsSet() {
					node = content.Null()
				}
				rowLabels[pathKey(entry.Path)] = node
				source := sourceID(v.ID, entry.Path, "@title")
				if node.Kind() == "view" || node.Kind() == "ref" || node.Kind() == "builtin" {
					v.ByID[source] = node
				}
				label, e := contentComputed(node, source)
				if e != nil {
					return e
				}
				value, e := protoValue(entry.Value)
				if e != nil {
					return e
				}
				v.Wire.TitleLabels = append(v.Wire.TitleLabels, protocol.TreeSelectTitle{Value: value, Label: label})
			}
			if e := walk(entry.Children); e != nil {
				return e
			}
		}
		return nil
	}
	if e := walk(v.Initial.Forest); e != nil {
		return e
	}
	if p.TreeTitleRender != nil {
		var next initialView
		if e := run(ctx, "prepare", map[string]any{"config": v.Wire, "semanticKey": v.Semantic.Key, "id": v.ID}, &next); e != nil {
			return e
		}
		v.Initial = next
	}
	add := func(value, key value.Value, path []int, part string, node content.Node) error {
		owner := v.ID + "-" + part + "-" + strconv.Itoa(len(v.Sources))
		role := Role{Owner: v.ID, PhysicalOwner: owner, Part: part, Value: value, Key: key, Path: path}
		child := render.WithRegion(roleContext(ctx, role), owner)
		var body bytes.Buffer
		if e := contents.Render(node, nil).Render(child, &body); e != nil {
			return e
		}
		v.Sources = append(v.Sources, displaySource{ID: owner, Value: value, Body: templ.Raw(body.String()), Path: path, Tag: part == "tag"})
		wirePath := make([]float64, len(path))
		for i, n := range path {
			wirePath[i] = float64(n)
		}
		wireValue, e := protoValue(value)
		if e != nil {
			return e
		}
		kind := part
		v.Wire.Sources = append(v.Wire.Sources, protocol.TreeSelectSource{Path: wirePath, Part: &kind, Value: &wireValue, Source: owner})
		return nil
	}
	prepareDisplay := func(entry forestNode) error {
		label, e := labelFor(entry.Node, entry.Value, v.Wire.FieldNames, p.TreeNodeLabelProp)
		if e != nil {
			return e
		}
		node, e := titleContent(label, v.ByID)
		if e != nil {
			return e
		}
		custom := p.TreeTitleRender != nil
		if custom {
			role := Role{Owner: v.ID, PhysicalOwner: v.ID + "-display-" + strconv.Itoa(len(v.Sources)), Part: "display", Value: entry.Value, Key: entry.Key, Path: entry.Path}
			node, e = p.TreeTitleRender(roleContext(ctx, role), TitleRenderInfo{Node: entry.Node, Default: node})
			if e != nil {
				return e
			}
			if !node.IsSet() {
				node = content.Null()
			}
		}
		if (custom && !sharedScalarTitle(rowLabels[pathKey(entry.Path)], node)) || (!custom && containsSource(label)) {
			if e := add(entry.Value, entry.Key, entry.Path, "display", node); e != nil {
				return e
			}
		}
		if p.TagRender != nil && wrapperMultiple {
			role := Role{Owner: v.ID, PhysicalOwner: v.ID + "-tag-" + strconv.Itoa(len(v.Sources)), Part: "tag", Value: entry.Value, Key: entry.Key, Path: entry.Path}
			for i := len(v.Sources) - 1; i >= 0; i-- {
				source := v.Sources[i]
				if !source.Tag && valueEqual(source.Value, entry.Value) {
					node = content.View(source.Body)
					break
				}
			}
			disabledValue, e := lookup(entry.Node, "disabled")
			if e != nil {
				return e
			}
			disabled := false
			if disabledValue.Kind() == "boolean" {
				if e = disabledValue.Decode(&disabled); e != nil {
					return e
				}
			}
			tag, e := p.TagRender(roleContext(ctx, role), TagRenderInfo{Label: node, Value: entry.Value, Disabled: disabled, Closable: !v.Wire.Disabled && !disabled, OnClose: selectfamily.Remove(v.InputID, entry.Value)})
			if e != nil {
				return e
			}
			if !tag.IsSet() {
				tag = content.Null()
			}
			if e = add(entry.Value, entry.Key, entry.Path, "tag", tag); e != nil {
				return e
			}
		}
		return nil
	}
	var treeNodes func([]forestNode) ([]tree.Node, error)
	treeNodes = func(nodes []forestNode) ([]tree.Node, error) {
		out := make([]tree.Node, len(nodes))
		for i, entry := range nodes {
			role := Role{Owner: v.ID, PhysicalOwner: v.ID + "-title-" + pathKey(entry.Path), Part: "title", Value: entry.Value, Key: entry.Key, Path: entry.Path}
			node := tree.Node{Data: entry.Node}
			fieldNames := []string{"title", "label", "icon", "switcherIcon"}
			if v.Wire.FieldNames.Label != "" {
				fieldNames = append(fieldNames, v.Wire.FieldNames.Label)
			}
			seen := map[string]bool{}
			for _, field := range fieldNames {
				if seen[field] {
					continue
				}
				seen[field] = true
				raw, e := lookup(entry.Node, field)
				if e != nil {
					return nil, e
				}
				id, ok, e := descriptor(raw)
				if e != nil {
					return nil, e
				}
				if ok {
					if _, known := v.ByID[id]; known {
						path := make([]float64, len(entry.Path))
						for i, n := range entry.Path {
							path[i] = float64(n)
						}
						name := field
						v.Wire.Sources = append(v.Wire.Sources, protocol.TreeSelectSource{Path: path, Field: &name, Source: id})
					}
				}
			}

			if body, ok := rowLabels[pathKey(entry.Path)]; ok {
				node.Title = roleNode(body, role)
			} else {
				fields := []string{v.Wire.FieldNames.Label}
				if fields[0] == "" {
					fields = []string{"title", "label"}
				}
				for _, field := range fields {
					raw, e := lookup(entry.Node, field)
					if e != nil {
						return nil, e
					}
					if raw.IsUndefined() {
						continue
					}
					if body, ok, e := sourceNode(raw, v.ByID); e != nil {
						return nil, e
					} else if ok {
						node.Title = roleNode(body, role)
					}
					break
				}
			}
			for _, slot := range []struct {
				field, part string
				target      *content.Node
			}{{"icon", "icon", &node.Icon}, {"switcherIcon", "switcher", &node.SwitcherIcon}} {
				raw, e := lookup(entry.Node, slot.field)
				if e != nil {
					return nil, e
				}
				if body, ok, e := sourceNode(raw, v.ByID); e != nil {
					return nil, e
				} else if ok {
					r := role
					r.Part = slot.part
					r.PhysicalOwner += "-" + slot.part
					*slot.target = roleNode(body, r)
				}
			}
			children, exists, e := entry.Node.Lookup(v.Wire.FieldNames.Children)
			if e != nil {
				return nil, e
			}
			if exists && children.Kind() == "array" {
				node.Children, e = treeNodes(entry.Children)
				if e != nil {
					return nil, e
				}
			}
			out[i] = node
			if e = prepareDisplay(entry); e != nil {
				return nil, e
			}
		}
		return out, nil
	}
	var e error
	v.TreeNodes, e = treeNodes(v.Initial.Forest)
	if e != nil {
		return e
	}
	for _, entry := range v.Initial.Displays {
		found := false
		for _, node := range v.Initial.Nodes {
			if valueEqual(entry.Value, node.Value) {
				found = true
				break
			}
		}
		if !found {
			if p.TreeTitleRender != nil {
				return fmt.Errorf("treeselect: missing value requires Renderer source preparation for TreeTitleRender")
			}
			if containsSource(entry.Label) {
				if e = add(entry.Value, value.Value{}, nil, "display", content.View(renderValue(entry.Label, v.ByID))); e != nil {
					return e
				}
			}
		}
	}
	emptyID := v.ID + "-empty"
	var empty bytes.Buffer
	if e = contents.Render(v.Empty, nil).Render(render.WithRegion(roleContext(ctx, Role{Owner: v.ID, PhysicalOwner: emptyID, Part: "empty"}), emptyID), &empty); e != nil {
		return e
	}
	v.Sources = append(v.Sources, displaySource{ID: emptyID, Body: templ.Raw(empty.String())})
	v.Wire.Sources = append(v.Wire.Sources, protocol.TreeSelectSource{Part: func() *string { s := "empty"; return &s }(), Source: emptyID})
	return nil
}
func popupContent[T any](ctx context.Context, p Props[T], v *view) templ.Component {
	return templ.ComponentFunc(func(child context.Context, w io.Writer) error {
		frame := treefamily.Frame{Initial: v.Initial.TreeSourcePresentation.EncodedTree, Source: &v.Wire, State: v.Initial.TreeSourceState, SemanticOwner: v.Wire.BaseRoot, SemanticState: v.Semantic.Key}
		if len(v.Initial.Presentation.MergedTreeData) == 0 {
			return optionListTemplate(*v).Render(child, w)
		}
		var body bytes.Buffer
		treeProps := tree.Props[value.Value]{ID: v.TreeID, PrefixCls: v.Wire.TreePrefix, TreeData: v.TreeNodes, FieldNames: tree.FieldNames{Key: v.Wire.FieldNames.Value, Children: v.Wire.FieldNames.Children}, ShowLine: p.TreeLine, SwitcherIcon: p.SwitcherIcon}
		if e := tree.New(treeProps).Render(treefamily.With(controlFree(child), frame), &body); e != nil {
			return e
		}
		v.TreeHTML = body.String()
		return optionListTemplate(*v).Render(child, w)
	})
}
func displayComponent(ctx context.Context, v view, raw json.RawMessage, index int) (selectfamily.DisplayContent, error) {
	var item value.Value
	if e := json.Unmarshal(raw, &item); e != nil {
		return selectfamily.DisplayContent{}, e
	}
	value, exists, e := item.Lookup("value")
	if e != nil || !exists {
		return selectfamily.DisplayContent{}, fmt.Errorf("treeselect: display descriptor missing value")
	}
	for i := len(v.Sources) - 1; i >= 0; i-- {
		source := v.Sources[i]
		if valueEqual(source.Value, value) && source.ID != v.ID+"-empty" {
			return selectfamily.DisplayContent{ID: source.ID, Body: source.Body, Tag: source.Tag}, nil
		}
	}
	return selectfamily.DisplayContent{}, nil
}
