package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"io"
	"maps"
	"slices"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

type iconForwardKey struct{}
type iconForward struct {
	owner, class string
	states       []string
}

func icon(renderer element.Renderer, p IconProps) content.Node {
	p.Attrs, p.Style = maps.Clone(p.Attrs), maps.Clone(p.Style)
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if renderer == nil {
			return fmt.Errorf("tree: nil icon renderer")
		}
		if err := render.Attributes(p.Attrs, "class", "style"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		forward, _ := ctx.Value(iconForwardKey{}).(iconForward)
		attrs["class"] = join(p.Class, forward.class)
		if len(p.Style) > 0 {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			id, err := scope.InstanceID(ctx, "", "tree-icon", key.Value{})
			if err != nil {
				return err
			}
			owner, part, keys := forward.owner, "tree-icon-"+id, forward.states
			if owner == "" {
				owner, part, keys = id, "root", []string{"static"}
				attrs["data-antgo-semantic-owner"], attrs["data-antgo-semantic-state"] = owner, "static"
			}
			states := make([]protocol.SemanticState, 0, len(keys))
			for _, name := range keys {
				states = append(states, protocol.SemanticState{Key: name, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle(part, p.Style)}})
			}
			css, err := semanticstyles.OwnedCSSPriority(owner, states, 8)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id), owner, css); err != nil {
				return err
			}
			attrs["data-antgo-semantic-part"], attrs["data-antgo-semantic-part-owner"] = part, owner
		}
		result := renderer(attrs, p.Children)
		if result == nil {
			return fmt.Errorf("tree: nil icon component")
		}
		return result.Render(ctx, w)
	}))
}

type rowRenderer struct {
	v     view
	state protocol.SemanticState
	wire  protocol.TreeConfig
	keys  []string
}

func renderBody[K any](_ context.Context, _ Props[K], v view, state protocol.SemanticState, plan treeLayout, nodes []preparedNode, wire protocol.TreeConfig) (body, sources, iconSources templ.Component, err error) {
	r := rowRenderer{v: v, state: state, wire: wire}
	for _, s := range wire.Semantics {
		r.keys = append(r.keys, s.Key)
	}
	if len(plan.All) != len(nodes) {
		return nil, nil, nil, fmt.Errorf("tree: incomplete row plan")
	}
	visible := make(map[int]bool, len(plan.Rows))
	for i, row := range plan.Rows {
		if _, exists := visible[row.Index]; row.Index < 0 || row.Index >= len(nodes) || exists {
			return nil, nil, nil, fmt.Errorf("tree: invalid visible row plan")
		}
		// A row outside the virtual window is prepared in the same source bank as a collapsed row.
		visible[row.Index] = i >= plan.Range.Start && i <= plan.Range.End
	}
	ordered := make([]templ.Component, len(nodes))
	inactive, slots := []templ.Component{}, []templ.Component{}
	seen := make(map[int]bool, len(nodes))
	for _, row := range plan.All {
		if row.Index < 0 || row.Index >= len(nodes) || seen[row.Index] {
			return nil, nil, nil, fmt.Errorf("tree: invalid complete row plan")
		}
		seen[row.Index] = true
		component, unused, e := r.row(row, nodes[row.Index])
		if e != nil {
			return nil, nil, nil, e
		}
		ordered[row.Index] = component
		slots = append(slots, unused...)
		if !visible[row.Index] {
			inactive = append(inactive, component)
		}
	}
	rows := []templ.Component{}
	for i, row := range plan.Rows {
		if i >= plan.Range.Start && i <= plan.Range.End {
			rows = append(rows, ordered[row.Index])
		}
	}
	innerAttrs := r.part("inner")
	innerAttrs["class"], innerAttrs["data-antgo-tree-inner"] = v.Prefix+"-list-holder-inner", v.ID
	inner := tag("div", innerAttrs, render.Group(rows...))
	fillerAttrs := r.part("filler")
	fillerAttrs["data-antgo-tree-filler"] = v.ID
	filler := tag("div", fillerAttrs, inner)
	holderAttrs := r.part("holder")
	holderAttrs["class"], holderAttrs["data-antgo-tree-holder"] = v.Prefix+"-list-holder", v.ID
	listChildren := []templ.Component{tag("div", holderAttrs, filler)}
	for _, bar := range []struct {
		axis, orientation string
		visible           bool
	}{{"v", "vertical", plan.Range.VerticalScrollbar}, {"h", "horizontal", plan.Range.HorizontalScrollbar}} {
		if !bar.visible {
			continue
		}
		a := r.part("scrollbar-" + bar.axis)
		a["class"] = join(v.Prefix+"-list-scrollbar", v.Prefix+"-list-scrollbar-"+bar.orientation, v.Prefix+"-list-scrollbar-visible")
		a["data-antgo-tree-scrollbar"], a["data-antgo-tree-owner"] = bar.axis, v.ID
		thumbAttrs := r.part("scrollbar-" + bar.axis + "-thumb")
		thumbAttrs["class"] = v.Prefix + "-list-scrollbar-thumb"
		listChildren = append(listChildren, tag("div", a, tag("div", thumbAttrs, nil)))
	}
	listAttrs := maps.Clone(v.Attrs)
	if listAttrs == nil {
		listAttrs = templ.Attributes{}
	}
	maps.Copy(listAttrs, r.part("list"))
	listAttrs["id"], listAttrs["role"], listAttrs["class"] = v.ListID, "tree", v.Prefix+"-list"
	listAttrs["data-antgo-tree-owner"] = v.ID
	if wire.Focusable && state.Key != "disabled" {
		listAttrs["tabindex"] = wire.TabIndex
	}
	for _, row := range plan.Rows {
		if row.Active {
			listAttrs["aria-activedescendant"] = r.rowID(row.Index)
			break
		}
	}
	measureAttrs := r.part("measurer")
	measureAttrs["class"], measureAttrs["aria-hidden"], measureAttrs["data-antgo-tree-measurer"] = v.Prefix+"-treenode", "true", v.ID
	measure := tag("div", measureAttrs, tag("div", templ.Attributes{"class": v.Prefix + "-indent"}, tag("div", templ.Attributes{"class": v.Prefix + "-indent-unit"}, nil)))
	builtins := []templ.Component{}
	for _, name := range []string{"caret-down", "plus-square", "minus-square", "file", "folder", "folder-open", "loading", "holder"} {
		builtins = append(builtins, builtinSlot(name, icons.Builtin(name, nil)))
	}
	return render.Group(measure, tag("div", listAttrs, render.Group(listChildren...))), render.Group(append(inactive, slots...)...), render.Group(builtins...), nil
}

