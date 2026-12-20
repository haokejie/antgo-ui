package tabs

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/cardcontext"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tabsstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"math"
	"slices"
	"strings"
)

var parts = []string{"root", "item", "remove", "indicator", "body", "content", "header", "popup.root"}

type node struct{ p Props }

func cloneProps(p Props) Props {
	p.Items = slices.Clone(p.Items)
	for i := range p.Items {
		p.Items[i].Style = maps.Clone(p.Items[i].Style)
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.TabBarStyle = maps.Clone(p.TabBarStyle)
	if p.More != nil {
		m := *p.More
		m.Style = maps.Clone(m.Style)
		m.Trigger = slices.Clone(m.Trigger)
		m.ShowAction = slices.Clone(m.ShowAction)
		m.HideAction = slices.Clone(m.HideAction)
		p.More = &m
	}
	if p.Indicator != nil {
		i := *p.Indicator
		p.Indicator = &i
	}
	return p
}
func New(p Props) templ.Component { return node{cloneProps(p)} }

// Clone returns an independent snapshot of the mutable option containers.
// Components which compose Tabs use the same snapshot rules as New.
func (p Props) Clone() Props { return cloneProps(p) }

func fallback(n content.Node, name string) templ.Component {
	if n.Truthy() {
		return contents.Render(n, nil)
	}
	return icons.Builtin(name, nil)
}
func finite(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0) && math.Abs(v) <= 9007199254740991
}
func indicator(p *Indicator, legacy any) (protocol.TabsIndicator, error) {
	v := protocol.TabsIndicator{Align: "center"}
	var size any = legacy
	if p != nil {
		if p.Size != nil {
			size = p.Size
		}
		if p.Align != "" {
			v.Align = p.Align
		}
	}
	if v.Align != "start" && v.Align != "center" && v.Align != "end" {
		return v, fmt.Errorf("tabs: invalid indicator alignment")
	}
	switch n := size.(type) {
	case nil:
	case int:
		q := float64(n)
		v.Size = &q
	case float64:
		if !finite(n) {
			return v, fmt.Errorf("tabs: nonfinite indicator")
		}
		v.Size = &n
	case IndicatorScale:
		if !finite(n.Factor) || !finite(n.Offset) || n.Min.IsNull() || n.Max.IsNull() {
			return v, fmt.Errorf("tabs: invalid indicator scale")
		}
		v.Scale = &protocol.TabsIndicatorScale{Factor: n.Factor, Offset: n.Offset}
		if q, ok := n.Min.Get(); ok {
			if !finite(q) {
				return v, fmt.Errorf("tabs: invalid indicator min")
			}
			v.Scale.Min = &q
		}
		if q, ok := n.Max.Get(); ok {
			if !finite(q) {
				return v, fmt.Errorf("tabs: invalid indicator max")
			}
			v.Scale.Max = &q
		}
		if v.Scale.Min != nil && v.Scale.Max != nil && *v.Scale.Min > *v.Scale.Max {
			return v, fmt.Errorf("tabs: inverted indicator limits")
		}
	default:
		return v, fmt.Errorf("tabs: indicator size requires a finite number or explicit local IndicatorScale")
	}
	return v, nil
}

type pane struct {
	Item                     Item
	Wire                     protocol.TabsItem
	Index                    int
	Active                   bool
	Body, Label, Menu, Close templ.Component
}
type view struct {
	ID, Prefix, Theme, CSSVar, Class, Wire, StateKey string
	Attrs                                            templ.Attributes
	Config                                           protocol.TabsConfig
	Sem                                              protocol.SemanticState
	Panes                                            []pane
	Left, Right, Add, More                           templ.Component
	Bar                                              templ.Component
}

