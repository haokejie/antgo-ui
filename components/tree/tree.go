package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/treestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/treefamily"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"strings"

	"github.com/a-h/templ"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("tree-static")
		return nil
	})
}
func NewDirectory[K any](p Props[K]) templ.Component { p.directory = true; return New(p) }
func New[K any](props Props[K]) templ.Component {
	frozen, freezeErr := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if freezeErr != nil {
			return freezeErr
		}
		ctx, parentFrame, err := treefamily.Consume(ctx)
		if err != nil {
			return err
		}
		var parent *protocol.TreeParentConfig
		var parentView parentPreparation
		if parentFrame != nil {
			parent, parentView, err = prepareParent(ctx, parentFrame)
			if err != nil {
				return err
			}
		}
		legacyParent := hasTreeSelectParent(parent)
		p, err := cloneProps(frozen)
		if err != nil {
			return err
		}
		if parent != nil {
			applyParent(&p, parentView)
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("tree: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		listID, err := scope.InstanceID(ctx, p.ID, "tree", p.Key)
		if err != nil {
			return err
		}
		id := listID + "-root"
		if legacyParent && (parent.Source.TreeRoot != id || parent.SemanticOwner != parent.Source.BaseRoot) {
			return fmt.Errorf("tree: private parent does not address this Tree")
		}
		if parent != nil && !legacyParent && parent.SemanticOwner != id {
			return fmt.Errorf("tree: Table parent does not address this Tree")
		}
		if err = scope.ClaimID(id); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if !legacyParent {
			if _, err = configuration.TokenConsumer(ctx, "Tree"); err != nil {
				return err
			}
		}
		prefix, err := config.Prefix(ctx, "tree", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Tree
		if legacyParent {
			defaults = nil
		}
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		for name, v := range map[string]option.Value[bool]{"Disabled": p.Disabled, "Selectable": p.Selectable, "DefaultExpandParent": p.DefaultExpandParent, "ShowIcon": p.ShowIcon, "BlockNode": p.BlockNode, "Virtual": p.Virtual, "Focusable": p.Focusable, "Motion": p.Motion} {
			if v.IsNull() {
				return fmt.Errorf("tree: %s cannot be null", name)
			}
		}
		if p.TabIndex.IsNull() {
			return fmt.Errorf("tree: TabIndex cannot be null")
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		condition, conditionDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		boundChecked, err := checkedBindingSet[K](p.BindChecked)
		if err != nil {
			return err
		}
		if (p.BindExpanded.IsSet() || p.BindSelected.IsSet() || p.BindLoaded.IsSet() || boundChecked) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("tree: bound keys with Go semantic callbacks require controlled Region rendering")
		}
		if p.ShowIcon.IsSet() && p.ShowIconWhen.IsSet() {
			return fmt.Errorf("tree: ShowIcon and ShowIconWhen are mutually exclusive")
		}
		iconWhen, initialIcon, err := control.Condition(ctx, p.ShowIconWhen)
		if err != nil {
			return err
		}
		if iconWhen != nil {
			p.ShowIcon = option.Some(initialIcon)
		}
		p.ShowIcon = option.Some(p.ShowIcon.Or(p.directory))
		p.BlockNode = option.Some(p.BlockNode.Or(p.directory))
		p.Selectable = option.Some(p.Selectable.Or(true))
		states, err := semanticStates(ctx, p, defaults, disabled)
		if err != nil {
			return err
		}
		if legacyParent {
			states = parentView.Semantics
		}
		state := states[0]
		if disabled || conditionDisabled {
			state = states[1]
		}
		fields := protocol.TreeFieldNames{Title: p.FieldNames.Title, Key: p.FieldNames.Key, Children: p.FieldNames.Children}
		if fields.Title == "" {
			fields.Title = "title"
		}
		if fields.Key == "" {
			fields.Key = "key"
		}
		if fields.Children == "" {
			fields.Children = "children"
		}
		if fields.Title == fields.Key || fields.Title == fields.Children || fields.Key == fields.Children {
			return fmt.Errorf("tree: field names must be distinct")
		}
		keyCodec, err := codec.For[K]()
		if err != nil {
			return err
		}
		if keyCodec.Kind != "string" && keyCodec.Kind != "number" && keyCodec.Kind != "value" {
			return fmt.Errorf("tree: K must encode a string, number or value.Value")
		}
		expanded, err := keysSource(ctx, "expanded", p.ExpandedKeys, p.DefaultExpandedKeys, p.BindExpanded)
		if err != nil {
			return err
		}
		selected, err := keysSource(ctx, "selected", p.SelectedKeys, p.DefaultSelectedKeys, p.BindSelected)
		if err != nil {
			return err
		}
		checked, err := checkedSource(ctx, p)
		if err != nil {
			return err
		}
		loaded, err := keysSource(ctx, "loaded", p.LoadedKeys, option.Value[[]K]{}, p.BindLoaded)
		if err != nil {
			return err
		}
		showLine, leafKind, leaf, err := lineOptions(p.ShowLine)
		if err != nil {
			return err
		}
		var line LineConfig
		switch definition := p.ShowLine.(type) {
		case LineConfig:
			line = definition
		case *LineConfig:
			if definition != nil {
				line = *definition
			}
		}
		lineWhen, initialLine, err := control.Condition(ctx, line.VisibleWhen)
		if err != nil {
			return err
		}
		if lineWhen != nil {
			showLine = initialLine
		}
		var leafBinding *protocol.ValueBinding
		if line.BindLeafIcon.IsSet() {
			if leafKind != "custom" {
				return fmt.Errorf("tree: BindLeafIcon requires custom ShowLeafIcon content")
			}
			leafKind, leafBinding, err = control.Appearance(ctx, "tree", "LeafIcon", "", line.BindLeafIcon, "file", "line", "custom")
			if err != nil {
				return err
			}
		}
		if (lineWhen != nil || iconWhen != nil || leafBinding != nil) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet() || parent != nil) {
			return fmt.Errorf("tree: local icon options require an independent tree without Go semantic callbacks")
		}
		draggable, draggerVisible, dragger, predicate, err := dragOptions(p.Draggable)
		if err != nil {
			return err
		}
		nodes, nodeWire, roots, err := prepareNodes(ctx, p, fields, leaf, dragger, parent)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		action := p.ExpandAction
		if action == "" {
			action = "none"
			if p.directory {
				action = "click"
			}
		}
		if action != "none" && action != "click" && action != "doubleClick" {
			return fmt.Errorf("tree: invalid ExpandAction")
		}
		iconKind := "none"
		if p.directory {
			iconKind = "directory"
		}
		if p.Icon.IsSet() {
			iconKind = "custom"
		}
		switcherKind := "default"
		if p.SwitcherIcon.IsSet() {
			switcherKind = "custom"
			if p.SwitcherIcon.Kind() == "null" {
				switcherKind = "null"
			}
			if p.SwitcherIcon.Kind() == "bool" && !p.SwitcherIcon.BoolValue() {
				switcherKind = "false"
			}
		}
		hash := resolved.Hash
		wire := protocol.TreeConfig{RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: resolved.ZeroRuntime, Rtl: settings.Direction == config.RTL, Directory: p.directory, Nodes: nodeWire, Roots: roots, FieldNames: fields, KeyCodec: keyCodec, Sources: []protocol.TreeKeySource{expanded, selected, checked, loaded}, Disabled: disabled, Checkable: p.Checkable, CheckStrictly: p.CheckStrictly, Multiple: p.Multiple, Selectable: p.Selectable.Or(true), DefaultExpandAll: p.DefaultExpandAll, DefaultExpandParent: p.DefaultExpandParent.Or(true), AutoExpandParent: p.AutoExpandParent, ShowIcon: p.ShowIcon.Or(p.directory), BlockNode: p.BlockNode.Or(p.directory), ShowLine: showLine, LeafIcon: leafKind, IconKind: iconKind, SwitcherKind: switcherKind, CustomLoadingIcon: p.SwitcherLoadingIcon.Kind() == "view" || p.SwitcherLoadingIcon.Kind() == "ref", Draggable: draggable, DraggerIcon: draggerVisible, ExpandAction: action, Virtual: p.Virtual.Or(settings.Virtual.Or(true)), Focusable: p.Focusable.Or(true), TabIndex: float64(p.TabIndex.Or(0)), Motion: p.Motion.Or(true), Semantics: states, ListStyle: semanticstyles.OrderedStyle("list", defaults.Style, p.Style), Events: events, Warnings: []protocol.DevWarning{}, DisabledWhen: condition}
		if p.BindHighlight.IsSet() {
			raw, _, err := p.BindHighlight.Source(ctx)
			if err != nil {
				return err
			}
			binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if err != nil {
				return err
			}
			if err = control.ValidateStringBinding(ctx, &binding, "tree"); err != nil {
				return err
			}
			wire.HighlightBinding = &binding
		}
		wire.ShowIconWhen, wire.ShowLineWhen, wire.LeafIconBinding = iconWhen, lineWhen, leafBinding
		wire.Parent = parent
		if parent != nil {
			wire.Rtl = parentView.RTL
			wire.ShowLine = parentView.ShowLine
		}
		for name, v := range map[string]option.Value[float64]{"height": p.Height, "itemHeight": p.ItemHeight, "scrollWidth": p.ScrollWidth, "itemScrollOffset": p.ItemScrollOffset} {
			if v.IsNull() {
				return fmt.Errorf("tree: %s cannot be null", name)
			}
			if n, ok := v.Get(); ok {
				if math.IsNaN(n) || math.IsInf(n, 0) {
					return fmt.Errorf("tree: %s must be finite", name)
				}
				switch name {
				case "height":
					wire.Height = &n
				case "itemHeight":
					wire.ItemHeight = &n
				case "scrollWidth":
					wire.ScrollWidth = &n
				case "itemScrollOffset":
					wire.ItemScrollOffset = &n
				}
			}
		}
		if p.ActiveKey.IsSet() {
			if p.ActiveKey.IsNull() {
				wire.ActiveKey = json.RawMessage(`null`)
			} else {
				n, _ := p.ActiveKey.Get()
				_, wire.ActiveKey, err = codec.Encode(n)
				if err != nil {
					return err
				}
			}
		}
		wire.NodeDraggable = predicate
		wire.AllowDrop, err = expression(p.AllowDrop)
		if err != nil {
			return err
		}
		wire.FilterTreeNode, err = expression(p.FilterTreeNode)
		if err != nil {
			return err
		}
		if err = bindEvents(ctx, p, &wire); err != nil {
			return err
		}
		tokenDomain := "Tree"
		if legacyParent {
			tokenDomain = "TreeSelect"
		}
		titleHeight, ok := resolved.Components[tokenDomain]["titleHeight"].(float64)
		if !ok {
			return fmt.Errorf("tree: missing numeric titleHeight token")
		}
		if titleHeight == 0 {
			titleHeight, ok = resolved.Token["controlHeightSM"].(float64)
			if !ok {
				return fmt.Errorf("tree: missing numeric controlHeightSM token")
			}
		}
		paddingXS, ok := resolved.Token["paddingXS"].(float64)
		if !ok {
			return fmt.Errorf("tree: missing numeric paddingXS token")
		}
		itemHeight := paddingXS/2 + titleHeight
		if wire.ItemHeight != nil {
			itemHeight = *wire.ItemHeight
		}

		eligible := parent == nil && !draggable && !wire.CustomLoadingIcon && wire.LeafIcon != "custom" && wire.IconKind != "custom" && wire.SwitcherKind != "custom"
		for i, node := range nodeWire {
			if node.CustomTitle || node.CustomSwitcher || node.CustomIcon || len(nodes[i].Node.Attrs) > 0 {
				eligible = false
			}
			for name := range node.Data.Object.Fields {
				if strings.HasPrefix(name, "data-") || strings.HasPrefix(name, "aria-") {
					eligible = false
				}
			}
		}
		policy := render.ServerOnly
		if eligible {
			policy = render.CollectionMode(len(nodes), wire.Virtual && wire.Height != nil)
		}
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, policy)
		if err != nil {
			return fmt.Errorf("tree: %w (custom Go slots, attributes, drag handles and parent controls require Server)", err)
		}
		var plan treeLayout
		if mode == rendering.Browser {
			if err = validateBrowserKeys(wire); err != nil {
				return err
			}
		} else {
			plan, err = evaluate(ctx, map[string]any{"id": id, "config": wire, "itemHeight": itemHeight, "disabled": disabled || conditionDisabled})
			if err != nil {
				return err
			}
			for _, row := range plan.All {
				if err = validateNodeKey(keyCodec, row.Key); err != nil {
					return err
				}
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id), id, plan.CSS); err != nil {
				return err
			}
		}
		if !legacyParent && !wire.ZeroRuntime && render.FragmentID(ctx) == "" {
			if err = scope.RequireSharedStyle(treestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return treestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); err != nil {
				return err
			}
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style", "role", "tabindex"); err != nil {
			return err
		}
		encoded, err := protocol.Marshal("TreeConfig", wire)
		if err != nil {
			return err
		}
		baseParts := []string{prefix, defaults.Class, p.Class, p.RootClass}
		for _, entry := range []struct {
			on   bool
			name string
		}{{!legacyParent && !wire.ShowIcon && iconWhen == nil, "icon-hide"}, {wire.BlockNode, "block-node"}, {!wire.Selectable, "unselectable"}, {wire.Rtl, "rtl"}, {p.directory, "directory"}, {showLine && lineWhen == nil, "show-line"}} {
			if entry.on {
				baseParts = append(baseParts, prefix+"-"+entry.name)
			}
		}
		base := join(baseParts...)
		classes := []string{base, hash, settings.CSSVar.Key, state.ClassNames["root"]}
		if legacyParent {
			classes = []string{base, state.ClassNames["root"]}
		}
		if lineWhen != nil && showLine {
			classes = append(classes, prefix+"-show-line")
		}
		if iconWhen != nil && !wire.ShowIcon {
			classes = append(classes, prefix+"-icon-hide")
		}
		if disabled || conditionDisabled {
			classes = append(classes, prefix+"-disabled")
		}
		v := view{Mode: string(mode), Consumer: !legacyParent, ID: id, ListID: listID, Prefix: prefix, Theme: themeID, Hash: hash, CSSVar: settings.CSSVar.Key, Base: base, Class: join(classes...), StateKey: render.StateKey(listID, p.Key), Config: string(encoded), SemanticKey: state.Key, Attrs: attrs}
		v.Body, v.Sources, v.Icons, err = renderBody(ctx, p, v, state, plan, nodes, wire)
		if err != nil {
			return err
		}
		scope.Require("tree")
		return rootTemplate(v).Render(control.WithoutField(ctx), w)
	})
}
func join(parts ...string) string {
	out := []string{}
	for _, s := range parts {
		if s != "" {
			out = append(out, s)
		}
	}
	return strings.Join(out, " ")
}
func lineOptions(raw any) (bool, string, content.Node, error) {
	var leaf any
	switch v := raw.(type) {
	case nil:
		return false, "none", content.Node{}, nil
	case bool:
		if !v {
			return false, "none", content.Node{}, nil
		}
	case LineConfig:
		leaf = v.ShowLeafIcon
	case *LineConfig:
		if v == nil {
			return false, "none", content.Node{}, nil
		}
		leaf = v.ShowLeafIcon
	default:
		return false, "", content.Node{}, fmt.Errorf("tree: ShowLine requires bool or LineConfig")
	}
	switch v := leaf.(type) {
	case nil:
		return true, "line", content.Node{}, nil
	case bool:
		if v {
			return true, "file", content.Node{}, nil
		}
		return true, "line", content.Node{}, nil
	case content.Node:
		if v.Kind() == "bool" {
			return lineOptions(LineConfig{ShowLeafIcon: v.BoolValue()})
		}
		if !v.Truthy() {
			return true, "line", content.Node{}, nil
		}
		return true, "custom", v, nil
	case templ.Component:
		return true, "custom", content.View(v), nil
	default:
		return false, "", content.Node{}, fmt.Errorf("tree: ShowLeafIcon requires bool or content.Node")
	}
}
func dragOptions(raw any) (bool, bool, content.Node, *protocol.Expression, error) {
	var config DraggableConfig
	switch v := raw.(type) {
	case nil:
		return false, false, content.Node{}, nil, nil
	case bool:
		if !v {
			return false, false, content.Node{}, nil, nil
		}
	case DraggableConfig:
		config = v
	case *DraggableConfig:
		if v == nil {
			return false, false, content.Node{}, nil, nil
		}
		config = *v
	default:
		return false, false, content.Node{}, nil, fmt.Errorf("tree: Draggable requires bool or DraggableConfig")
	}
	predicate, err := expression(config.NodeDraggable)
	if err != nil {
		return false, false, content.Node{}, nil, err
	}
	visible := !(config.Icon.Kind() == "bool" && !config.Icon.BoolValue())
	return true, visible, config.Icon, predicate, nil
}
func bindEvents[K any](ctx context.Context, p Props[K], wire *protocol.TreeConfig) error {
	var err error
	if wire.OnExpand, err = control.Event(ctx, p.OnExpand); err != nil {
		return err
	}
	if wire.OnSelect, err = control.Event(ctx, p.OnSelect); err != nil {
		return err
	}
	if wire.OnCheck, err = control.Event(ctx, p.OnCheck); err != nil {
		return err
	}
	if wire.OnLoad, err = control.Event(ctx, p.OnLoad); err != nil {
		return err
	}
	if wire.LoadData, err = control.Event(ctx, p.LoadData); err != nil {
		return err
	}
	if wire.OnDrop, err = control.Event(ctx, p.OnDrop); err != nil {
		return err
	}
	if wire.OnActiveChange, err = control.Event(ctx, p.OnActiveChange); err != nil {
		return err
	}
	for _, v := range []struct {
		b      event.Binding[MouseInfo[K]]
		target **protocol.Binding
	}{{p.OnClick, &wire.OnClick}, {p.OnDoubleClick, &wire.OnDoubleClick}, {p.OnMouseEnter, &wire.OnMouseEnter}, {p.OnMouseLeave, &wire.OnMouseLeave}, {p.OnRightClick, &wire.OnRightClick}} {
		if *v.target, err = control.Event(ctx, v.b); err != nil {
			return err
		}
	}
	for _, v := range []struct {
		b      event.Binding[DragInfo[K]]
		target **protocol.Binding
	}{{p.OnDragStart, &wire.OnDragStart}, {p.OnDragEnter, &wire.OnDragEnter}, {p.OnDragOver, &wire.OnDragOver}, {p.OnDragLeave, &wire.OnDragLeave}, {p.OnDragEnd, &wire.OnDragEnd}} {
		if *v.target, err = control.Event(ctx, v.b); err != nil {
			return err
		}
	}
	for _, v := range []struct {
		b      event.Binding[event.DOMEvent]
		target **protocol.Binding
	}{{p.OnFocus, &wire.OnFocus}, {p.OnBlur, &wire.OnBlur}, {p.OnKeyDown, &wire.OnKeyDown}, {p.OnMouseDown, &wire.OnMouseDown}, {p.OnContextMenu, &wire.OnContextMenu}, {p.OnScroll, &wire.OnScroll}} {
		if *v.target, err = control.Event(ctx, v.b); err != nil {
			return err
		}
	}
	return nil
}
