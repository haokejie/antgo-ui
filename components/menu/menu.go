package menu

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/layoutcontext"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/menustyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"slices"
	"strconv"
	"unicode/utf16"
)

type itemView struct {
	Prepared                       preparedItem
	Attrs                          templ.Attributes
	Icon, ItemIcon, Expand         content.Node
	ItemIconVariant, ExpandVariant *iconVariant
	Tooltip                        templ.Component
	Shell                          templ.Component
	Disabled                       bool
	Adopts                         bool
	Initialized                    bool
	IconsReady                     bool
	Initialize                     func() error
}
type iconVariant struct {
	active bool
	other  content.Node
}
type view struct {
	Primitive                                                             bool
	TooltipPossible                                                       bool
	Props                                                                 Props
	ID, Prefix, Theme, CSSVar, Hash, Class, CallerClass, Config, StateKey string
	Attrs                                                                 templ.Attributes
	Items                                                                 []itemView
	Roots                                                                 []int
	Selected, Open                                                        []string
	Collapsed, Disabled, DynamicCollapsed                                 bool
	State                                                                 protocol.SemanticState
	States                                                                []protocol.SemanticState
	Sources                                                               []templ.Component
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, freezeError := cloneProps(props)
	nodes := slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if freezeError != nil {
			return freezeError
		}
		p, err := cloneProps(frozen)
		if err != nil {
			return err
		}
		ctx, override := menucontext.Consume(ctx)
		if err = menucontext.Validate(override); err != nil {
			return err
		}
		declaredMode := p.Mode
		p.declaredMode = p.Mode
		if override != nil {
			if override.Mode != "" {
				p.Mode = Mode(override.Mode)
				p.declaredMode = p.Mode
			}
			if !p.Selectable.IsSet() && override.Selectable != nil {
				p.Selectable = option.Some(*override.Selectable)
			}
			p.ClassNames = maps.Clone(override.ClassNames)
			p.Styles, p.ResolveSemantic = nil, nil
			if p.ExpandIcon == nil && override.ExpandIcon.IsSet() {
				p.ExpandIcon = override.ExpandIcon
			}
		}
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if p.Items == nil {
			p.Items, err = collectChildren(ctx, nodes, slot)
			if err != nil {
				return err
			}
		}
		if p.Mode == "" {
			p.Mode = Vertical
		}
		if p.Theme == "" {
			p.Theme = Light
		}
		if p.TriggerSubMenuAction == "" {
			p.TriggerSubMenuAction = Hover
		}
		items, roots, err := prepareItems(p.Items)
		if err != nil {
			return err
		}
		if err = validate(p, items); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		primitive := override != nil && override.Primitive
		if primitive {
			for _, item := range items {
				if item.Kind != MenuItem || item.Parent >= 0 {
					return fmt.Errorf("menu: primitive candidates require flat items")
				}
			}
			if p.BindSelectedKeys.IsSet() || p.BindOpenKeys.IsSet() {
				return fmt.Errorf("menu: primitive candidates cannot bind menu keys")
			}
			p.Tooltip = false
		}
		if !primitive {
			if _, err = configuration.TokenConsumer(ctx, "Menu"); err != nil {
				return err
			}
		}
		defaults := settings.Menu
		if defaults == nil || primitive {
			defaults = &config.MenuConfig{}
		}
		p.rtl = settings.Direction == config.RTL && (override == nil || !override.OmitDirection)
		if (p.BindSelectedKeys.IsSet() || p.BindOpenKeys.IsSet()) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("menu: bound keys with Go semantic callbacks require controlled Region rendering")
		}
		selected, err := resolveKeys(ctx, p.SelectedKeys, p.DefaultSelectedKeys, p.BindSelectedKeys)
		if err != nil {
			return err
		}
		opened, err := resolveKeys(ctx, p.OpenKeys, p.DefaultOpenKeys, p.BindOpenKeys)
		if err != nil {
			return err
		}
		condition, conditionDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("menu: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "menu", p.Key)
		if err != nil {
			return err
		}
		customPrefix := p.PrefixCls
		if customPrefix == "" && override != nil {
			customPrefix = override.PrefixCls
		}
		prefix, err := config.Prefix(ctx, "menu", customPrefix)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		sider := layoutcontext.Sider(ctx)
		collapsed := p.InlineCollapsed.Or(false)
		if !p.InlineCollapsed.IsSet() && sider != nil {
			collapsed = sider.Collapsed
		}
		states := []protocol.SemanticState{}
		prepareState := func(collapse bool) (protocol.SemanticState, error) {
			raw, err := cloneProps(p)
			if err != nil {
				return protocol.SemanticState{}, err
			}
			if p.InlineCollapsed.IsSet() || sider != nil {
				raw.InlineCollapsed = option.Some(collapse)
			}
			return semantics(ctx, raw, &defaults.Config, items, collapse, override)
		}
		state, err := prepareState(collapsed)
		if err != nil {
			return err
		}
		states = append(states, state)
		if !p.InlineCollapsed.IsSet() && sider != nil {
			other, err := prepareState(!collapsed)
			if err != nil {
				return err
			}
			states = append(states, other)
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		if primitive {
			hash = ""
		}
		zero := resolved.Effective.ZeroRuntime.Or(false)
		suppressStructural := override != nil && override.SuppressStructuralStyle
		if !zero && !suppressStructural && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(menustyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), menustyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		css, err := semanticstyles.MenuCSS(id, states, ownerWeight)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		if err = scope.RegisterSharedStyle("antgo-menu-layout-v1", `[data-antgo-menu-bank]{display:none!important}[data-antgo-menu-popup]{position:absolute;left:0;top:0}[data-antgo-menu-popup][hidden]{display:none!important}[data-antgo-menu-placeholder]{visibility:hidden;pointer-events:none}[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important}[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important}`); err != nil {
			return err
		}
		currentSelected, currentOpen := selected.Default, opened.Default
		if selected.Controlled {
			currentSelected = selected.Value
		}
		if opened.Controlled {
			currentOpen = opened.Value
		}
		wire := protocol.MenuConfig{Items: []protocol.MenuItem{}, Roots: []float64{}, SelectedKeys: selected.Value, DefaultSelectedKeys: selected.Default, OpenKeys: opened.Value, DefaultOpenKeys: opened.Default, SelectedControlled: selected.Controlled, OpenControlled: opened.Controlled, SelectedBinding: selected.Binding, OpenBinding: opened.Binding, SelectedCodec: selected.Codec, OpenCodec: opened.Codec, Mode: string(p.Mode), Theme: string(p.Theme), RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, InlineCollapsed: collapsed, InlineCollapsedControlled: p.InlineCollapsed.IsSet(), Sider: sider, Multiple: p.Multiple, Selectable: p.Selectable.Or(true), Disabled: p.Disabled, DisabledWhen: condition, ForceSubMenuRender: p.ForceSubMenuRender, InlineIndent: p.InlineIndent.Or(24), OpenDelay: p.SubMenuOpenDelay.Or(.1), CloseDelay: p.SubMenuCloseDelay.Or(.1), TabIndex: float64(p.TabIndex.Or(0)), Trigger: string(p.TriggerSubMenuAction), PopupContainer: p.PopupContainer, HashClass: hash, ZeroRuntime: zero, Semantics: states, Events: []protocol.DOMListener{}, Warnings: []protocol.DevWarning{}}
		wire.SuppressStructuralStyle = suppressStructural || primitive
		if primitive {
			raw := true
			wire.Primitive = &raw
		}
		if override != nil {
			if active, ok := override.ActiveKey.Get(); ok {
				wire.ActiveKey = &active
			}
			if override.ClickOwner != "" {
				wire.ParentOwner = &override.ClickOwner
			}
			if declaredMode != "" && declaredMode != Vertical {
				wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Dropdown", "usage", fmt.Sprintf("mode=\"%s\" is not supported for Dropdown's Menu.", declaredMode), false)...)
			}
			p.RootClass = templ.Classes(p.RootClass, override.RootClass).String()
		}
		if wire.PopupContainer == "" {
			wire.PopupContainer = settings.PopupContainer
		}
		if p.BuiltinPlacements != nil {
			values := map[string]protocol.TooltipAlign{}
			for name, align := range p.BuiltinPlacements {
				encoded, err := encodeAlign(align)
				if err != nil {
					return err
				}
				values[name] = encoded
			}
			wire.BuiltinPlacements = &values
		}
		for _, root := range roots {
			wire.Roots = append(wire.Roots, float64(root))
		}
		if p.InlineCollapsed.IsSet() && declaredMode != Inline {
			wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Menu", "usage", "`inlineCollapsed` should only be used when `mode` is inline.", false)...)
		}
		wire.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		wire.OnClick, err = control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		wire.OnSelect, err = control.Event(ctx, p.OnSelect)
		if err != nil {
			return err
		}
		wire.OnDeselect, err = control.Event(ctx, p.OnDeselect)
		if err != nil {
			return err
		}
		wire.OnOpenChange, err = control.Event(ctx, p.OnOpenChange)
		if err != nil {
			return err
		}
		wire.OnKeyDown, err = control.Event(ctx, p.OnKeyDown)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if override != nil && override.ClickOwner != "" {
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			// Dropdown styles the root menu in RTL. A portalled submenu
			// inherits its own container's direction.
			if p.rtl {
				attrs["data-antgo-menu-direction"] = "rtl"
			}
			attrs["data-antgo-dropdown-style"] = override.ClickOwner
		}
		v := &view{Primitive: primitive, Props: p, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Attrs: attrs, Roots: roots, Selected: currentSelected, Open: currentOpen, Collapsed: collapsed, DynamicCollapsed: !p.InlineCollapsed.IsSet() && sider != nil, TooltipPossible: !primitive && (collapsed || sider != nil), StateKey: render.StateKey(p.ID, p.Key), Disabled: p.Disabled || conditionDisabled, State: state, States: states, Items: make([]itemView, len(items))}
		dynamicIcons := !p.Disabled || p.DisabledWhen.IsSet() || p.BindSelectedKeys.IsSet() || p.BindOpenKeys.IsSet()
		type iconDefaults struct{ item, expand any }
		inherited := make([]iconDefaults, len(items))
		for index, item := range items {
			nativeAttrs, err := render.NativeAttributes(item.Item.Attrs)
			if err != nil {
				return err
			}
			if nativeAttrs == nil {
				nativeAttrs = templ.Attributes{}
			}
			info := IconInfo{IsSelected: item.Kind == MenuItem && slices.Contains(currentSelected, item.Key), IsOpen: item.Kind == SubMenu && slices.Contains(currentOpen, item.Key), IsSubMenu: item.Kind == SubMenu, Disabled: item.Item.Disabled}
			parentIcons := iconDefaults{p.ItemIcon, p.ExpandIcon}
			disabled := item.Item.Disabled
			if item.Parent >= 0 {
				parentIcons = inherited[item.Parent]
				disabled = disabled || v.Items[item.Parent].Disabled
			}
			itemIcon := item.Item.ItemIcon
			node, isNode := itemIcon.(content.Node)
			if itemIcon == nil || (isNode && (node.IsNullish() || item.Kind == MenuItem && !node.Renderable())) {
				itemIcon = parentIcons.item
			}
			expand := item.Item.ExpandIcon
			if node, ok := expand.(content.Node); expand == nil || (ok && node.IsNullish()) {
				expand = parentIcons.expand
			}
			inherited[index] = iconDefaults{itemIcon, expand}
			if err := validateIcon(itemIcon); err != nil {
				return err
			}
			if err := validateIcon(expand); err != nil {
				return err
			}
			v.Items[index] = itemView{Prepared: item, Attrs: nativeAttrs, Icon: item.Item.Icon, Disabled: disabled, Adopts: true}
			v.Items[index].Initialize = func() error {
				chosen, err := icon(itemIcon, info)
				if err != nil {
					return err
				}
				expanded, err := icon(expand, info)
				if err != nil {
					return err
				}
				if expand == nil && defaults.ExpandIcon.Name != "" {
					ref := defaults.ExpandIcon
					expanded = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						attrs, err := iconAttrs(ctx)
						if err != nil {
							return err
						}
						component, err := contents.Registry(ctx).RenderRoot(ref, attrs)
						if err != nil {
							return err
						}
						return component.Render(ctx, w)
					}))
				}
				v.Items[index].ItemIcon = chosen
				v.Items[index].Expand = expanded
				alternate := info
				if dynamicIcons && item.Kind == MenuItem && iconFunction(itemIcon) {
					alternate.IsSelected = !info.IsSelected
					other, e := icon(itemIcon, alternate)
					if e != nil {
						return e
					}
					v.Items[index].ItemIconVariant = &iconVariant{active: info.IsSelected, other: other}
				}
				if dynamicIcons && item.Kind == SubMenu && iconFunction(expand) {
					alternate.IsOpen = !info.IsOpen
					other, e := icon(expand, alternate)
					if e != nil {
						return e
					}
					v.Items[index].ExpandVariant = &iconVariant{active: info.IsOpen, other: other}
				}
				return nil
			}

			entry := protocol.MenuItem{Key: item.Key, OriginalKey: item.Original, Type: string(item.Kind), Parent: float64(item.Parent), Children: []float64{}, Disabled: disabled, Danger: item.Item.Danger, Dashed: item.Item.Dashed, HasIcon: item.Item.Icon.Truthy(), HasExtra: hasExtra(item.Item.Extra), Theme: string(item.Item.Theme), ItemData: item.Data, Events: []protocol.DOMListener{}}
			if title, ok := item.Item.Title.Get(); ok {
				entry.Title = &title
			}
			if item.Item.PopupOffset != nil {
				offset := append([]float64{}, item.Item.PopupOffset...)
				entry.PopupOffset = &offset
			}
			for _, child := range item.Children {
				entry.Children = append(entry.Children, float64(child))
			}
			entry.Events, err = control.DOMEvents(ctx, item.Item.Events)
			if err != nil {
				return err
			}
			entry.OnClick, err = control.Event(ctx, item.Item.OnClick)
			if err != nil {
				return err
			}
			entry.OnMouseEnter, err = control.Event(ctx, item.Item.OnMouseEnter)
			if err != nil {
				return err
			}
			entry.OnMouseLeave, err = control.Event(ctx, item.Item.OnMouseLeave)
			if err != nil {
				return err
			}
			entry.OnTitleClick, err = control.Event(ctx, item.Item.OnTitleClick)
			if err != nil {
				return err
			}
			entry.OnTitleMouseEnter, err = control.Event(ctx, item.Item.OnTitleMouseEnter)
			if err != nil {
				return err
			}
			entry.OnTitleMouseLeave, err = control.Event(ctx, item.Item.OnTitleMouseLeave)
			if err != nil {
				return err
			}
			wire.Items = append(wire.Items, entry)
		}
		encoded, err := protocol.Marshal("MenuConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		v.CallerClass = templ.Classes(defaults.Class, p.Class, p.RootClass).String()
		v.Class = templ.Classes(prefix, prefix+"-root", prefix+"-css-var", prefix+"-"+string(effectiveMode(p.Mode, collapsed)), prefix+"-"+string(p.Theme), templ.KV(prefix+"-inline-collapsed", collapsed && p.Mode != Horizontal), templ.KV(prefix+"-rtl", p.rtl), templ.KV(prefix+"-overflow", p.Mode == Horizontal), v.CallerClass, state.ClassNames["root"]).String()
		if primitive {
			v.Hash, v.CSSVar = "", ""
			v.Class = templ.Classes(prefix, prefix+"-root", prefix+"-vertical", templ.KV(prefix+"-rtl", p.rtl), v.CallerClass, state.ClassNames["root"]).String()
		}
		scope.Require("menu")
		var rendered bytes.Buffer
		if err = template(v).Render(ctx, &rendered); err != nil {
			return err
		}
		_, err = w.Write(rendered.Bytes())
		return err
	})
}
func hasExtra(node content.Node) bool {
	return node.Renderable()
}
func (v *view) part(index int, part string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": itemPart(index, part), "data-antgo-semantic-part-owner": v.ID, "data-antgo-menu-part": itemPart(index, part), "data-antgo-menu-part-owner": v.ID}
}
func (v *view) partClass(index int, part string) string {
	return v.State.ClassNames[itemPart(index, part)]
}
func (v *view) body(index int, part string, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(node, nil).Render(context.WithValue(ctx, roleKey{}, Role{Key: v.Items[index].Prepared.Key, Part: part}), w)
	})
}
func (v *view) leafAttrs(index int) templ.Attributes {
	item := v.Items[index]
	p := item.Prepared
	attrs := maps.Clone(item.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	classes := []any{v.Prefix + "-item", item.Prepared.Item.Class, v.partClass(index, "root"), templ.KV(v.Prefix+"-item-selected", slices.Contains(v.Selected, p.Key)), templ.KV(v.Prefix+"-item-disabled", v.Disabled || item.Disabled), templ.KV(v.Prefix+"-item-danger", p.Item.Danger), templ.KV(v.Prefix+"-item-only-child", !v.Primitive && onlyChild(p.Item))}
	if ownClass := attrs["class"]; ownClass != nil {
		classes = append([]any{ownClass}, classes...)
	}
	if p.Parent < 0 && v.Props.Mode == Horizontal {
		classes = append(classes, v.Prefix+"-overflow-item")
	}
	attrs["class"] = templ.Classes(classes...).String()
	attrs["role"] = "menuitem"
	if !p.Item.Disabled {
		attrs["tabindex"] = "-1"
	}
	if v.Disabled || item.Disabled {
		attrs["aria-disabled"] = "true"
	}
	if title, ok := p.Item.Title.Get(); ok {
		attrs["title"] = title
	}
	attrs["data-menu-id"] = v.ID + "-" + p.Key
	attrs["data-antgo-menu-index"] = strconv.Itoa(index)
	attrs["data-antgo-menu-key"] = p.Key
	maps.Copy(attrs, v.part(index, "root"))
	return attrs
}
func onlyChild(item Item) bool {
	count := 0
	if !item.Label.IsNullish() && item.Label.Kind() != "bool" {
		count = 1
	}
	if hasExtra(item.Extra) {
		count = 2
	}
	if item.Icon.Truthy() {
		count++
	}
	return count == 1
}

func firstCharacter(value string) string {
	units := utf16.Encode([]rune(value))
	if len(units) == 0 {
		return ""
	}
	return string(utf16.Decode(units[:1]))
}
func (v *view) popupID(index int) string { return v.ID + "-" + v.Items[index].Prepared.Key + "-popup" }
func (v *view) listModeFor(index int) Mode {
	if v.listMode() == Inline {
		return Inline
	}
	return Vertical
}
func (v *view) subClass(index int) string {
	item := v.Items[index].Prepared
	selected := false
	for _, key := range v.Selected {
		for _, candidate := range v.Items {
			if candidate.Prepared.Key == key && slices.Contains(candidate.Prepared.Path, item.Key) {
				selected = true
			}
		}
	}
	mode := v.listMode()
	if item.Level > 1 && mode == Horizontal {
		mode = Vertical
	}
	return templ.Classes(v.Prefix+"-submenu", v.Prefix+"-submenu-"+string(mode), item.Item.Class, templ.KV(v.Prefix+"-submenu-open", slices.Contains(v.Open, item.Key)), templ.KV(v.Prefix+"-submenu-selected", selected), templ.KV(v.Prefix+"-submenu-disabled", v.Disabled || v.Items[index].Disabled), templ.KV(v.Prefix+"-overflow-item", item.Parent < 0 && v.Props.Mode == Horizontal)).String()
}

// Styles 显式加载 zeroRuntime 模式使用的静态 Menu 样式。
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("menu-static")
		return nil
	})
}
