package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

func cloneProps[K any](p Props[K]) (Props[K], error) {
	p.Attrs, p.Events = maps.Clone(p.Attrs), slices.Clone(p.Events)
	p.Style, p.RootStyle, p.ClassNames = maps.Clone(p.Style), maps.Clone(p.RootStyle), maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	var err error
	childField := p.FieldNames.Children
	if childField == "" {
		childField = "children"
	}
	p.TreeData, err = cloneNodes(p.TreeData, 0, childField)
	if err != nil {
		return p, err
	}
	p.ExpandedKeys, p.DefaultExpandedKeys = cloneKeys(p.ExpandedKeys), cloneKeys(p.DefaultExpandedKeys)
	p.SelectedKeys, p.DefaultSelectedKeys = cloneKeys(p.SelectedKeys), cloneKeys(p.DefaultSelectedKeys)
	p.LoadedKeys, p.DefaultCheckedKeys = cloneKeys(p.LoadedKeys), cloneKeys(p.DefaultCheckedKeys)
	switch v := p.CheckedKeys.(type) {
	case []K:
		p.CheckedKeys = slices.Clone(v)
	case CheckedKeys[K]:
		p.CheckedKeys = cloneChecked(v)
	case option.Value[[]K]:
		p.CheckedKeys = cloneKeys(v)
	case option.Value[CheckedKeys[K]]:
		if n, ok := v.Get(); ok {
			p.CheckedKeys = option.Some(cloneChecked(n))
		}
	}
	if v, ok := p.Draggable.(*DraggableConfig); ok && v != nil {
		q := *v
		p.Draggable = &q
	}
	if v, ok := p.ShowLine.(*LineConfig); ok && v != nil {
		q := *v
		p.ShowLine = &q
	}
	return p, nil
}
func cloneChecked[K any](v CheckedKeys[K]) CheckedKeys[K] {
	v.Checked, v.HalfChecked = slices.Clone(v.Checked), slices.Clone(v.HalfChecked)
	return v
}
func cloneKeys[K any](v option.Value[[]K]) option.Value[[]K] {
	if n, ok := v.Get(); ok {
		return option.Some(slices.Clone(n))
	}
	return v
}
func cloneNodes(nodes []Node, depth int, childField string) ([]Node, error) {
	if depth > 128 {
		return nil, fmt.Errorf("tree: node nesting exceeds 128")
	}
	if nodes == nil {
		return nil, nil
	}
	out := slices.Clone(nodes)
	for i := range out {
		n := &out[i]
		n.Attrs, n.Style = maps.Clone(n.Attrs), maps.Clone(n.Style)
		if err := freezeNodeData(n, childField); err != nil {
			return nil, err
		}
		var err error
		n.Children, err = cloneNodes(n.Children, depth+1, childField)
		if err != nil {
			return nil, err
		}
		n.dataRaw = slices.Clone(n.dataRaw)
		if n.Data != nil {
			n.Data = cloneData(reflect.ValueOf(n.Data), 0).Interface()
		}
	}
	return out, nil
}