func (n node) Render(ctx context.Context, w io.Writer) error {
	p := cloneProps(n.p)
	if p.Ref.id != "" {
		if p.ID != "" && p.ID != p.Ref.id {
			return fmt.Errorf("tabs: ID and Ref disagree")
		}
		p.ID = p.Ref.id
	}
	if p.Type == "" {
		p.Type = Line
	}
	if p.Type != Line && p.Type != Card && p.Type != EditableCard {
		return fmt.Errorf("tabs: invalid type")
	}
	if p.ActiveKey.IsNull() || p.DefaultActiveKey.IsNull() || p.DestroyOnHidden.IsNull() || p.DestroyInactiveTabPane.IsNull() || p.TabBarGutter.IsNull() {
		return fmt.Errorf("tabs: null scalar")
	}
	if p.BindActiveKey.IsSet() && p.ActiveKey.IsSet() {
		return fmt.Errorf("tabs: activeKey and binding are exclusive")
	}
	if e := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": p.Style}}, "root"); e != nil {
		return e
	}
	if p.More != nil {
		m := p.More
		if (m.Open.IsSet() && m.BindOpen.IsSet()) || (!m.Open.IsSet() && !m.BindOpen.IsSet() && m.BindVisible.IsSet() && m.Visible.IsSet()) {
			return fmt.Errorf("tabs: More open has two owners")
		}
		for _, value := range []bool{m.Open.IsNull(), m.Visible.IsNull(), m.AutoDestroy.IsNull(), m.AutoFocus.IsNull(), m.Arrow.IsNull(), m.MinWidthMatchTrigger.IsNull(), m.MouseEnterDelay.IsNull(), m.MouseLeaveDelay.IsNull()} {
			if value {
				return fmt.Errorf("tabs: null More scalar")
			}
		}
		if e := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": m.Style}}, "root"); e != nil {
			return e
		}
	}
	settings, e := config.CurrentConfig(ctx)
	if e != nil {
		return e
	}
	scope, e := render.FromContext(ctx)
	if e != nil {
		return e
	}
	id, e := scope.InstanceID(ctx, p.ID, "tabs", p.Key)
	if e != nil {
		return e
	}
	prefix, e := config.Prefix(ctx, "tabs", p.PrefixCls)
	if e != nil {
		return e
	}
	theme, e := render.ThemeID(ctx)
	if e != nil {
		return e
	}
	attrs, e := render.NativeAttributes(p.Attrs)
	if e != nil {
		return e
	}
	if e = render.Attributes(attrs, "id", "class", "style"); e != nil {
		return e
	}
	merged := p
	if merged.Size == "" {
		merged.Size = settings.ComponentSize
	}
	if merged.Size != "medium" && merged.Size != "middle" && merged.Size != "small" && merged.Size != "large" {
		return fmt.Errorf("tabs: invalid size")
	}
	position := "top"
	switch p.Placement {
	case "", Top:
	case Bottom:
		position = "bottom"
	case Start:
		position = "left"
		if settings.Direction == config.RTL {
			position = "right"
		}
	case End:
		position = "right"
		if settings.Direction == config.RTL {
			position = "left"
		}
	default:
		return fmt.Errorf("tabs: invalid placement")
	}
	if p.TabPosition.IsSet() && p.Placement == "" {
		position = p.TabPosition.Or("")
		if position != "top" && position != "bottom" && position != "left" && position != "right" {
			return fmt.Errorf("tabs: invalid tabPosition")
		}
	}
	merged.TabPosition = p.TabPosition
	merged.Placement = Placement(position)
	c := protocol.TabsConfig{Kind: string(p.Type), Placement: position, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, Rtl: settings.Direction == config.RTL, Items: []protocol.TabsItem{}, InkAnimated: true, ShowAdd: p.Type == EditableCard && !p.HideAdd, Events: []protocol.DOMListener{}, Semantics: []protocol.SemanticState{}, Warnings: []protocol.DevWarning{}}
	switch a := p.Animated.(type) {
	case nil:
	case bool:
		c.InkAnimated = a
		c.PaneAnimated = a
	case Animated:
		if a.InkBar.IsNull() || a.TabPane.IsNull() {
			return fmt.Errorf("tabs: null animation")
		}
		c.InkAnimated = a.InkBar.Or(true)
		c.PaneAnimated = a.TabPane.Or(false)
	default:
		return fmt.Errorf("tabs: animated requires bool or Animated")
	}
	chosenIndicator := &Indicator{}
	if p.Indicator != nil {
		*chosenIndicator = *p.Indicator
	}
	if defaults := defaultsIndicator(settings.Tabs); defaults != nil {
		if chosenIndicator.Align == "" {
			chosenIndicator.Align = defaults.Align
		}
		if chosenIndicator.Size == nil && p.IndicatorSize == nil {
			if n, ok := defaults.Size.Get(); ok {
				chosenIndicator.Size = n
			}
		}
	}
	c.Indicator, e = indicator(chosenIndicator, p.IndicatorSize)
	if e != nil {
		return e
	}
	if q, ok := p.TabBarGutter.Get(); ok {
		if !finite(q) {
			return fmt.Errorf("tabs: invalid gutter")
		}
		c.Gutter = &q
	}
	c.ActiveKey = p.DefaultActiveKey.Or("")
	c.ActivePresent = p.DefaultActiveKey.IsSet()
	if !c.ActivePresent && len(p.Items) > 0 {
		c.ActiveKey = p.Items[0].Key
		c.ActivePresent = true
	}
	c.InitialKey, c.InitialPresent = c.ActiveKey, c.ActivePresent
	if q, ok := p.ActiveKey.Get(); ok {
		c.ActiveKey = q
		c.ActivePresent = true
		c.Controlled = true
	}
	if p.BindActiveKey.IsSet() {
		raw, initial, err := p.BindActiveKey.Source(ctx)
		if err != nil {
			return err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = control.ValidateStringBinding(ctx, &b, "tabs"); err != nil {
			return err
		}
		c.Binding = &b
		c.ActiveKey = initial
		c.ActivePresent = true
		c.Controlled = true
	}
	ctx, c.CardTabChange = cardcontext.TakeTabChange(ctx)
	c.OnChange, e = control.Event(ctx, p.OnChange)
	if e != nil {
		return e
	}
	c.OnEdit, e = control.Event(ctx, p.OnEdit)
	if e != nil {
		return e
	}
	c.OnTabClick, e = control.Event(ctx, p.OnTabClick)
	if e != nil {
		return e
	}
	c.OnTabScroll, e = control.Event(ctx, p.OnTabScroll)
	if e != nil {
		return e
	}
	c.Events, e = control.DOMEvents(ctx, p.Events)
	if e != nil {
		return e
	}
	defaults := settings.Tabs
	if defaults == nil {
		defaults = &config.TabsConfig{}
	}
	provider, dynamic := semantic.Slots{}, semantic.Slots{}
	if defaults.Resolve.IsSet() {
		provider, e = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(merged)})
		if e != nil {
			return e
		}
	}
	if p.ResolveSemantic != nil {
		dynamic = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(merged)}))
	}
	for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, dynamic} {
		if e = semanticstyles.ValidateSlots(s, parts...); e != nil {
			return e
		}
	}
	sem := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, dynamic.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part], p.Styles[part], dynamic.Styles[part]}
		if part == "root" {
			layers = []semantic.Style{defaults.Styles[part], provider.Styles[part], defaults.Style, p.Styles[part], dynamic.Styles[part], p.Style}
		}
		if part == "header" {
			layers = append(layers, p.TabBarStyle)
		}
		sem.Styles = append(sem.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	sem.Styles = append(sem.Styles, semanticstyles.OrderedStyle("operations", p.TabBarStyle))
	v := view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Attrs: attrs, StateKey: render.StateKey(p.ID, p.Key), Sem: sem}
	rootClasses := []string{prefix, prefix + "-css-var", prefix + "-" + position}
	if p.Type != Line {
		rootClasses = append(rootClasses, prefix+"-card")
	}
	if p.Type == EditableCard {
		rootClasses = append(rootClasses, prefix+"-editable", prefix+"-editable-card")
	}
	if merged.Size == config.Small || merged.Size == config.Large {
		rootClasses = append(rootClasses, prefix+"-"+string(merged.Size))
	}
	if c.Rtl {
		rootClasses = append(rootClasses, prefix+"-rtl")
	}
	if p.Centered {
		rootClasses = append(rootClasses, prefix+"-centered")
	}
	rootClasses = append(rootClasses, defaults.Class, p.Class, p.RootClass, sem.ClassNames["root"])
	v.Class = classes(rootClasses...)
	strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
	for _, x := range []struct {
		present   bool
		old, next string
	}{{p.DestroyInactiveTabPane.IsSet() || itemDeprecated(p.Items), "destroyInactiveTabPane", "destroyOnHidden"}, {p.TabPosition.IsSet(), "tabPosition", "tabPlacement"}, {indicatorSizeTruthy(p.IndicatorSize), "indicatorSize", "indicator.size"}, {p.PopupClass.IsSet(), "popupClassName", "classNames.popup"},
		{p.More != nil && (p.More.Visible.IsSet() || p.More.BindVisible.IsSet()), "more.visible", "more.open"},
		{p.More != nil && p.More.OnVisibleChange.IsSet(), "more.onVisibleChange", "more.onOpenChange"}} {
		if x.present {
			c.Warnings = append(c.Warnings, devwarning.Add(ctx, "Tabs", "deprecated", "`"+x.old+"` is deprecated. Please use `"+x.next+"` instead.", strict)...)
		}
	}
	keys := map[string]bool{}
	for _, it := range p.Items {
		if keys[it.Key] {
			return fmt.Errorf("tabs: duplicate item key %q", it.Key)
		}
		keys[it.Key] = true
	}

	overlay, renderLabel, e := preparePopup(ctx, scope, id, prefix, p.More)
	if e != nil {
		return e
	}

	for i, it := range p.Items {
		if it.Closable.IsNull() || it.DestroyOnHidden.IsNull() || it.DestroyInactiveTabPane.IsNull() {
			return fmt.Errorf("tabs: null item scalar")
		}
		for _, itemNode := range []content.Node{it.Label, it.Icon, it.Body, it.CloseIcon, it.MenuLabel} {
			if e = itemNode.Validate(); e != nil {
				return e
			}
		}
		// Go views carry globally unique managed IDs; the menu is a second logical owner.
		menu := it.MenuLabel
		if renderLabel != nil {
			copy := it
			copy.Style = maps.Clone(it.Style)
			menu = renderLabel(copy)
		} else if !menu.IsSet() {
			if it.Label.Kind() == "view" || it.Label.Kind() == "ref" {
				return fmt.Errorf("tabs: managed label requires a separate MenuLabel owner")
			} else {
				menu = it.Label
			}
		}
		destroy := it.DestroyOnHidden.Or(it.DestroyInactiveTabPane.Or(false))
		if p.DestroyOnHidden.IsSet() {
			destroy = p.DestroyOnHidden.Or(false)
		} else if p.DestroyInactiveTabPane.IsSet() {
			destroy = p.DestroyInactiveTabPane.Or(false)
		}
		removable := p.Type == EditableCard && !it.Disabled && it.Closable.Or(true)
		if !it.Closable.IsSet() && (it.CloseIcon.Kind() == "null" || it.CloseIcon.Kind() == "bool" && !it.CloseIcon.BoolValue()) {
			removable = false
		}
		if e = semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"content": it.Style}}, "content"); e != nil {
			return e
		}
		async, e := contents.AsyncContent(ctx, it.BodySource)
		if e != nil {
			return e
		}
		if async != nil && it.Body.IsSet() {
			return fmt.Errorf("tabs: Body and BodySource are exclusive")
		}
		wire := protocol.TabsItem{Key: it.Key, Disabled: it.Disabled, ForceRender: it.ForceRender, Destroy: destroy, Removable: removable, HasBody: async != nil || it.Body.IsSet() && it.Body.Kind() != "null", ContentSource: async, ClassName: it.Class, Style: map[string]string(semanticstyles.MergeStyle(it.Style)), HasIcon: it.Icon.Renderable(), TextLabel: it.Label.Kind() == "text"}
		c.Items = append(c.Items, wire)
		body := contents.Render(it.Body, nil)
		if async != nil {
			body = it.BodySource.Slot()
		}
		// Prepare bounded Go content once with inert styles; activation mounts the real subtree.
		var b bytes.Buffer
		restore := func() {}
		if !(it.Key == c.ActiveKey && c.ActivePresent) && !it.ForceRender {
			restore = scope.DeferStyles()
		}
		e = body.Render(ctx, &b)
		restore()
		if e != nil {
			return e
		}
		body = templ.Raw(b.String())
		remove := nullish(p.RemoveIcon, defaults.RemoveIcon)
		if !remove.IsSet() || remove.Kind() == "null" {
			remove = content.View(icons.Builtin("close", nil))
		}
		close := it.CloseIcon
		if !close.Renderable() {
			close = remove
		}
		if !close.Renderable() {
			close = content.View(icons.Builtin("close", nil))
		}
		closeView := contents.Render(close, nil)
		var menuBytes bytes.Buffer
		restoreMenu := scope.DeferStyles()
		e = contents.Render(menu, nil).Render(ctx, &menuBytes)
		restoreMenu()
		if e != nil {
			return e
		}
		v.Panes = append(v.Panes, pane{Item: it, Wire: wire, Index: i, Active: it.Key == c.ActiveKey && c.ActivePresent, Body: body, Label: contents.Render(it.Label, nil), Menu: templ.Raw(menuBytes.String()), Close: closeView})
	}
	for _, x := range []content.Node{p.AddIcon, p.RemoveIcon, p.MoreIcon, p.Extra.Left, p.Extra.Right, p.ExtraContent} {
		if e = x.Validate(); e != nil {
			return e
		}
	}
	v.Add = fallback(nullish(p.AddIcon, defaults.AddIcon), "plus")
	moreIcon := defaults.MoreIcon
	if defaults.More != nil {
		moreIcon = nullish(defaults.More.Icon, moreIcon)
	}
	moreIcon = nullish(p.MoreIcon, moreIcon)
	if !moreIcon.IsSet() || moreIcon.Kind() == "null" {
		v.More = icons.Builtin("ellipsis", nil)
	} else {
		v.More = contents.Render(moreIcon, nil)
	}
	v.Left = templ.NopComponent
	v.Right = templ.NopComponent
	if p.Extra.Left.Renderable() {
		v.Left = extra(prefix, contents.Render(p.Extra.Left, nil))
	}
	if p.Extra.Right.Renderable() {
		v.Right = extra(prefix, contents.Render(p.Extra.Right, nil))
	} else if p.ExtraContent.Renderable() {
		v.Right = extra(prefix, contents.Render(p.ExtraContent, nil))
	}
	m := More{}
	if p.More != nil {
		m = *p.More
	}

	if !m.Open.IsSet() && !m.BindOpen.IsSet() {
		m.Open, m.BindOpen = m.Visible, m.BindVisible
	}
	if m.Icon.IsSet() {
		v.More = contents.Render(m.Icon, nil)
	}
	mp := m.PrefixCls
	if mp == "" {
		mp = prefix + "-dropdown"
	}
	if _, e = config.Prefix(ctx, "tabs-dropdown", mp); e != nil {
		return e
	}
	placement := m.Placement
	if placement == "" {
		placement = "bottomLeft"
	}
	triggers := m.Trigger
	if triggers == nil {
		triggers = []string{"hover"}
	}
	show := m.ShowAction
	if show == nil {
		show = []string{}
	}
	hide := m.HideAction
	if hide == nil {
		hide = []string{}
	}
	c.More = protocol.TabsMore{Prefix: mp, ClassName: classes(m.Class, p.PopupClass.Or(""), sem.ClassNames["popup.root"]), OpenClass: m.OpenClass, Container: m.PopupContainer, Placement: placement, Trigger: triggers, ShowAction: show, HideAction: hide, Visible: m.Open.Or(false), Controlled: m.Open.IsSet(), EnterDelay: .1, LeaveDelay: .1, Destroy: m.AutoDestroy.Or(false), AutoFocus: m.AutoFocus.Or(false), Arrow: m.Arrow.Or(false), MatchWidth: m.MinWidthMatchTrigger.Or(true), Style: map[string]string(semanticstyles.MergeStyle(m.Style)), StylePresent: m.Style != nil, Motion: m.TransitionName, CustomOverlay: overlay.IsSet()}
	if c.More.Container == "" {
		c.More.Container = settings.PopupContainer
	}
	if c.More.OpenClass == "" {
		c.More.OpenClass = mp + "-open"
	}
	if c.More.Motion == "" {
		c.More.Motion = m.Animation
	}
	if c.More.Motion == "" {
		c.More.Motion = settings.PrefixCls + "-slide-up"
	}
	if q, ok := m.MouseEnterDelay.Get(); ok {
		c.More.EnterDelay = q.Seconds()
	}
	if q, ok := m.MouseLeaveDelay.Get(); ok {
		c.More.LeaveDelay = q.Seconds()
	}
	if !finite(c.More.EnterDelay) || !finite(c.More.LeaveDelay) || c.More.EnterDelay < 0 || c.More.LeaveDelay < 0 {
		return fmt.Errorf("tabs: invalid More delay")
	}
	if m.BindOpen.IsSet() {
		raw, initial, err := m.BindOpen.Source(ctx)
		if err != nil {
			return err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = control.ValidateBooleanBinding(ctx, &b, "tabs"); err != nil {
			return err
		}
		c.More.Binding = &b
		c.More.Visible = initial
		c.More.Controlled = true
	}
	if m.OnOpenChange.IsSet() {
		c.More.OnOpenChange, e = control.Event(ctx, m.OnOpenChange)
	} else {
		c.More.OnChange, e = control.Event(ctx, m.OnVisibleChange)
	}
	if e != nil {
		return e
	}
	c.More.OnClick, e = control.Event(ctx, m.OnOverlayClick)
	if e != nil {
		return e
	}
	c.Semantics = []protocol.SemanticState{sem}
	v.Config = c
	css, e := semanticstyles.OwnedCSSPriority(id, c.Semantics, 4)
	if e != nil {
		return e
	}
	if e = scope.RegisterStyle(semanticstyles.ID(id), id, css); e != nil {
		return e
	}
	if e = scope.RequireSharedStyle(tabsstyles.ID(prefix, settings.PrefixCls, settings.IconPrefixCls), func() string { return tabsstyles.CSS(prefix, settings.PrefixCls, settings.IconPrefixCls) }); e != nil {
		return e
	}
	raw, e := protocol.Marshal("TabsConfig", c)
	if e != nil {
		return e
	}
	v.Wire = string(raw)
	v.Bar = bar(v)
	if p.RenderTabBar != nil {
		v.Bar = p.RenderTabBar(TabBarInfo{Props: merged, Default: v.Bar})
		if v.Bar == nil {
			return fmt.Errorf("tabs: RenderTabBar returned nil")
		}
	}
	scope.Require("tabs")
	return template(v, overlay).Render(ctx, w)
}
func nodeKey(k string) string { return strings.ReplaceAll(k, `"`, "TABS_DQ") }
func tabClass(v view, p pane) string {
	a := []string{v.Prefix + "-tab", v.Sem.ClassNames["item"]}
	if p.Active {
		a = append(a, v.Prefix+"-tab-active")
	}
	if p.Item.Disabled {
		a = append(a, v.Prefix+"-tab-disabled")
	}
	if p.Wire.Removable {
		a = append(a, v.Prefix+"-tab-with-remove")
	}
	return classes(a...)
}

