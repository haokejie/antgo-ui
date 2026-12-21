package cascader

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/cascaderstyles"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"strconv"
	"strings"
)

type sourceView struct{ Name, Part, Key, HTML string }
type sourceNode struct {
	Route        []int
	Key          string
	Path, Option value.Value
}
type rowView struct {
	Option, Label, Content                        json.RawMessage
	Path                                          json.RawMessage
	PathKey, ClassName                            string
	Leaf, Loading, Checked, HalfChecked, Disabled bool
	DisableCheckbox                               any
	Title                                         *string
	Aria                                          map[string]any
}
type columnView struct {
	ClassName string
	Rows      []rowView
}
type displayView struct {
	Key                          string
	Path, Labels, Options, Label value.Value
	Disabled                     bool
}
type initialView struct {
	State        json.RawMessage
	SearchValue  string
	Displays     []displayView
	Presentation struct {
		EncodedBaseSelect    json.RawMessage
		EncodedDisplayValues []json.RawMessage
		Columns              []columnView
		Empty                bool
		MenusClassName       string
	}
	Nodes []sourceNode
}
type view struct {
	Mode                                                       string
	ID, Theme, CSSVar, Hash, Config, Prefix, Classes, StateKey string
	Panel, Multiple, RTL, Rendered                             bool
	Attrs, FieldRoot                                           templ.Attributes
	Sources                                                    []sourceView
	ByKey                                                      map[string]sourceView
	Initial                                                    initialView
	Semantic                                                   protocol.SemanticState
	Expand, Loading, Empty                                     content.Node
}