// Callback props keep their Go types; the separately frozen JSON is the wire authority.
func cloneData(v reflect.Value, depth int) reflect.Value {
	if !v.IsValid() || depth > 32 {
		return v
	}
	switch v.Kind() {
	case reflect.Interface:
		if v.IsNil() {
			return v
		}
		q := reflect.New(v.Type()).Elem()
		q.Set(cloneData(v.Elem(), depth+1))
		return q
	case reflect.Pointer:
		if v.IsNil() {
			return v
		}
		q := reflect.New(v.Type().Elem())
		q.Elem().Set(cloneData(v.Elem(), depth+1))
		return q
	case reflect.Map:
		if v.IsNil() {
			return v
		}
		q := reflect.MakeMapWithSize(v.Type(), v.Len())
		it := v.MapRange()
		for it.Next() {
			q.SetMapIndex(it.Key(), cloneData(it.Value(), depth+1))
		}
		return q
	case reflect.Slice:
		if v.IsNil() {
			return v
		}
		q := reflect.MakeSlice(v.Type(), v.Len(), v.Len())
		for i := 0; i < v.Len(); i++ {
			q.Index(i).Set(cloneData(v.Index(i), depth+1))
		}
		return q
	case reflect.Array:
		q := reflect.New(v.Type()).Elem()
		for i := 0; i < v.Len(); i++ {
			q.Index(i).Set(cloneData(v.Index(i), depth+1))
		}
		return q
	case reflect.Struct:
		q := reflect.New(v.Type()).Elem()
		q.Set(v)
		for i := 0; i < v.NumField(); i++ {
			if v.Type().Field(i).IsExported() {
				q.Field(i).Set(cloneData(v.Field(i), depth+1))
			}
		}
		return q
	default:
		return v
	}
}
func scalar(v any) (protocol.ComputedValue, error) {
	if x, ok := v.(value.Value); ok {
		raw, err := x.MarshalJSON()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		return computed.Decode(raw)
	}
	if x, ok := v.(key.Value); ok {
		if !x.IsSet() {
			return protocol.ComputedValue{Kind: "undefined"}, nil
		}
		var pair [2]string
		if err := json.Unmarshal([]byte(x.Canonical()), &pair); err != nil {
			return protocol.ComputedValue{}, err
		}
		if pair[0] == "string" {
			return scalar(pair[1])
		}
		n, err := strconv.ParseFloat(pair[1], 64)
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		return scalar(n)
	}
	if n, ok := v.(json.Number); ok {
		f, err := n.Float64()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		return scalar(f)
	}
	if v == nil {
		return protocol.ComputedValue{Kind: "null"}, nil
	}
	r := reflect.ValueOf(v)
	switch r.Kind() {
	case reflect.String:
		raw, _ := json.Marshal(r.String())
		return protocol.ComputedValue{Kind: "string", Scalar: raw}, nil
	case reflect.Bool:
		raw, _ := json.Marshal(r.Bool())
		return protocol.ComputedValue{Kind: "boolean", Scalar: raw}, nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return scalar(float64(r.Int()))
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return scalar(float64(r.Uint()))
	case reflect.Float32, reflect.Float64:
		n := r.Float()
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return protocol.ComputedValue{}, fmt.Errorf("tree: number must be finite")
		}
		s := strconv.FormatFloat(n, 'g', -1, 64)
		return protocol.ComputedValue{Kind: "number", Number: &s}, nil
	default:
		return protocol.ComputedValue{}, fmt.Errorf("tree: unsupported scalar %T", v)
	}
}
func contentValue(n content.Node, source string) (protocol.ComputedValue, error) {
	if err := n.Validate(); err != nil {
		return protocol.ComputedValue{}, err
	}
	switch n.Kind() {
	case "":
		return protocol.ComputedValue{Kind: "undefined"}, nil
	case "null":
		return protocol.ComputedValue{Kind: "null"}, nil
	case "text":
		return scalar(n.TextValue())
	case "number":
		return scalar(n.NumberValue())
	case "bool":
		return scalar(n.BoolValue())
	default:
		k, _ := scalar("element")
		s, _ := scalar(source)
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{"kind": k, "source": s}}}, nil
	}
}
func contentFrom(v protocol.ComputedValue) (content.Node, error) {
	switch v.Kind {
	case "undefined":
		return content.Node{}, nil
	case "null":
		return content.Null(), nil
	case "string":
		var s string
		err := json.Unmarshal(v.Scalar, &s)
		return content.Text(s), err
	case "boolean":
		var b bool
		err := json.Unmarshal(v.Scalar, &b)
		return content.Bool(b), err
	case "number":
		if v.Number == nil {
			return content.Node{}, fmt.Errorf("tree: missing scalar number")
		}
		n, err := computed.Number(*v.Number)
		return content.Number(n), err
	default:
		return content.Node{}, fmt.Errorf("tree: JSON title/icon must be scalar; use content.View for Go content")
	}
}
func expression(v expr.Expression) (*protocol.Expression, error) {
	if !v.IsSet() {
		return nil, nil
	}
	raw, err := v.JSON(false)
	if err != nil {
		return nil, err
	}
	x, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &x, err
}

