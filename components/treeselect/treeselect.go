package treeselect

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/treeselectstyles"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
)

type eventSearch struct{ binding event.Binding[SearchChange] }
type forestNode struct {
	Path             []int
	Node, Value, Key value.Value
	Children         []forestNode
}
type displayInfo struct {
	Disabled, HalfChecked bool
	Path                  []int
	Node, Value, Label    value.Value
}
type presentationView struct {
	EncodedBaseSelect, EncodedTree, EncodedAriaLive json.RawMessage
	MergedTreeData                                  []json.RawMessage
	EncodedDisplayValues                            []json.RawMessage
	Tree                                            *struct{ Props json.RawMessage }
	Empty                                           bool
}
type initialView struct {
	AriaCSS                                                 string
	State, PopupState, TreeSourceState                      json.RawMessage
	Presentation, PopupPresentation, TreeSourcePresentation presentationView
	Forest                                                  []forestNode
	Displays                                                []displayInfo
	Nodes                                                   []forestNode
}
type displaySource struct {
	ID    string
	Value value.Value
	Body  templ.Component
	Tag   bool
	Path  []int
}
type view struct {
	TreeNodes                                                                                  []tree.Node
	ID, InputID, TreeID, TreeRoot, Theme, CSSVar, Hash, Prefix, SelectPrefix, Config, StateKey string
	Semantic                                                                                   protocol.SemanticState
	Wire                                                                                       protocol.TreeSelectConfig
	Initial                                                                                    initialView
	Sources                                                                                    []displaySource
	ByID                                                                                       map[string]content.Node
	TreeBodies                                                                                 map[string]content.Node
	TreeHTML                                                                                   string
	Empty                                                                                      content.Node
	Rendered                                                                                   bool
}