func tag(name string, attrs templ.Attributes, child templ.Component) templ.Component {
	return element.HTML(name)(attrs, child)
}
func (r rowRenderer) rowID(index int) string { return r.v.ListID + "-node-" + strconv.Itoa(index) }
func (r rowRenderer) part(name string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": name, "data-antgo-semantic-part-owner": r.v.ID, "data-antgo-tree-owner": r.v.ID}
}
func (r rowRenderer) roleAttrs(name string) templ.Attributes {
	return templ.Attributes{"data-antgo-tree-part": name, "data-antgo-tree-owner": r.v.ID}
}
func (r rowRenderer) nodePart(index int, part, role string) templ.Attributes {
	attrs := r.part("node-" + strconv.Itoa(index) + "-" + part)
	maps.Copy(attrs, r.roleAttrs(role))
	return attrs
}
func (r rowRenderer) content(index int, role string, node content.Node, class string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = context.WithValue(ctx, roleKey{}, Role{Index: index, Part: role})
		ctx = context.WithValue(ctx, iconForwardKey{}, iconForward{owner: r.v.ID, class: class, states: r.keys})
		return contents.Render(node, func(name string) templ.Component { return icons.Builtin(name, nil) }).Render(ctx, w)
	})
}

func (r rowRenderer) row(v nodeView, p preparedNode) (templ.Component, []templ.Component, error) {
	prefix := r.v.Prefix
	used := map[string]bool{}
	role := func(name string, node content.Node, class string) templ.Component {
		used[name] = true
		return r.content(v.Index, name, node, class)
	}
	suffix := "close"
	if v.Expanded {
		suffix = "open"
	}
	record := r.wire.Nodes[v.Index].Data.Object.Fields
	rawClass, err := computedClasses(record["className"])
	if err != nil {
		return nil, nil, err
	}
	classes := []string{rawClass, prefix + "-treenode", r.state.ClassNames["item"]}
	flags := []struct {
		on   bool
		name string
	}{
		{v.Disabled, prefix + "-treenode-disabled"}, {!v.IsLeafDeclared, prefix + "-treenode-switcher-" + suffix},
		{v.Checked, prefix + "-treenode-checkbox-checked"}, {v.HalfChecked, prefix + "-treenode-checkbox-indeterminate"},
		{v.Selected, prefix + "-treenode-selected"}, {v.Loading, prefix + "-treenode-loading"}, {v.Active, prefix + "-treenode-active"},
		{len(v.IsEnd) > 0 && v.IsEnd[len(v.IsEnd)-1], prefix + "-treenode-leaf-last"}, {v.Draggable, prefix + "-treenode-draggable"},
		{v.Dragging, "dragging"}, {v.DropTarget, "drop-target"}, {v.DropContainer, "drop-container"},
		{!v.Disabled && v.DragOver, "drag-over"}, {!v.Disabled && v.DragOverGapTop, "drag-over-gap-top"},
		{!v.Disabled && v.DragOverGapBottom, "drag-over-gap-bottom"}, {v.Filtered, "filter-node"}, {v.Leaf, prefix + "-treenode-leaf"},
	}
	for _, f := range flags {
		if f.on {
			classes = append(classes, f.name)
		}
	}
	attrs := r.part("node-" + strconv.Itoa(v.Index) + "-item")
	attrs["role"], attrs["id"], attrs["class"] = "treeitem", r.rowID(v.Index), join(classes...)
	attrs["data-antgo-tree-node"], attrs["data-antgo-tree-owner"] = strconv.Itoa(v.Index), r.v.ID
	attrs["aria-disabled"], attrs["draggable"] = strconv.FormatBool(v.Disabled), strconv.FormatBool(v.Draggable && !v.Disabled)
	if !v.Leaf {
		attrs["aria-expanded"] = strconv.FormatBool(v.Expanded)
	}
	if v.Selectable && !v.Disabled {
		attrs["aria-selected"] = strconv.FormatBool(v.Selected)
	}
	if v.Checkable && !v.Disabled {
		attrs["aria-checked"] = checked(v.Checked, v.HalfChecked)
	}
	for name, value := range record {
		if !strings.HasPrefix(name, "data-") && !strings.HasPrefix(name, "aria-") {
			continue
		}
		if value.Kind == "undefined" || value.Kind == "null" {
			delete(attrs, name)
			continue
		}
		text, err := attributeText(value)
		if err != nil {
			return nil, nil, err
		}
		attrs[name] = text
	}
	indentUnits := []templ.Component{}
	for i := 0; i < v.Level; i++ {
		class := []string{prefix + "-indent-unit"}
		if i < len(v.IsStart) && v.IsStart[i] {
			class = append(class, prefix+"-indent-unit-start")
		}
		if i < len(v.IsEnd) && v.IsEnd[i] {
			class = append(class, prefix+"-indent-unit-end")
		}
		indentUnits = append(indentUnits, tag("span", templ.Attributes{"class": join(class...)}, nil))
	}
	indentAttrs := r.roleAttrs("indent")
	indentAttrs["class"], indentAttrs["aria-hidden"] = prefix+"-indent", "true"
	children := []templ.Component{tag("span", indentAttrs, render.Group(indentUnits...))}
	if r.wire.Draggable && r.wire.DraggerIcon {
		dragger := icons.Builtin("holder", nil)
		if p.Dragger.IsSet() {
			dragger = role("dragger", p.Dragger, "")
		}
		a := r.roleAttrs("dragger")
		a["class"] = prefix + "-draggable-icon"
		children = append(children, tag("span", a, dragger))
	}
	switcher, omit := r.switcher(v, p, role)
	if !omit {
		a := r.nodePart(v.Index, "itemSwitcher", "switcher")
		state := prefix + "-switcher_" + suffix
		if v.Leaf {
			state = prefix + "-switcher-noop"
		}
		a["class"] = join(prefix+"-switcher", state, r.state.ClassNames["itemSwitcher"])
		children = append(children, tag("span", a, switcher))
	}
	if v.Checkable {
		class := []string{prefix + "-checkbox"}
		if v.Checked {
			class = append(class, prefix+"-checkbox-checked")
		}
		if !v.Checked && v.HalfChecked {
			class = append(class, prefix+"-checkbox-indeterminate")
		}
		if v.Disabled || v.DisableCheckbox {
			class = append(class, prefix+"-checkbox-disabled")
		}
		a := r.roleAttrs("checkbox")
		a["class"], a["role"], a["aria-checked"], a["aria-labelledby"] = join(class...), "checkbox", checked(v.Checked, v.HalfChecked), r.rowID(v.Index)
		if v.Disabled || v.DisableCheckboxDeclared {
			a["aria-disabled"] = strconv.FormatBool(v.Disabled || v.DisableCheckbox)
		}
		children = append(children, tag("span", a, tag("span", templ.Attributes{"class": prefix + "-checkbox-inner"}, nil)))
	}
	selector := []templ.Component{}
	if r.wire.ShowIcon || r.wire.LoadData != nil && v.Loading {
		state := "docu"
		if !v.Leaf {
			state = suffix
		}
		var iconBody templ.Component
		if r.wire.ShowIcon && p.Icon.Truthy() {
			state = "customize"
			iconBody = role("icon", p.Icon, "")
		} else if r.wire.ShowIcon && r.wire.IconKind == "directory" {
			state = "customize"
			name := "folder"
			if v.IsLeafDeclared {
				name = "file"
			} else if v.Expanded {
				name = "folder-open"
			}
			iconBody = icons.Builtin(name, nil)
		}
		class := join(r.state.ClassNames["itemIcon"], prefix+"-iconEle", prefix+"-icon__"+state)
		if state != "customize" && v.Loading {
			class = join(class, prefix+"-icon_loading")
		}
		a := r.nodePart(v.Index, "itemIcon", "icon")
		a["class"] = class
		selector = append(selector, tag("span", a, iconBody))
	}
	var title templ.Component
	if p.Title.IsSet() || r.wire.Nodes[v.Index].CustomTitle {
		title = role("title", p.Title, "")
	} else {
		var err error
		title, err = scalarTitle(v.TitleScalar)
		if err != nil {
			return nil, nil, err
		}
	}
	titleAttrs := r.nodePart(v.Index, "itemTitle", "title")
	titleAttrs["class"] = join(prefix+"-title", r.state.ClassNames["itemTitle"])
	selector = append(selector, tag("span", titleAttrs, title))
	contentState := suffix
	if v.Leaf {
		contentState = "normal"
	}
	contentClass := join(prefix+"-node-content-wrapper", prefix+"-node-content-wrapper-"+contentState)
	if !v.Disabled && (v.Selected || v.Dragging) {
		contentClass = join(contentClass, prefix+"-node-selected")
	}
	contentAttrs := r.roleAttrs("content")
	contentAttrs["class"], contentAttrs["title"] = contentClass, v.TitleText
	children = append(children, tag("span", contentAttrs, render.Group(selector...)))
	unused := []templ.Component{}
	for _, item := range []struct {
		name  string
		node  content.Node
		class string
	}{
		{"icon", p.Icon, ""}, {"switcher", p.Switcher, r.switcherClass()}, {"loading", p.Loading, ""},
		{"leaf", p.Leaf, prefix + "-switcher-line-custom-icon"}, {"dragger", p.Dragger, ""},
	} {
		if item.name == "switcher" && computedTruthy(record["switcherIcon"]) {
			item.class = ""
		}
		if item.node.IsSet() && !used[item.name] {
			unused = append(unused, sourceSlot(strconv.Itoa(v.Index)+"-"+item.name, r.content(v.Index, item.name, item.node, item.class)))
		}
	}
	return tag("div", attrs, render.Group(children...)), unused, nil
}