func prepareNodes[K any](ctx context.Context, p Props[K], fields protocol.TreeFieldNames, leaf, dragger content.Node, parents ...*protocol.TreeParentConfig) ([]preparedNode, []protocol.TreeNode, []float64, error) {
	flat := []preparedNode{}
	childIndices := map[int][]float64{}
	roots := []float64{}
	var walk func([]Node, int, int) error
	walk = func(nodes []Node, parent, depth int) error {
		if depth > 128 {
			return fmt.Errorf("tree: node nesting exceeds 128")
		}
		for _, n := range nodes {
			i := len(flat)
			flat = append(flat, preparedNode{Node: n, Title: n.Title, Icon: n.Icon, Switcher: n.SwitcherIcon, Loading: p.SwitcherLoadingIcon, Leaf: leaf, Dragger: dragger})
			childIndices[parent] = append(childIndices[parent], float64(i))
			if parent < 0 {
				roots = append(roots, float64(i))
			}
			if err := walk(n.Children, i, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	if err := walk(p.TreeData, -1, 0); err != nil {
		return nil, nil, nil, err
	}
	raws := make([]json.RawMessage, len(flat))
	for i, n := range flat {
		raws[i] = n.Node.dataRaw
		if n.Node.dataComputed {
			raws[i] = json.RawMessage(`{}`)
		}
	}
	encoded, err := encodeData(ctx, raws)
	if err != nil {
		return nil, nil, nil, err
	}
	if len(encoded) != len(flat) {
		return nil, nil, nil, fmt.Errorf("tree: source count mismatch")
	}
	wire := make([]protocol.TreeNode, len(flat))
	private := len(parents) > 0 && hasTreeSelectParent(parents[0])
	for i := range flat {
		n := &flat[i]
		data := encoded[i]
		if n.Node.dataComputed {
			data, err = computed.Decode(n.Node.dataRaw)
			if err != nil {
				return nil, nil, nil, err
			}
		}
		if data.Kind != "object" || data.Object == nil {
			return nil, nil, nil, fmt.Errorf("tree: node Data must be a JSON object")
		}
		f := data.Object.Fields
		for name := range f {
			if strings.HasPrefix(name, "data-antgo-") {
				return nil, nil, nil, fmt.Errorf("tree: reserved node data attribute %s", name)
			}
		}
		kind := n.Node.childrenKind
		if kind == "" {
			return nil, nil, nil, fmt.Errorf("tree: node data was not frozen")
		}
		delete(f, fields.Children)
		children := []float64{}
		if n.Node.Children != nil {
			kind = "array"
		}
		children = append(children, childIndices[i]...)
		if !private && n.Node.Key != nil {
			v, e := scalar(n.Node.Key)
			if e != nil {
				return nil, nil, nil, e
			}
			if v.Kind != "string" && v.Kind != "number" && v.Kind != "null" && v.Kind != "undefined" {
				return nil, nil, nil, fmt.Errorf("tree: invalid node key")
			}
			f[fields.Key] = v
		}
		if !private && !n.Node.dataOnly {
			for name, v := range map[string]bool{"disabled": n.Node.Disabled, "disableCheckbox": n.Node.DisableCheckbox} {
				f[name], _ = scalar(v)
			}
		}
		if !private {
			for name, v := range map[string]option.Value[bool]{"checkable": n.Node.Checkable, "selectable": n.Node.Selectable, "isLeaf": n.Node.IsLeaf} {
				if v.IsNull() {
					return nil, nil, nil, fmt.Errorf("tree: %s cannot be null", name)
				}
				if b, ok := v.Get(); ok {
					f[name], _ = scalar(b)
				}
			}
		}
		if !private && n.Node.Class != "" {
			f["className"], _ = scalar(n.Node.Class)
		}
		attrs, e := render.NativeAttributes(n.Node.Attrs)
		if e != nil {
			return nil, nil, nil, e
		}
		if e = render.Attributes(attrs, "id", "class", "style", "role", "draggable"); e != nil {
			return nil, nil, nil, e
		}
		for name, v := range n.Node.Attrs {
			f[name], err = scalar(v)
			if err != nil {
				return nil, nil, nil, err
			}
		}
		n.Node.Attrs = attrs
		customTitle := false
		if n.Title.IsSet() && !private {
			f[fields.Title], err = contentValue(n.Title, fmt.Sprintf("node-%d-title", i))
			if err != nil {
				return nil, nil, nil, err
			}
		}
		if p.TitleRender != nil {
			n.Title = p.TitleRender(n.Node)
			customTitle = true
		} else if !n.Title.IsSet() {
			if v, ok := f[fields.Title]; ok {
				n.Title, err = contentFrom(v)
				if err != nil {
					return nil, nil, nil, err
				}
			}
		}
		if n.Title.Kind() == "view" || n.Title.Kind() == "ref" {
			customTitle = true
		}
		for name, node := range map[string]content.Node{"icon": n.Node.Icon, "switcherIcon": n.Node.SwitcherIcon} {
			if node.IsSet() && !private {
				f[name], err = contentValue(node, fmt.Sprintf("node-%d-%s", i, map[string]string{"icon": "icon", "switcherIcon": "switcher"}[name]))
				if err != nil {
					return nil, nil, nil, err
				}
			}
		}
		if !n.Icon.Truthy() {
			if v, ok := f["icon"]; ok {
				n.Icon, err = contentFrom(v)
				if err != nil {
					return nil, nil, nil, err
				}
			}
			if !n.Icon.Truthy() {
				n.Icon = p.Icon
			}
		}
		if !n.Switcher.Truthy() {
			if v, ok := f["switcherIcon"]; ok {
				n.Switcher, err = contentFrom(v)
				if err != nil {
					return nil, nil, nil, err
				}
			}
			if !n.Switcher.Truthy() {
				n.Switcher = p.SwitcherIcon
			}
		}
		for _, node := range []content.Node{n.Title, n.Icon, n.Switcher, n.Loading, n.Leaf, n.Dragger} {
			if err = node.Validate(); err != nil {
				return nil, nil, nil, err
			}
		}
		wire[i] = protocol.TreeNode{Data: data, Children: children, ChildrenKind: kind, Style: semanticstyles.OrderedStyle("", n.Node.Style), CustomTitle: customTitle, CustomIcon: n.Icon.IsSet(), CustomSwitcher: n.Switcher.IsSet()}
	}
	return flat, wire, roots, nil
}