func classes(v ...string) string { return strings.Join(strings.Fields(strings.Join(v, " ")), " ") }
func panelIndex(p pane) int {
	if p.Active && p.Wire.HasBody {
		return 0
	}
	return -1
}
func tabIndex(p pane) int {
	if p.Active {
		return 0
	}
	return -1
}
func orientation(position string) string {
	if position == "left" || position == "right" {
		return "vertical"
	}
	return "horizontal"
}

func nullish(a, b content.Node) content.Node {
	if !a.IsSet() || a.Kind() == "null" {
		return b
	}
	return a
}
func defaultsIndicator(p *config.TabsConfig) *config.TabsIndicator {
	if p == nil {
		return nil
	}
	return p.Indicator
}

func itemDeprecated(items []Item) bool {
	for _, it := range items {
		if it.DestroyInactiveTabPane.IsSet() {
			return true
		}
	}
	return false
}
func indicatorSizeTruthy(v any) bool {
	switch n := v.(type) {
	case nil:
		return false
	case int:
		return n != 0
	case float64:
		return n != 0
	}
	return true
}
func moreClass(v view) string {
	names := []string{v.Prefix + "-nav-more"}
	if v.Config.More.Visible {
		names = append(names, v.Config.More.OpenClass)
	}
	return classes(names...)
}
