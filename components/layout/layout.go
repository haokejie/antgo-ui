// Package layout implements document layout regions and responsive sidebars.
package layout

import (
	"context"
	"fmt"
	"io"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/layoutcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	rules "github.com/haokejie/antgo-ui/internal/schema/layoutstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Breakpoint string

const (
	XS   Breakpoint = "xs"
	SM   Breakpoint = "sm"
	MD   Breakpoint = "md"
	LG   Breakpoint = "lg"
	XL   Breakpoint = "xl"
	XXL  Breakpoint = "xxl"
	XXXL Breakpoint = "xxxl"
)

type SiderTheme string

const (
	Dark  SiderTheme = "dark"
	Light SiderTheme = "light"
)

type CollapseType string

const (
	ClickTrigger CollapseType = "clickTrigger"
	Responsive   CollapseType = "responsive"
)

type Collapse struct {
	Collapsed bool         `json:"collapsed"`
	Type      CollapseType `json:"type"`
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Style                           semantic.Style
	HasSider                        option.Value[bool]
}
type PartProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Style                           semantic.Style
	SuffixCls                       option.Value[string]
}
type SiderProps struct {
	ID, Class, PrefixCls        string
	Ref                         Ref
	Key                         key.Value
	Attrs                       templ.Attributes
	Events                      event.DOMEvents
	Style                       semantic.Style
	Collapsed, DefaultCollapsed option.Value[bool]
	Bind                        state.Binding[bool]
	Collapsible, ReverseArrow   bool
	Width, CollapsedWidth       any
	Breakpoint                  Breakpoint
	Theme                       SiderTheme
	Trigger                     content.Node
	// PrepareTrigger explicitly prepares the single custom Go trigger which a
	// responsive zero-width Sider may first display after SSR. It stays inert
	// until mounted; unreachable trigger branches are never evaluated.
	PrepareTrigger        bool
	ZeroWidthTriggerStyle semantic.Style
	ClassNames            semantic.ClassNames
	Styles                semantic.Styles
	ResolveSemantic       semantic.Resolver
	OnCollapse            event.Binding[Collapse]
	OnBreakpoint          event.Binding[bool]
}
type siderComponent struct {
	p        SiderProps
	children []templ.Component
}

func Sider(p SiderProps, children ...templ.Component) templ.Component {
	return siderComponent{p, children}
}
func (c siderComponent) Render(ctx context.Context, w io.Writer) error {
	return renderSider(ctx, w, c.p, c.children)
}
func Header(p PartProps, children ...templ.Component) templ.Component {
	return part("header", p, children)
}
func Footer(p PartProps, children ...templ.Component) templ.Component {
	return part("footer", p, children)
}
func Content(p PartProps, children ...templ.Component) templ.Component {
	return part("content", p, children)
}
func CurrentSider(ctx context.Context) (bool, bool) {
	s := layoutcontext.Sider(ctx)
	if s == nil {
		return false, false
	}
	return s.Collapsed, true
}

type view struct {
	Hash                                                                                      string
	ID, Prefix, Theme, CSSVar, Class, Kind, Config, State, IconPrefix, Icon, TriggerSide, Key string
	Attrs                                                                                     templ.Attributes
	Consumer, Base, HasSider, TriggerVisible, Zero, Prepared                                  bool
	Children, Trigger                                                                         templ.Component
	Semantics                                                                                 protocol.SemanticState
}