func checked(value, half bool) string {
	if half {
		return "mixed"
	}
	return strconv.FormatBool(value)
}
func (r rowRenderer) switcherPrefix() string {
	if hasTreeSelectParent(r.wire.Parent) {
		return r.wire.Parent.Source.HookTreePrefix
	}
	return r.v.Prefix
}
func (r rowRenderer) switcherClass() string {
	if r.wire.ShowLine {
		return r.switcherPrefix() + "-switcher-line-icon"
	}
	return r.switcherPrefix() + "-switcher-icon"
}
func (r rowRenderer) switcher(v nodeView, p preparedNode, role func(string, content.Node, string) templ.Component) (templ.Component, bool) {
	prefix := r.switcherPrefix()
	// rc-tree gives a truthy per-node switcher directly to its wrapper; Antd's global renderer is bypassed.
	if computedTruthy(r.wire.Nodes[v.Index].Data.Object.Fields["switcherIcon"]) {
		return role("switcher", p.Switcher, ""), false
	}
	if v.Loading {
		if r.wire.CustomLoadingIcon {
			return role("loading", p.Loading, ""), false
		}
		return icons.Builtin("loading", templ.Attributes{"class": prefix + "-switcher-loading-icon"}), false
	}
	if v.Leaf {
		if !r.wire.ShowLine || r.wire.LeafIcon == "none" {
			return nil, false
		}
		switch r.wire.LeafIcon {
		case "line":
			return tag("span", templ.Attributes{"class": prefix + "-switcher-leaf-line"}, nil), false
		case "file":
			return icons.Builtin("file", templ.Attributes{"class": prefix + "-switcher-line-icon"}), false
		case "custom":
			return role("leaf", p.Leaf, prefix+"-switcher-line-custom-icon"), false
		}
	}
	switch r.wire.SwitcherKind {
	case "false":
		return nil, true
	case "null":
		return nil, false
	case "custom":
		return role("switcher", p.Switcher, r.switcherClass()), false
	}
	name := "caret-down"
	if r.wire.ShowLine {
		name = "plus-square"
		if v.Expanded {
			name = "minus-square"
		}
	}
	return icons.Builtin(name, templ.Attributes{"class": r.switcherClass()}), false
}