func clone[T any](p Props[T]) Props[T] {
	p.TreeData = freezeNodes(p.TreeData)
	if clear, ok := p.AllowClear.(*ClearOptions); ok && clear != nil {
		p.AllowClear = *clear
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.DropdownStyle = maps.Clone(p.DropdownStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Events = append(p.Events[:0:0], p.Events...)
	return p
}
func resolveBinding[T any](ctx context.Context, binding state.Binding[T]) (*protocol.ValueBinding, *T, error) {
	if !binding.IsSet() {
		return nil, nil, nil
	}
	raw, v, e := binding.Source(control.WithoutField(ctx))
	if e != nil {
		return nil, nil, e
	}
	wire, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	return &wire, &v, e
}
func keyWire(kind string, source keySource) protocol.TreeKeySource {
	return protocol.TreeKeySource{Kind: kind, Codec: source.Codec, Value: source.Value, DefaultValue: source.DefaultValue, Controlled: source.Controlled, Binding: source.Binding}
}
func boolNode(raw any) (content.Node, error) {
	switch v := raw.(type) {
	case nil:
		return content.Node{}, nil
	case bool:
		return content.Bool(v), nil
	case content.Node:
		return v, v.Validate()
	default:
		return content.Node{}, fmt.Errorf("treeselect: expected bool or content.Node; got %T", raw)
	}
}
func simpleMode(raw any) (json.RawMessage, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		return json.Marshal(v)
	case SimpleModeConfig:
		out := map[string]any{}
		for _, field := range []struct {
			name string
			v    option.Value[string]
		}{{"id", v.ID}, {"pId", v.PID}} {
			if field.v.IsNull() {
				return nil, fmt.Errorf("treeselect: SimpleMode property name cannot be null")
			}
			if n, ok := field.v.Get(); ok {
				out[field.name] = n
			}
		}
		if v.RootPID.IsNull() {
			out["rootPId"] = nil
		} else if n, ok := v.RootPID.Get(); ok {
			if n == nil {
				out["rootPId"] = nil
			} else {
				raw, _, e := scalarValue(n)
				if e != nil {
					return nil, e
				}
				out["rootPId"] = raw
			}
		}
		return json.Marshal(out)
	case *SimpleModeConfig:
		if v == nil {
			return nil, nil
		}
		return simpleMode(*v)
	default:
		return nil, fmt.Errorf("treeselect: TreeDataSimpleMode requires bool or SimpleModeConfig")
	}
}
func searchConfig[T any](p Props[T]) (protocol.TreeSelectSearch, option.Value[string], eventSearch, error) {
	out := protocol.TreeSelectSearch{}
	selected := p.SearchValue
	if !selected.IsSet() || selected.IsNull() {
		selected = p.InputValue
	}
	handler := eventSearch{binding: p.OnSearch}
	filter, prop, clear := p.FilterTreeNode, p.TreeNodeFilterProp, p.AutoClearSearchValue
	switch v := p.ShowSearch.(type) {
	case nil:
	case bool:
		out.Enabled = &v
	case SearchConfig:
		enabled := true
		out.Enabled = &enabled
		if v.SearchValue.IsSet() {
			selected = v.SearchValue
		}
		if v.FilterTreeNode != nil {
			filter = v.FilterTreeNode
		}
		if v.TreeNodeFilterProp.IsSet() {
			prop = v.TreeNodeFilterProp
		}
		if v.AutoClearSearchValue.IsSet() {
			clear = v.AutoClearSearchValue
		}
		if v.OnSearch.IsSet() {
			handler.binding = v.OnSearch
		}
	case *SearchConfig:
		if v != nil {
			p.ShowSearch = *v
			return searchConfig(p)
		}
	default:
		return out, selected, handler, fmt.Errorf("treeselect: ShowSearch requires bool or SearchConfig")
	}
	if selected.IsNull() || prop.IsNull() || clear.IsNull() {
		return out, selected, handler, fmt.Errorf("treeselect: search strings and booleans cannot be null")
	}
	if n, ok := prop.Get(); ok {
		out.TreeNodeFilterProp = &n
	}
	if n, ok := clear.Get(); ok {
		out.AutoClearSearchValue = &n
	}
	switch v := filter.(type) {
	case nil:
	case bool:
		out.FilterEnabled = &v
	case expr.Expression:
		if v.IsSet() {
			raw, e := v.JSON(false)
			if e != nil {
				return out, selected, handler, e
			}
			wire, e := protocol.Decode[protocol.Expression]("Expression", raw)
			if e != nil {
				return out, selected, handler, e
			}
			out.Filter = &wire
		}
	default:
		return out, selected, handler, fmt.Errorf("treeselect: FilterTreeNode requires bool or expr.Expression")
	}
	return out, selected, handler, nil
}
func New[T any](p Props[T]) templ.Component { return build(clone(p)) }
func build[T any](frozen Props[T]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		if p.ListHeight.IsNull() || p.ListItemHeight.IsNull() || p.ListItemScrollOffset.IsNull() || p.Virtual.IsNull() || p.MaxCount.IsNull() {
			return fmt.Errorf("treeselect: list dimensions, virtual and MaxCount cannot be null")
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("treeselect: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		inputID, e := control.FieldID(ctx, p.ID)
		if e != nil {
			return e
		}
		requested := ""
		if inputID != "" {
			requested = inputID + "-treeselect"
		}
		id, e := scope.InstanceID(ctx, requested, "treeselect", p.Key)
		if e != nil {
			return e
		}
		if inputID == "" {
			inputID = id + "-input"
		}
		prefix, e := config.Prefix(ctx, "tree-select", p.PrefixCls)
		if e != nil {
			return e
		}
		selectPrefix, e := config.Prefix(ctx, "select", p.PrefixCls)
		if e != nil {
			return e
		}
		treePrefix := selectPrefix + "-tree"
		fields, e := p.FieldNames.resolved()
		if e != nil {
			return e
		}
		data, e := prepareNodes(id, p.TreeData, fields)
		if e != nil {
			return e
		}
		defaults := settings.TreeSelect
		if defaults == nil {
			defaults = &configuration.TreeSelectConfig{}
		}
		if !p.SwitcherIcon.IsSet() {
			p.SwitcherIcon = defaults.SwitcherIcon
		}
		p.NotFoundContent, e = configuration.EmptyContent(ctx, "TreeSelect", p.NotFoundContent)
		if e != nil {
			return e
		}
		if !p.NotFoundContent.IsSet() {
			emptyPrefix, e := config.Prefix(ctx, "empty", "")
			if e != nil {
				return e
			}
			p.NotFoundContent = content.View(empty.New(empty.Props{Image: empty.PresentedImageSimple(), Class: emptyPrefix + "-small"}))
		}
		var zero T
		current, def := p.Value, p.DefaultValue
		if current.IsNull() {
			current = option.Some(zero)
		}
		if def.IsNull() {
			def = option.Some(zero)
		}
		selected, controlled, binding, e := control.Resolve(ctx, current, def, p.Bind, zero)
		if e != nil {
			return e
		}
		valueCodec, raw, e := codec.Encode(selected)
		if e != nil {
			return e
		}
		if binding != nil {
			valueCodec, raw, e = control.BoundValue(scope, binding, valueCodec, "treeselect")
			if e != nil {
				return e
			}
		}
		if p.Value.IsNull() || p.DefaultValue.IsNull() {
			raw = json.RawMessage("null")
		}
		if !controlled && !p.DefaultValue.IsSet() {
			raw = nil
		}
		expanded, e := resolveKeys(ctx, "TreeExpandedKeys", p.TreeExpandedKeys, p.TreeDefaultExpandedKeys, p.BindExpanded)
		if e != nil {
			return e
		}
		loaded, e := resolveKeys(ctx, "TreeLoadedKeys", p.TreeLoadedKeys, KeySet{}, p.BindLoaded)
		if e != nil {
			return e
		}
		search, searchValue, searchEvent, e := searchConfig(p)
		if e != nil {
			return e
		}
		searchBinding, searchBound, e := resolveBinding(ctx, p.BindSearch)
		if e != nil {
			return e
		}
		if searchBinding != nil && searchValue.IsSet() {
			return fmt.Errorf("treeselect: controlled search and BindSearch are mutually exclusive")
		}
		searchText, searchSet := searchValue.Get()
		if searchBound != nil {
			searchText = *searchBound
			searchSet = true
		}
		if p.Open.IsNull() || p.DefaultOpen.IsNull() {
			return fmt.Errorf("treeselect: Open/DefaultOpen cannot be null")
		}
		openBinding, openBound, e := resolveBinding(ctx, p.BindOpen)
		if e != nil {
			return e
		}
		if openBinding != nil && p.Open.IsSet() {
			return fmt.Errorf("treeselect: Open and BindOpen are mutually exclusive")
		}
		openValue, openSet := p.Open.Get()
		if openBound != nil {
			openValue = *openBound
			openSet = true
		}
		condition, initialDisabled, e := control.Condition(ctx, p.DisabledWhen)
		if e != nil {
			return e
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		variant := variantcontext.Resolve(ctx, p.Variant, p.Bordered, defaults.Variant, settings.Variant)
		status := p.Status
		if status == "" && !p.HasStatus {
			if s := control.CurrentStatus(ctx); s != nil {
				status = s.Initial
			}
		}
		semantics, popups, e := semanticStates(ctx, p, defaults, disabled, condition != nil, config.Variant(variant), status)
		if e != nil {
			return e
		}
		semanticState := semantics[0]
		for _, s := range semantics {
			if s.Key == fmt.Sprintf("%t:%s:%s", disabled || initialDisabled, variant, status) {
				semanticState = s
			}
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zeroRuntime := resolved.Effective.ZeroRuntime.Or(false)
		wire := protocol.TreeSelectConfig{BaseRoot: inputID + "-root", TreeRoot: id + "-tree-root", Prefix: prefix, SelectPrefix: selectPrefix, TreePrefix: treePrefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, RootClass: p.RootClass, CallerClass: templ.Classes(defaults.Class, p.Class).String(), Rtl: settings.Direction == config.RTL, ZeroRuntime: zeroRuntime, TreeData: data.Records, FieldNames: fields, ValueCodec: valueCodec, Controlled: controlled, Binding: binding, Multiple: p.Multiple, TreeCheckStrictly: p.TreeCheckStrictly, LabelInValue: p.LabelInValue, Expanded: keyWire("expanded", expanded), Loaded: keyWire("loaded", loaded), TreeDefaultExpandAll: p.TreeDefaultExpandAll, Disabled: disabled, DisabledWhen: condition, Search: search, SearchControlled: searchSet, SearchBinding: searchBinding, OpenControlled: openSet, OpenBinding: openBinding, ListHeight: p.ListHeight.Or(256), Semantics: semantics, Sources: []protocol.TreeSelectSource{}}
		if controlled {
			wire.Value = raw
		} else {
			wire.DefaultValue = raw
		}
		if searchSet {
			wire.SearchValue = &searchText
		}
		if openSet {
			wire.Open = &openValue
		}
		if v, ok := p.DefaultOpen.Get(); ok {
			wire.DefaultOpen = &v
		}
		if v, ok := p.Virtual.Get(); ok {
			wire.Virtual = &v
		} else if v, ok := settings.Virtual.Get(); ok {
			wire.Virtual = &v
		}
		wire.TreeDataSimpleMode, e = simpleMode(p.TreeDataSimpleMode)
		if e != nil {
			return e
		}
		itemHeight, ok := p.ListItemHeight.Get()
		if !ok {
			height, hok := resolved.Token["controlHeightSM"].(float64)
			padding, pok := resolved.Token["paddingXXS"].(float64)
			if !hok || !pok {
				return fmt.Errorf("treeselect: missing default item height token")
			}
			itemHeight = height + padding
		}
		wire.ListItemHeight = itemHeight
		explicitHeight := p.ListItemHeight.IsSet()
		wire.ListItemHeightExplicit = explicitHeight
		if n, ok := p.ListItemScrollOffset.Get(); ok {
			wire.ListItemScrollOffset = &n
		}
		checkable, e := boolNode(p.TreeCheckable)
		if e != nil {
			return e
		}
		wrapperMultiple := checkable.Truthy() || p.Multiple
		wire.Multiple = wrapperMultiple
		if checkable.IsSet() {
			if checkable.Truthy() {
				wire.TreeCheckable = json.RawMessage(fmt.Sprintf(`{"__treeselectNode":true,"type":"span","key":null,"props":{"className":%q}}`, selectPrefix+"-tree-checkbox-inner"))
			} else {
				wire.TreeCheckable, e = nodeJSON(checkable, "checkable")
				if e != nil {
					return e
				}
			}
		}
		icon, e := boolNode(p.TreeIcon)
		if e != nil {
			return e
		}
		if !icon.IsSet() {
			icon = content.Bool(false)
		}
		wire.ShowTreeIcon, e = nodeJSON(icon, "show-tree-icon")
		if e != nil {
			return e
		}
		wire.TreeLine, e = lineJSON(p.TreeLine)
		if e != nil {
			return e
		}
		if p.TreeExpandAction != "" {
			switch p.TreeExpandAction {
			case ExpandNone:
				wire.TreeExpandAction = json.RawMessage("false")
			case ExpandClick, ExpandDoubleClick:
				wire.TreeExpandAction, _ = json.Marshal(p.TreeExpandAction)
			default:
				return fmt.Errorf("treeselect: invalid TreeExpandAction")
			}
		}
		if p.ShowCheckedStrategy != "" {
			if p.ShowCheckedStrategy != ShowAll && p.ShowCheckedStrategy != ShowParent && p.ShowCheckedStrategy != ShowChild {
				return fmt.Errorf("treeselect: invalid checked strategy")
			}
			s := string(p.ShowCheckedStrategy)
			wire.ShowCheckedStrategy = &s
		}
		if p.TreeNodeLabelProp != "" {
			wire.TreeNodeLabelProp = &p.TreeNodeLabelProp
		}
		if n, ok := p.MaxCount.Get(); ok && !(p.ShowCheckedStrategy == ShowAll && !p.TreeCheckStrictly || p.ShowCheckedStrategy == ShowParent) {
			v := float64(n)
			wire.MaxCount = &v
		}
		if configuration.SelectPopupWidthProvided(p.PopupMatchSelectWidth) {
			wire.PopupMatchSelectWidth, _, e = configuration.SelectPopupWidth(p.PopupMatchSelectWidth)
			if e != nil {
				return e
			}
		} else if configuration.SelectPopupWidthProvided(settings.PopupMatchSelectWidth) {
			wire.PopupMatchSelectWidth, _, e = configuration.SelectPopupWidth(settings.PopupMatchSelectWidth)
			if e != nil {
				return e
			}
		}
		wire.NotFoundContent, e = nodeJSON(p.NotFoundContent, "not-found")
		if e != nil {
			return e
		}
		wire.PopupStyle = popups[semanticState.Key]
		if wire.OnChange, e = control.Event(ctx, p.OnChange); e != nil {
			return e
		}
		if wire.OnSelect, e = control.Event(ctx, p.OnSelect); e != nil {
			return e
		}
		if wire.OnDeselect, e = control.Event(ctx, p.OnDeselect); e != nil {
			return e
		}
		if wire.OnSearch, e = control.Event(ctx, searchEvent.binding); e != nil {
			return e
		}
		if wire.OnOpenChange, e = control.Event(ctx, p.OnOpenChange); e != nil {
			return e
		}
		if wire.OnClear, e = control.Event(ctx, p.OnClear); e != nil {
			return e
		}
		if wire.OnTreeExpand, e = control.Event(ctx, p.OnTreeExpand); e != nil {
			return e
		}
		if wire.OnTreeLoad, e = control.Event(ctx, p.OnTreeLoad); e != nil {
			return e
		}
		if wire.LoadData, e = control.Event(ctx, p.LoadData); e != nil {
			return e
		}
		if wire.OnPopupScroll, e = control.Event(ctx, p.OnPopupScroll); e != nil {
			return e
		}
		if p.renderer != nil {
			wire.Renderer, e = p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			if p.renderer.request != nil {
				wire.RenderState = json.RawMessage(p.renderer.request.State)
				wire.RenderContext, e = p.renderer.request.RenderContext.JSON()
				if e != nil {
					return e
				}
			}
		}
		if p.RenderMaxTagPlaceholder != nil && (!wrapperMultiple || p.MaxTagPlaceholder.IsSet()) {
			return fmt.Errorf("treeselect: RenderMaxTagPlaceholder requires multiple mode and replaces MaxTagPlaceholder")
		}
		if p.RenderMaxTagPlaceholder != nil || wrapperMultiple && p.TagRender != nil && p.MaxTagCount != nil {
			enabled := true
			wire.RenderRest = &enabled
		}
		if (p.TreeTitleRender != nil || p.TagRender != nil && wrapperMultiple || p.RenderMaxTagPlaceholder != nil) && p.renderer == nil {
			return fmt.Errorf("treeselect: TreeTitleRender, TagRender and RenderMaxTagPlaceholder require NewRenderer and Version")
		}
		var initial initialView
		if e = run(ctx, "prepare", map[string]any{"config": wire, "semanticKey": semanticState.Key, "id": id}, &initial); e != nil {
			return e
		}
		v := view{ID: id, InputID: inputID, TreeID: id + "-tree", TreeRoot: wire.TreeRoot, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Prefix: prefix, SelectPrefix: selectPrefix, StateKey: render.StateKey(p.ID, p.Key), Semantic: semanticState, Wire: wire, Initial: initial, ByID: map[string]content.Node{}, TreeBodies: map[string]content.Node{}, Empty: p.NotFoundContent, Rendered: p.renderer != nil && p.renderer.request != nil}
		for _, entry := range data.Content {
			v.ByID[entry.ID] = entry.Node
		}
		if e = prepareContent(ctx, p, &v, wrapperMultiple); e != nil {
			return e
		}
		wire = v.Wire
		wire.RenderState = v.Initial.State
		v.Wire = wire
		encoded, e := protocol.Marshal("TreeSelectConfig", wire)
		if e != nil {
			return e
		}
		v.Config = string(encoded)
		if !zeroRuntime && render.FragmentID(ctx) == "" {
			if e = scope.RegisterSharedStyle(treeselectstyles.IDWithIcon(prefix, treePrefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), treeselectstyles.CSSWithIcon(prefix, treePrefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		if _, e = configuration.TokenConsumer(ctx, "TreeSelect"); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-treeselect-aria", id+":motion:treeselect-aria", v.Initial.AriaCSS); e != nil {
			return e
		}
		scope.Require("treeselect")
		if e = render.Attributes(p.Attrs, "id", "class", "style"); e != nil {
			return e
		}
		origin := &popupOrigin{component: popupContent(ctx, p, &v)}
		popup := origin.source()
		if p.PopupRender != nil {
			popup, e = p.PopupRender(roleContext(ctx, Role{Owner: id, PhysicalOwner: id + "-popup", Part: "popup"}), PopupRenderInfo{Origin: popup})
			if e != nil {
				return e
			}
			if popup == nil {
				popup = templ.Raw("")
			}
		}
		customTag := p.TagRender != nil && wrapperMultiple
		frame := selectfamily.Frame{BaseSelect: &selectfamily.BaseSelectFrame{Prefix: prefix, Component: "treeSelect", VariantDefault: string(defaults.Variant), SemanticParts: configuration.TreeSelectSemanticParts(), Owner: id, Initial: v.Initial.Presentation.EncodedBaseSelect, Popup: popup, Semantics: semantics, CustomTag: customTag, RenderDisplay: func(child context.Context, item json.RawMessage, index int) (selectfamily.DisplayContent, error) {
			return displayComponent(child, v, item, index)
		}}}
		if wire.RenderRest != nil {
			if e = configureRest(frame.BaseSelect, p, &v); e != nil {
				return e
			}
		}
		child := selectbox.Props[value.Value]{ID: inputID, Key: p.Key, Class: wire.CallerClass, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Attrs: p.Attrs, Disabled: option.Some(disabled), DisabledWhen: p.DisabledWhen, AllowClear: p.AllowClear, ClearIcon: p.ClearIcon, Prefix: p.Prefix, Suffix: p.Suffix, SuffixIcon: p.SuffixIcon, LoadingIcon: p.LoadingIcon, SearchIcon: p.SearchIcon, RemoveIcon: p.RemoveIcon, NotFoundContent: content.Null(), ShowArrow: p.ShowArrow, Open: p.Open, DefaultOpen: p.DefaultOpen, PopupContainer: p.PopupContainer, PopupClassName: p.PopupClassName, Placement: p.Placement, BindPlacement: p.BindPlacement, MaxTagCount: p.MaxTagCount, MaxTagTextLength: p.MaxTagTextLength, MaxTagPlaceholder: p.MaxTagPlaceholder, Placeholder: p.Placeholder, Size: p.Size, Variant: p.Variant, Bordered: p.Bordered, Status: p.Status, HasStatus: p.HasStatus, AutoFocus: p.AutoFocus, OnFocus: p.OnFocus, OnBlur: p.OnBlur, OnInputKeyDown: p.OnInputKeyDown, Events: p.Events}
		if openSet {
			child.Open = option.Some(openValue)
		}
		if e = controllerTemplate(v).Render(control.WithoutField(ctx), w); e != nil {
			return e
		}
		return selectbox.New(child).Render(selectfamily.With(ctx, frame), w)
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		scope.Require("treeselect-static")
		return nil
	})
}