func New(p Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "layout", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := identity(ctx, scope, p.ID, p.Ref, p.Key)
		if err != nil {
			return err
		}
		declared := false
		for _, child := range children {
			if _, ok := child.(siderComponent); ok {
				declared = true
			}
		}
		has := p.HasSider.Or(declared)
		defaults := settings.Layout
		if defaults == nil {
			defaults = &config.LayoutConfig{}
		}
		classes := templ.Classes(prefix, defaults.Class, p.Class, p.RootClass, templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		c := emptyConfig("layout", classes)
		c.DeclaredSider = declared
		c.Rtl = settings.Direction == config.RTL
		if v, ok := p.HasSider.Get(); ok {
			c.HasSider = &v
		}
		c.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		c.States = []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": semanticstyles.MergeStyle(defaults.Style, p.Style)})}}
		next, slots := render.Children(ctx, children)
		next = layoutcontext.WithLayout(next, &protocol.LayoutOwner{Owner: id})
		if has {
			classes += " " + prefix + "-has-sider"
		}
		return finish(next, w, scope, view{ID: id, Prefix: prefix, Class: classes, Kind: "layout", Base: true, HasSider: has, Attrs: maps.Clone(p.Attrs), Children: render.Group(slots...), State: "static", Key: p.Key.Canonical()}, c, settings.CSSVar.Key)
	})
}
func part(kind string, p PartProps, children []templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := render.Attributes(p.Attrs, "id", "class", "style", "rootclassname"); err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "layout", p.PrefixCls)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		suffix := p.SuffixCls.Or(kind)
		if p.SuffixCls.IsNull() {
			suffix = ""
		}
		if suffix != "" {
			if _, err := config.Prefix(ctx, "layout", suffix); err != nil {
				return err
			}
		}
		class := prefix
		if p.PrefixCls == "" && suffix != "" {
			class += "-" + suffix
		}
		classes := templ.Classes(class, p.Class).String()
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := identity(ctx, scope, p.ID, p.Ref, p.Key)
		if err != nil {
			return err
		}
		c := emptyConfig(kind, classes)
		c.Layout = layoutcontext.Layout(ctx)
		c.Sider = layoutcontext.Sider(ctx)
		c.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		c.States = []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": semanticstyles.MergeStyle(p.Style)})}}
		attrs := maps.Clone(p.Attrs)
		if p.RootClass != "" {
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			attrs["rootclassname"] = p.RootClass
		}
		next, slots := render.Children(ctx, children)
		return finish(next, w, scope, view{ID: id, Prefix: prefix, Kind: kind, Class: classes, Base: slices.Contains(strings.Fields(classes), prefix), State: "static", Attrs: attrs, Children: render.Group(slots...), Key: p.Key.Canonical()}, c, settings.CSSVar.Key)
	})
}
func renderSider(ctx context.Context, w io.Writer, raw SiderProps, children []templ.Component) error {
	p := cloneProps(raw)
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	if err := p.Trigger.Validate(); err != nil {
		return err
	}
	if p.Trigger.Kind() == "builtin" {
		return fmt.Errorf("layout: trigger builtin belongs to its content consumer")
	}
	if p.Theme == "" {
		p.Theme = Dark
	}
	if p.Theme != Dark && p.Theme != Light {
		return fmt.Errorf("layout: invalid Sider theme")
	}
	if p.Breakpoint != "" {
		if _, ok := rules.Source().Breakpoints[string(p.Breakpoint)]; !ok {
			return fmt.Errorf("layout: invalid breakpoint")
		}
	}
	if p.DefaultCollapsed.IsNull() || p.Collapsed.IsNull() {
		return fmt.Errorf("layout: collapsed does not accept null")
	}
	if p.Bind.IsSet() && (p.Collapsed.IsSet() || p.DefaultCollapsed.IsSet()) {
		return fmt.Errorf("layout: Bind conflicts with Collapsed/DefaultCollapsed")
	}
	if p.Width == nil {
		p.Width = 200
	}
	if p.CollapsedWidth == nil {
		p.CollapsedWidth = 80
	}
	width, err := cssWidth(p.Width)
	if err != nil {
		return err
	}
	small, err := cssWidth(p.CollapsedWidth)
	if err != nil {
		return err
	}
	zero := parseFloatZero(p.CollapsedWidth)
	mode := "default"
	if p.Trigger.Kind() == "null" {
		mode = "hidden"
	} else if triggerTruthy(p.Trigger) {
		mode = "custom"
	}
	canShow := mode != "hidden" && (p.Collapsible || (zero && (p.Breakpoint != "" || p.PrepareTrigger)))
	visible := mode != "hidden" && p.Collapsible
	prepared := canShow && !visible && mode == "custom"
	if prepared && (p.Trigger.Kind() == "view" || p.Trigger.Kind() == "ref") && !p.PrepareTrigger {
		return fmt.Errorf("layout: responsive custom Go trigger requires explicit PrepareTrigger")
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return err
	}
	prefix, err := config.Prefix(ctx, "layout-sider", p.PrefixCls)
	if err != nil {
		return err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	id, err := identity(ctx, scope, p.ID, p.Ref, p.Key)
	if err != nil {
		return err
	}
	collapsed := p.Collapsed.Or(p.DefaultCollapsed.Or(false))
	controlled := p.Collapsed.IsSet()
	var binding *protocol.ValueBinding
	if p.Bind.IsSet() {
		encoded, initial, e := p.Bind.Source(ctx)
		if e != nil {
			return e
		}
		value, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", encoded)
		if e != nil {
			return e
		}
		binding = &value
		collapsed = initial
		controlled = true
	}
	if !p.DefaultCollapsed.IsSet() {
		p.DefaultCollapsed = option.Some(false)
	}
	p.Style = semanticstyles.MergeStyle(p.Style)
	opts := &protocol.SiderOptions{Collapsed: collapsed, Controlled: controlled, Binding: binding, Collapsible: p.Collapsible, Zero: zero, Trigger: mode, Reverse: p.ReverseArrow, Breakpoint: string(p.Breakpoint), IconPrefix: settings.IconPrefixCls, Prepared: prepared}
	opts.OnCollapse, err = control.Event(ctx, p.OnCollapse)
	if err != nil {
		return err
	}
	opts.OnBreakpoint, err = control.Event(ctx, p.OnBreakpoint)
	if err != nil {
		return err
	}
	if (opts.OnCollapse != nil && opts.OnCollapse.Kind == "validation") || (opts.OnBreakpoint != nil && opts.OnBreakpoint.Kind == "validation") {
		return fmt.Errorf("layout: lifecycle callbacks cannot use validation endpoints")
	}
	c := emptyConfig("sider", templ.Classes(prefix, prefix+"-"+string(p.Theme), p.Class).String())
	c.Options = opts
	c.Layout = layoutcontext.Layout(ctx)
	c.Sider = layoutcontext.Sider(ctx)
	c.Rtl = settings.Direction == config.RTL
	c.Events, err = control.DOMEvents(ctx, p.Events)
	if err != nil {
		return err
	}
	for _, collapsedState := range []bool{false, true} {
		info := cloneProps(p)
		info.Collapsed = option.Some(collapsedState)
		local := semantic.Slots{}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: info}))
		}
		if err := semanticstyles.ValidateSlots(local, "root", "body"); err != nil {
			return err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, "root", "body"); err != nil {
			return err
		}
		root := semanticstyles.MergeStyle(p.Styles["root"], local.Styles["root"])
		body := semanticstyles.MergeStyle(p.Styles["body"], local.Styles["body"])
		computed := width
		if collapsedState {
			computed = small
		}
		for _, below := range []bool{false, true} {
			styles := []protocol.SemanticStyle{mergeOrdered(root, p.Style, []string{"flex", "max-width", "min-width", "width"}, semantic.Style{"flex": "0 0 " + computed, "max-width": computed, "min-width": computed, "width": computed}), {Part: "body", Properties: body}}
			triggerStyle := semantic.Style{"width": computed}
			if zero {
				triggerStyle = semanticstyles.MergeStyle(p.ZeroWidthTriggerStyle)
			}
			styles = append(styles, protocol.SemanticStyle{Part: "trigger", Properties: triggerStyle})
			c.States = append(c.States, protocol.SemanticState{Key: stateKey(collapsedState, below), ClassNames: semanticstyles.MergeClasses(p.ClassNames, local.ClassNames), Styles: styles})
		}
	}
	selected := selectState(c.States, stateKey(collapsed, false))
	classes := siderClasses(prefix, c.BaseClass, selected, collapsed, false, zero, p.Collapsible, mode, parseFloatStringZero(func() string {
		if collapsed {
			return small
		}
		return width
	}()))
	next, slots := render.Children(ctx, children)
	next = layoutcontext.WithSider(next, &protocol.SiderOwner{Owner: id, Collapsed: collapsed})
	var trigger templ.Component
	if mode == "custom" && canShow {
		trigger = contents.Render(p.Trigger, nil)
		if prepared {
			selected := trigger
			trigger = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				done := scope.DeferStyles()
				defer done()
				return selected.Render(ctx, w)
			})
		}
	}
	icon := "left"
	if c.Rtl != p.ReverseArrow {
		icon = "right"
	}
	if collapsed {
		if icon == "left" {
			icon = "right"
		} else {
			icon = "left"
		}
	}
	if zero {
		icon = "bars"
	}
	return finish(next, w, scope, view{ID: id, Prefix: prefix, Kind: "sider", Class: classes, State: stateKey(collapsed, false), Attrs: maps.Clone(p.Attrs), Children: render.Group(slots...), Trigger: trigger, TriggerVisible: visible, Zero: zero, Prepared: prepared, IconPrefix: settings.IconPrefixCls, Icon: icon, TriggerSide: func() string {
		if p.ReverseArrow {
			return "right"
		}
		return "left"
	}(), Key: p.Key.Canonical()}, c, settings.CSSVar.Key)
}
func identity(ctx context.Context, s *render.Scope, id string, ref Ref, k key.Value) (string, error) {
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", fmt.Errorf("layout: ID and Ref disagree")
		}
		id = ref.id
	}
	return s.InstanceID(ctx, id, "layout", k)
}
func emptyConfig(kind, class string) protocol.LayoutConfig {
	return protocol.LayoutConfig{Kind: kind, BaseClass: class, DeclaredSider: false, States: []protocol.SemanticState{}, Events: []protocol.DOMListener{}}
}
func finish(ctx context.Context, w io.Writer, s *render.Scope, v view, c protocol.LayoutConfig, cssVar string) error {
	consumer, err := configuration.TokenConsumer(ctx, "Layout")
	if err != nil {
		return err
	}
	v.Consumer = consumer
	if err := layoutcontext.Validate(c.Layout, c.Sider); err != nil {
		return err
	}
	if err := semanticstyles.Validate(c.States, "root", "body", "trigger"); err != nil {
		return err
	}
	css, err := semanticstyles.OwnedCSS(v.ID, c.States)
	if err != nil {
		return err
	}
	if err = s.RegisterStyle(semanticstyles.ID(v.ID), v.ID, css); err != nil {
		return err
	}
	sheet := rules.Sheet
	if c.Kind == "sider" {
		sheet = rules.SiderSheet
	}
	v.Hash, err = sheet.Prepare(ctx, v.Prefix)
	if err != nil {
		return err
	}
	encoded, err := protocol.Marshal("LayoutConfig", c)
	if err != nil {
		return err
	}
	v.Config = string(encoded)
	v.CSSVar = cssVar
	v.Semantics = selectState(c.States, v.State)
	v.Theme, err = render.ThemeID(ctx)
	if err != nil {
		return err
	}
	s.Require("layout")
	return template(v).Render(ctx, w)
}
func selectState(states []protocol.SemanticState, key string) protocol.SemanticState {
	for _, s := range states {
		if s.Key == key {
			return s
		}
	}
	panic("layout: missing internal state")
}
func stateKey(collapsed, below bool) string { return fmt.Sprintf("%t-%t", collapsed, below) }
func cloneProps(p SiderProps) SiderProps {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = append(event.DOMEvents(nil), p.Events...)
	p.Style = maps.Clone(p.Style)
	p.ZeroWidthTriggerStyle = maps.Clone(p.ZeroWidthTriggerStyle)
	slots := semantic.Clone(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles})
	p.ClassNames = slots.ClassNames
	p.Styles = slots.Styles
	p.Trigger = p.Trigger.Snapshot()
	return p
}
func triggerTruthy(n content.Node) bool {
	switch n.Kind() {
	case "", "null":
		return false
	case "bool":
		return n.BoolValue()
	case "number":
		return n.NumberValue() != 0
	case "text":
		return n.TextValue() != ""
	default:
		return true
	}
}
func boolString(v bool) string { return fmt.Sprint(v) }

// Styles supplies Layout and its fixed parts. A custom Sider prefix uses SiderStyles.
func Styles(prefixes ...string) templ.Component {
	if len(prefixes) == 0 {
		return templ.Join(rules.Sheet.Styles(), rules.SiderSheet.Styles())
	}
	return rules.Sheet.Styles(prefixes...)
}

// SiderStyles supplies Sider rules for custom prefixes in ZeroRuntime.
func SiderStyles(prefixes ...string) templ.Component { return rules.SiderSheet.Styles(prefixes...) }