func scalarTitle(value protocol.ComputedValue) (templ.Component, error) {
	if err := computed.Validate(value, 0); err != nil {
		return nil, err
	}
	switch value.Kind {
	case "undefined", "null", "boolean":
		return nil, nil
	case "string":
		var text string
		if err := json.Unmarshal(value.Scalar, &text); err != nil {
			return nil, err
		}
		return templ.Raw(templ.EscapeString(text)), nil
	case "number":
		n, err := computed.Number(*value.Number)
		if err != nil {
			return nil, err
		}
		return templ.Raw(themeengine.NumberString(n)), nil
	case "array":
		children := []templ.Component{}
		for i := 0; i < value.Array.Length; i++ {
			item, ok := value.Array.Items[strconv.Itoa(i)]
			if !ok {
				continue
			}
			child, err := scalarTitle(item)
			if err != nil {
				return nil, err
			}
			children = append(children, child)
		}
		return render.Group(children...), nil
	default:
		return nil, fmt.Errorf("tree: non-renderable title data requires content.Node")
	}
}

func computedTruthy(value protocol.ComputedValue) bool {
	switch value.Kind {
	case "", "undefined", "null":
		return false
	case "boolean":
		return string(value.Scalar) == "true"
	case "string":
		var text string
		_ = json.Unmarshal(value.Scalar, &text)
		return text != ""
	case "number":
		if value.Number == nil {
			return false
		}
		n, err := computed.Number(*value.Number)
		return err == nil && n != 0 && n == n
	default:
		return true
	}
}