func clone[K, T any](p props[K, T]) props[K, T] {
	p.Options = cloneOptions(p.Options)
	if clear, ok := p.AllowClear.(*ClearOptions); ok && clear != nil {
		p.AllowClear = *clear
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.DropdownStyle = maps.Clone(p.DropdownStyle)
	p.PopupMenuColumnStyle = maps.Clone(p.PopupMenuColumnStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Events = append(p.Events[:0:0], p.Events...)
	return p
}
func New[K any](p Props[K]) templ.Component              { return build(clone(p), false, false) }
func Multiple[K any](p MultipleProps[K]) templ.Component { return build(clone(p), true, false) }
func panel[K, T any](p panelProps[K, T]) props[K, T] {
	return props[K, T]{RenderMode: p.RenderMode, ID: p.ID, Class: p.Class, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Key: p.Key, Attrs: p.Attrs, Options: p.Options, FieldNames: p.FieldNames, Value: p.Value, DefaultValue: p.DefaultValue, Bind: p.Bind, Disabled: p.Disabled, DisabledWhen: p.DisabledWhen, ExpandIcon: p.ExpandIcon, LoadingIcon: p.LoadingIcon, NotFoundContent: p.NotFoundContent, CheckStrictly: p.CheckStrictly, ChangeOnSelect: p.ChangeOnSelect, ShowCheckedStrategy: p.ShowCheckedStrategy, ExpandTrigger: p.ExpandTrigger, OptionRender: p.OptionRender, LoadData: p.LoadData, OnChange: p.OnChange, Style: p.Style, ClassNames: p.ClassNames, Styles: p.Styles, ResolveSemantic: p.ResolveSemantic}
}
func Panel[K any](p PanelProps[K]) templ.Component { return build(clone(panel(p)), false, true) }
func MultiplePanel[K any](p MultiplePanelProps[K]) templ.Component {
	return build(clone(panel(p)), true, true)
}

func searchConfig(raw any) (protocol.CascaderSearch, *SearchConfig, error) {
	out := protocol.CascaderSearch{}
	switch v := raw.(type) {
	case nil:
		return out, nil, nil
	case bool:
		out.Enabled = v
		return out, nil, nil
	case SearchConfig:
		out.Enabled = true
		if v.MatchInputWidth.IsNull() || v.AutoClearSearchValue.IsNull() {
			return out, nil, fmt.Errorf("cascader: search booleans cannot be null")
		}
		if x, ok := v.MatchInputWidth.Get(); ok {
			out.MatchInputWidth = &x
		}
		if x, ok := v.AutoClearSearchValue.Get(); ok {
			out.AutoClearSearchValue = &x
		}
		if v.Filter.IsSet() {
			data, e := v.Filter.JSON(false)
			if e != nil {
				return out, nil, e
			}
			x, e := protocol.Decode[protocol.Expression]("Expression", data)
			if e != nil {
				return out, nil, e
			}
			out.Filter = &x
		}
		if v.Sort.IsSet() {
			data, e := v.Sort.JSON(false)
			if e != nil {
				return out, nil, e
			}
			x, e := protocol.Decode[protocol.Expression]("Expression", data)
			if e != nil {
				return out, nil, e
			}
			out.Sort = &x
		}
		if v.Limit != nil {
			data, e := json.Marshal(v.Limit)
			if e != nil {
				return out, nil, e
			}
			if string(data) != "false" {
				var n float64
				if json.Unmarshal(data, &n) != nil {
					return out, nil, fmt.Errorf("cascader: search Limit requires a number or false")
				}
			}
			out.Limit = data
		}
		return out, &v, nil
	case *SearchConfig:
		if v == nil {
			return out, nil, nil
		}
		return searchConfig(*v)
	default:
		return out, nil, fmt.Errorf("cascader: ShowSearch requires bool or SearchConfig")
	}
}

func resolveBinding[T any](ctx context.Context, binding state.Binding[T]) (*protocol.ValueBinding, *T, error) {
	if !binding.IsSet() {
		return nil, nil, nil
	}
	raw, v, e := binding.Source(control.WithoutField(ctx))
	if e != nil {
		return nil, nil, e
	}
	b, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	return &b, &v, e
}
func build[K, T any](frozen props[K, T], multiple, isPanel bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = evaluation.ForRender(ctx)
		p := clone(frozen)
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		resolved, e := configuration.CurrentStyle(ctx)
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
				return fmt.Errorf("cascader: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		inputID := ""
		if !isPanel {
			inputID, e = control.FieldID(ctx, p.ID)
			if e != nil {
				return e
			}
		}
		requested := p.ID
		if !isPanel && inputID != "" {
			requested = inputID + "-cascader"
		}
		id, e := scope.InstanceID(ctx, requested, "cascader", p.Key)
		if e != nil {
			return e
		}
		if !isPanel && inputID == "" {
			inputID = id + "-input"
		}
		prefix, e := config.Prefix(ctx, "cascader", p.PrefixCls)
		if e != nil {
			return e
		}
		selectPrefix, e := config.Prefix(ctx, "select", p.PrefixCls)
		if e != nil {
			return e
		}
		fields, e := p.FieldNames.resolved()
		if e != nil {
			return e
		}
		options, labels, e := prepareOptions(p.Options, fields)
		if e != nil {
			return e
		}
		if p.Suffix.IsSet() {
			p.SuffixIcon = p.Suffix
		}
		defaults := settings.Cascader
		if defaults == nil {
			defaults = &configuration.CascaderConfig{}
		}
		if !isPanel {
			for _, slot := range []struct {
				target *content.Node
				source content.Node
			}{{&p.RemoveIcon, defaults.RemoveIcon}, {&p.SuffixIcon, defaults.SuffixIcon}, {&p.SearchIcon, defaults.SearchIcon}} {
				if !slot.target.IsSet() {
					*slot.target = slot.source
				}
			}
		}
		if !p.ExpandIcon.IsSet() {
			p.ExpandIcon = defaults.ExpandIcon
		}
		if !p.LoadingIcon.IsSet() {
			p.LoadingIcon = defaults.LoadingIcon
		}
		if !p.ExpandIcon.IsSet() {
			name := "right"
			if settings.Direction == config.RTL {
				name = "left"
			}
			p.ExpandIcon = content.View(icons.Builtin(name, nil))
		}
		if !p.LoadingIcon.IsSet() {
			p.LoadingIcon = content.View(icons.Builtin("loading", nil))
		}
		p.NotFoundContent, e = configuration.EmptyContent(ctx, "Cascader", p.NotFoundContent)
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
		search, searchProps, e := searchConfig(p.ShowSearch)
		if e != nil {
			return e
		}
		if isPanel {
			search = protocol.CascaderSearch{}
		}
		if (p.DisplayRender != nil || p.TagRender != nil || p.RenderMaxTagPlaceholder != nil || searchProps != nil && searchProps.Render != nil) && p.renderer == nil {
			return fmt.Errorf("cascader: dynamic display, tag or search rendering requires NewRenderer and Version")
		}
		if p.RenderMaxTagPlaceholder != nil && (!multiple || p.MaxTagPlaceholder.IsSet()) {
			return fmt.Errorf("cascader: RenderMaxTagPlaceholder requires multiple mode and replaces MaxTagPlaceholder")
		}
		var zero T
		given, def := p.Value, p.DefaultValue
		if given.IsNull() {
			given = option.Some(zero)
		}
		if def.IsNull() {
			def = option.Some(zero)
		}
		selected, controlled, binding, e := control.Resolve(ctx, given, def, p.Bind, zero)
		if e != nil {
			return e
		}
		valueCodec, raw, e := codec.Encode(selected)
		if e != nil {
			return e
		}
		if binding != nil {
			valueCodec, raw, e = control.BoundValue(scope, binding, valueCodec, "cascader")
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
		searchBinding, searchBound, e := resolveBinding(ctx, p.BindSearch)
		if e != nil {
			return e
		}
		if searchBinding != nil && p.SearchValue.IsSet() {
			return fmt.Errorf("cascader: SearchValue and BindSearch are mutually exclusive")
		}
		if p.SearchValue.IsNull() {
			return fmt.Errorf("cascader: SearchValue cannot be null")
		}
		searchValue, searchSet := p.SearchValue.Get()
		if searchBound != nil {
			searchValue = *searchBound
			searchSet = true
		}
		openBinding, openBound, e := resolveBinding(ctx, p.BindOpen)
		if e != nil {
			return e
		}
		if openBinding != nil && p.Open.IsSet() {
			return fmt.Errorf("cascader: Open and BindOpen are mutually exclusive")
		}
		if p.Open.IsNull() || p.DefaultOpen.IsNull() {
			return fmt.Errorf("cascader: Open and DefaultOpen cannot be null")
		}
		openValue, openSet := p.Open.Get()
		if openBound != nil {
			openValue = *openBound
			openSet = true
		}
		condition, conditionValue, e := control.Condition(ctx, p.DisabledWhen)
		if e != nil {
			return e
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		strategy := p.ShowCheckedStrategy
		if strategy == "" {
			strategy = ShowParent
		}
		if strategy != ShowParent && strategy != ShowChild {
			return fmt.Errorf("cascader: invalid checked strategy")
		}
		expand := p.ExpandTrigger
		if expand == "" {
			expand = Click
		}
		if expand != Click && expand != Hover {
			return fmt.Errorf("cascader: invalid expand trigger")
		}
		variant := variantcontext.Resolve(ctx, p.Variant, p.Bordered, defaults.Variant, settings.Variant)
		status := p.Status
		if status == "" && !p.HasStatus {
			if s := control.CurrentStatus(ctx); s != nil {
				status = s.Initial
			}
		}
		semanticDefaults := defaults
		if isPanel {
			semanticDefaults = &configuration.CascaderConfig{}
		}
		semantics, e := semanticStates(ctx, p, semanticDefaults, disabled, condition != nil, config.Variant(variant), status)
		if e != nil {
			return e
		}
		selectedSemantic := semantics[0]
		for _, s := range semantics {
			if s.Key == fmt.Sprintf("%t:%s:%s", disabled || conditionValue, variant, status) {
				selectedSemantic = s
			}
		}
		hash := resolved.Hash
		zeroRuntime := resolved.ZeroRuntime
		wire := protocol.CascaderConfig{Panel: isPanel, Multiple: multiple, Options: options, FieldNames: fields, ValueCodec: valueCodec, Controlled: controlled, Binding: binding, Search: search, SearchControlled: searchSet, SearchBinding: searchBinding, OpenControlled: openSet, OpenBinding: openBinding, ShowCheckedStrategy: string(strategy), ChangeOnSelect: p.ChangeOnSelect, ExpandTrigger: string(expand), Disabled: disabled, DisabledWhen: condition, BaseRoot: inputID + "-root", SelectPrefix: selectPrefix, Prefix: prefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, RootClass: p.RootClass, CallerClass: strings.TrimSpace(defaults.Class + " " + p.Class), Rtl: settings.Direction == config.RTL, ZeroRuntime: zeroRuntime, Semantics: semantics, Sources: []protocol.CascaderSource{}}
		if p.CheckStrictly {
			wire.CheckStrictly = &p.CheckStrictly
		}
		wire.NotFoundContent, e = nodeJSON(p.NotFoundContent, "empty")
		if e != nil {
			return e
		}
		if isPanel {
			wire.BaseRoot = ""
			wire.CallerClass = p.Class
		}
		if configuration.SelectPopupWidthProvided(p.PopupMatchSelectWidth) {
			wire.PopupMatchSelectWidth, _, e = configuration.SelectPopupWidth(p.PopupMatchSelectWidth)
			if e != nil {
				return e
			}
		}
		for _, style := range selectedSemantic.Styles {
			if style.Part == "popup.root" {
				wire.PopupStyle = maps.Clone(style.Properties)
			}
		}
		if controlled {
			wire.Value = raw
		} else {
			wire.DefaultValue = raw
		}
		if searchSet {
			wire.SearchValue = &searchValue
		}
		if openSet {
			wire.Open = &openValue
		}
		if v, ok := p.DefaultOpen.Get(); ok {
			wire.DefaultOpen = &v
		}
		if wire.OnChange, e = control.Event(ctx, p.OnChange); e != nil {
			return e
		}
		if wire.OnSearch, e = control.Event(ctx, p.OnSearch); e != nil {
			return e
		}
		if wire.OnOpenChange, e = control.Event(ctx, p.OnOpenChange); e != nil {
			return e
		}
		if wire.OnClear, e = control.Event(ctx, p.OnClear); e != nil {
			return e
		}
		if wire.LoadData, e = control.Event(ctx, p.LoadData); e != nil {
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
		if p.RenderMaxTagPlaceholder != nil || multiple && p.TagRender != nil && p.MaxTagCount != nil {
			enabled := true
			wire.RenderRest = &enabled
		}
		canProject := p.renderer == nil && p.OptionRender == nil && p.DisplayRender == nil && p.TagRender == nil && p.RenderMaxTagPlaceholder == nil && (searchProps == nil || searchProps.Render == nil)
		for _, label := range labels {
			if label.Kind() == "ref" || label.Kind() == "view" || label.Kind() == "builtin" {
				canProject = false
			}
		}
		policy := render.BrowserIf(canProject)
		if canProject && isPanel {
			policy = render.CollectionMode(len(labels), false)
		}
		renderMode, e := render.ResolveMode(p.RenderMode, settings.RenderMode, policy)
		if e != nil {
			return fmt.Errorf("cascader: %w (Go labels and Renderer require Server)", e)
		}
		var initial initialView
		if renderMode == rendering.Server {
			if e = run(ctx, "prepare", map[string]any{"config": wire}, &initial); e != nil {
				return e
			}
			wire.RenderState = initial.State
		} else if !isPanel {
			// BaseSelect needs its scalar input contract, never the full
			// hierarchy. The owning Cascader supplies labels at mount.
			trigger := wire
			trigger.Options = []json.RawMessage{}
			trigger.Value = nil
			trigger.DefaultValue = nil
			if e = run(ctx, "prepare", map[string]any{"config": trigger}, &initial); e != nil {
				return e
			}
		}
		v := view{Mode: string(renderMode), Rendered: p.renderer != nil && p.renderer.request != nil, ID: id, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Prefix: prefix, Panel: isPanel, Multiple: multiple, RTL: wire.Rtl, StateKey: render.StateKey(p.ID, p.Key), Attrs: maps.Clone(p.Attrs), FieldRoot: control.FieldRoot(ctx), ByKey: map[string]sourceView{}, Initial: initial, Semantic: selectedSemantic, Expand: p.ExpandIcon, Loading: p.LoadingIcon, Empty: p.NotFoundContent}
		if e = prepareSources(ctx, p, &v, &wire, labels); e != nil {
			return e
		}
		encoded, e := protocol.Marshal("CascaderConfig", wire)
		if e != nil {
			return e
		}
		v.Config = string(encoded)
		if e = render.Attributes(p.Attrs, "id", "class", "style"); e != nil {
			return e
		}
		if !zeroRuntime && render.FragmentID(ctx) == "" {
			if e = scope.RequireSharedStyle(cascaderstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return cascaderstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); e != nil {
				return e
			}
		}
		if _, e = configuration.TokenConsumer(ctx, "Cascader"); e != nil {
			return e
		}
		scope.Require("cascader")
		if isPanel {
			css, e := semanticstyles.OwnedCSSPriority(id, semantics, 6)
			if e != nil {
				return e
			}
			if e = scope.RegisterStyle(semanticstyles.ID(id), id, css); e != nil {
				return e
			}
			v.Classes = templ.Classes(prefix+"-panel", templ.KV(prefix+"-panel-rtl", wire.Rtl), templ.KV(prefix+"-panel-empty", initial.Presentation.Empty), wire.CallerClass, p.RootClass, selectedSemantic.ClassNames["root"], hash, settings.CSSVar.Key, prefix+"-css-var").String()
			return panelTemplate(v).Render(control.WithoutField(ctx), w)
		}
		origin := &popupOrigin{component: menus(v)}
		popup := origin.source()
		if p.PopupRender != nil {
			popup, e = p.PopupRender(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, PhysicalOwner: id + "-popup", Part: "popup"}), PopupRenderInfo{Origin: popup})
			if e != nil {
				return e
			}
			if popup == nil {
				popup = templ.Raw("")
			}
		}
		frame := selectfamily.Frame{BaseSelect: &selectfamily.BaseSelectFrame{Prefix: prefix, Component: "cascader", VariantDefault: string(defaults.Variant), SemanticParts: configuration.CascaderSemanticParts(), Owner: id, Initial: initial.Presentation.EncodedBaseSelect, Popup: popup, Semantics: semantics, CustomTag: p.TagRender != nil, RenderDisplay: func(child context.Context, item json.RawMessage, index int) (selectfamily.DisplayContent, error) {
			return displayComponent(child, v, item, index)
		}}}
		if wire.RenderRest != nil && wire.RenderContext != nil {
			var shape struct {
				Omitted []json.RawMessage `json:"omitted"`
			}
			if e := json.Unmarshal(wire.RenderContext, &shape); e != nil {
				return e
			}
			frame.BaseSelect.RestKeys = shape.Omitted
		}
		if p.TagRender != nil && multiple {
			frame.BaseSelect.RenderRestTag = func(ctx context.Context, label content.Node) (content.Node, error) {
				role := Role{Owner: id, PhysicalOwner: id + "-rest", Part: "rest"}
				return p.TagRender(context.WithValue(ctx, roleKey{}, role), TagRenderInfo{Label: label, IsMaxTag: true})
			}
		}
		if p.RenderMaxTagPlaceholder != nil {
			frame.BaseSelect.RenderRest = func(ctx context.Context, keys []json.RawMessage) (content.Node, error) {
				displays := make(map[string]displayView, len(initial.Displays))
				for _, display := range initial.Displays {
					displays[display.Key] = display
				}
				omitted := make([]OmittedTag, 0, len(keys))
				for _, raw := range keys {
					var key string
					if err := json.Unmarshal(raw, &key); err != nil {
						return content.Node{}, fmt.Errorf("cascader: invalid collapsed path: %w", err)
					}
					display, ok := displays[key]
					if !ok {
						return content.Node{}, fmt.Errorf("cascader: unknown collapsed path %q", key)
					}
					delete(displays, key)
					label := computedNode(display.Label, labels)
					if body, ok := v.ByKey["display:"+key]; ok {
						label = content.View(templ.Raw(body.HTML))
					}
					omitted = append(omitted, OmittedTag{Path: display.Path, Label: label, Disabled: display.Disabled})
				}
				return p.RenderMaxTagPlaceholder(ctx, omitted)
			}
		}
		loading := p.LoadingIcon
		if !loading.IsSet() {
			loading = content.Null()
		}
		remove := p.RemoveIcon
		if !remove.IsSet() {
			remove = content.View(icons.Builtin("close", nil))
		}
		child := selectbox.Props[value.Value]{ID: inputID, Key: p.Key, Class: wire.CallerClass, RootClass: p.RootClass, PrefixCls: p.PrefixCls, Attrs: p.Attrs, Mode: selectbox.Single, Disabled: option.Some(disabled), DisabledWhen: p.DisabledWhen, AllowClear: p.AllowClear, ClearIcon: p.ClearIcon, Prefix: p.Prefix, SuffixIcon: p.SuffixIcon, LoadingIcon: loading, SearchIcon: p.SearchIcon, RemoveIcon: remove, NotFoundContent: content.Null(), ShowSearch: search.Enabled, SearchValue: option.Some(searchValue), Open: p.Open, DefaultOpen: p.DefaultOpen, PopupMatchSelectWidth: p.PopupMatchSelectWidth, PopupClassName: p.PopupClassName, PopupStyle: p.PopupStyle, Placement: p.Placement, BindPlacement: p.BindPlacement, MaxTagCount: p.MaxTagCount, MaxTagTextLength: p.MaxTagTextLength, MaxTagPlaceholder: p.MaxTagPlaceholder, Placeholder: p.Placeholder, Size: p.Size, Variant: p.Variant, Bordered: p.Bordered, Status: p.Status, HasStatus: p.HasStatus, AutoFocus: p.AutoFocus, OnFocus: p.OnFocus, OnBlur: p.OnBlur, OnInputKeyDown: p.OnInputKeyDown, OnPopupScroll: p.OnPopupScroll, Events: p.Events}
		if multiple {
			child.Mode = selectbox.Multiple
		}
		child.Components = p.Components
		child.PopupContainer = p.PopupContainer
		if openSet {
			child.Open = option.Some(openValue)
		}
		if e = controllerTemplate(v).Render(control.WithoutField(ctx), w); e != nil {
			return e
		}
		return selectbox.New(child).Render(selectfamily.With(ctx, frame), w)
	})
}

func prepareSources[K, T any](ctx context.Context, p props[K, T], v *view, wire *protocol.CascaderConfig, labels map[string]content.Node) error {
	roleContext := func(part string, path value.Value, column, index int) (context.Context, string) {
		owner := v.ID + "-" + part + "-" + strconv.Itoa(len(v.Sources))
		role := Role{Owner: v.ID, PhysicalOwner: owner, Part: part, Path: path, Column: column, OptionIndex: index}
		return context.WithValue(render.WithRegion(control.WithoutField(ctx), owner), roleKey{}, role), owner
	}
	add := func(key, part string, child context.Context, owner string, node content.Node) error {
		if !node.IsSet() {
			return nil
		}
		var body bytes.Buffer
		if e := contents.Render(node, nil).Render(child, &body); e != nil {
			return e
		}
		source := sourceView{Name: owner, Part: part, Key: key, HTML: body.String()}
		v.Sources = append(v.Sources, source)
		v.ByKey[part+":"+key] = source
		wire.Sources = append(wire.Sources, protocol.CascaderSource{Key: key, Part: part, Source: owner})
		return nil
	}
	for _, node := range v.Initial.Nodes {
		route := routeKey(node.Route)
		label, hasLabel := labels[route]
		child, owner := roleContext("option", node.Path, len(node.Route)-1, node.Route[len(node.Route)-1])
		if p.OptionRender != nil {
			n, e := p.OptionRender(child, OptionRenderInfo{Option: node.Option, Path: node.Path, Column: len(node.Route) - 1, OptionIndex: node.Route[len(node.Route)-1]})
			if e != nil {
				return e
			}
			label = n
			if !label.IsSet() {
				label = content.Null()
			}
			hasLabel = true
		}
		if hasLabel && (p.OptionRender != nil || label.Kind() == "view" || label.Kind() == "ref" || label.Kind() == "builtin") {
			part := "label"
			if p.OptionRender != nil {
				part = "option"
			}
			if e := add(node.Key, part, child, owner, label); e != nil {
				return e
			}
		}
		if wire.Search.Enabled {
			for occurrence := 1; occurrence <= len(node.Route); occurrence++ {
				route := routeKey(node.Route[:occurrence])
				label, exists := labels[route]
				if !exists || label.Kind() != "view" && label.Kind() != "ref" && label.Kind() != "builtin" {
					continue
				}
				child, owner := roleContext("search", node.Path, 0, node.Route[len(node.Route)-1])
				role, _ := ContentRole(child)
				role.Occurrence = occurrence - 1
				child = context.WithValue(child, roleKey{}, role)
				if e := add(node.Key+":"+route, "searchLabel", child, owner, label); e != nil {
					return e
				}
			}
		}
		rich := false
		for i := 1; i <= len(node.Route); i++ {
			n, ok := labels[routeKey(node.Route[:i])]
			if ok && (n.Kind() == "view" || n.Kind() == "ref" || n.Kind() == "builtin") {
				rich = true
			}
		}
		if rich && p.DisplayRender == nil {
			child, owner := roleContext("display", node.Path, 0, 0)
			display := content.View(defaultDisplay(v.ID, node.Route, wire.Multiple, labels, wire.Options, wire.FieldNames))
			if e := add(node.Key, "display", child, owner, display); e != nil {
				return e
			}
		}
	}
	for index, display := range v.Initial.Displays {
		if p.DisplayRender != nil {
			child, owner := roleContext("display", display.Path, 0, index)
			node, e := p.DisplayRender(child, DisplayRenderInfo{Labels: display.Labels, SelectedOptions: display.Options, Path: display.Path, Default: computedNode(display.Label, labels)})
			if e != nil {
				return e
			}
			if !node.IsSet() {
				node = content.Null()
			}
			if e = add(display.Key, "display", child, owner, node); e != nil {
				return e
			}
		}

		if p.TagRender != nil && wire.Multiple {
			child, owner := roleContext("tag", display.Path, 0, index)
			var key value.Value
			raw, _ := json.Marshal(protocol.ComputedValue{Kind: "string", Scalar: json.RawMessage(strconv.Quote(display.Key))})
			if e := json.Unmarshal(raw, &key); e != nil {
				return e
			}
			label := computedNode(display.Label, labels)
			if body, ok := v.ByKey["display:"+display.Key]; ok {
				label = content.View(templ.Raw(body.HTML))
			}
			node, e := p.TagRender(child, TagRenderInfo{Label: label, Value: key, Path: display.Path, Disabled: display.Disabled, Closable: !wire.Disabled && !display.Disabled, OnClose: selectfamily.Remove(strings.TrimSuffix(wire.BaseRoot, "-root"), key)})
			if e != nil {
				return e
			}
			if !node.IsSet() {
				node = content.Null()
			}
			if e = add(display.Key, "tag", child, owner, node); e != nil {
				return e
			}
		}
	}
	var searchProps *SearchConfig
	_, searchProps, e := searchConfig(p.ShowSearch)
	if e != nil {
		return e
	}
	if wire.Search.Enabled {
		for column, col := range v.Initial.Presentation.Columns {
			for index, row := range col.Rows {
				if len(row.Option) == 0 {
					continue
				}
				var option map[string]json.RawMessage
				if e := json.Unmarshal(row.Option, &option); e != nil {
					return e
				}
				if _, search := option["__rc_cascader_search_mark__"]; !search {
					continue
				}
				var path value.Value
				if e := run(ctx, "encode", map[string]any{"value": row.Path}, &path); e != nil {
					return e
				}
				if p.OptionRender == nil && (searchProps == nil || searchProps.Render == nil) {
					continue
				}
				child, owner := roleContext("search", path, column, index)
				node := content.View(sourceProjectedNode(row.Content, *v, row.PathKey))
				if p.OptionRender != nil {
					var original value.Value
					if e := run(ctx, "encode", map[string]any{"value": row.Option}, &original); e != nil {
						return e
					}
					var err error
					node, err = p.OptionRender(child, OptionRenderInfo{Option: original, Path: path, Column: column, OptionIndex: index})
					if err != nil {
						return err
					}
				}
				if searchProps != nil && searchProps.Render != nil {
					var options value.Value
					if e := run(ctx, "encode", map[string]any{"value": option["__rc_cascader_search_mark__"]}, &options); e != nil {
						return e
					}
					node, e = searchProps.Render(child, SearchRenderInfo{InputValue: v.Initial.SearchValue, Path: path, Options: options, Default: node})
					if e != nil {
						return e
					}
				}
				if !node.IsSet() {
					node = content.Null()
				}
				searchKeyRaw, _ := json.Marshal([]string{row.PathKey, v.Initial.SearchValue})
				if e := add(string(searchKeyRaw), "search", child, owner, node); e != nil {
					return e
				}
			}
		}
	}
	for _, slot := range []struct {
		part string
		node content.Node
	}{{"expand", v.Expand}, {"loading", v.Loading}, {"empty", v.Empty}} {
		if slot.part != "empty" && !slot.node.Truthy() {
			continue
		}
		child, owner := roleContext(slot.part, value.Value{}, 0, 0)
		if e := add("", slot.part, child, owner, slot.node); e != nil {
			return e
		}
	}
	return nil
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		scope.Require("cascader-static")
		return nil
	})
}