func computedClasses(value protocol.ComputedValue) (string, error) {
	if !computedTruthy(value) {
		return "", nil
	}
	switch value.Kind {
	case "string", "number":
		return attributeText(value)
	case "array":
		classes := []string{}
		for i := 0; i < value.Array.Length; i++ {
			item, ok := value.Array.Items[strconv.Itoa(i)]
			if !ok {
				continue
			}
			class, err := computedClasses(item)
			if err != nil {
				return "", err
			}
			classes = append(classes, class)
		}
		return join(classes...), nil
	case "object":
		classes := []string{}
		for _, name := range slices.Sorted(maps.Keys(value.Object.Fields)) {
			if computedTruthy(value.Object.Fields[name]) {
				classes = append(classes, name)
			}
		}
		return join(classes...), nil
	default:
		return "", nil
	}
}

func attributeText(value protocol.ComputedValue) (string, error) {
	switch value.Kind {
	case "", "undefined":
		return "undefined", nil
	case "null":
		return "null", nil
	case "string":
		var text string
		err := json.Unmarshal(value.Scalar, &text)
		return text, err
	case "boolean":
		return string(value.Scalar), nil
	case "number":
		if value.Number == nil {
			return "", fmt.Errorf("tree: missing number")
		}
		n, err := computed.Number(*value.Number)
		if err != nil {
			return "", err
		}
		return themeengine.NumberString(n), nil
	case "array":
		parts := make([]string, value.Array.Length)
		for i := range parts {
			item, ok := value.Array.Items[strconv.Itoa(i)]
			if !ok || item.Kind == "null" || item.Kind == "undefined" {
				continue
			}
			text, err := attributeText(item)
			if err != nil {
				return "", err
			}
			parts[i] = text
		}
		return strings.Join(parts, ","), nil
	case "object":
		return "[object Object]", nil
	default:
		return "", fmt.Errorf("tree: invalid attribute value")
	}
}
