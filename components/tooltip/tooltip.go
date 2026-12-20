// Package tooltip displays anchored content with request-local ownership.
package tooltip

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/popupalign"
	"github.com/haokejie/antgo-ui/internal/popupfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/popoverstyles"
	"github.com/haokejie/antgo-ui/internal/schema/tooltipstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"math"
	"slices"
	"strings"
)

type Placement string

const (
	Top         Placement = "top"
	Bottom      Placement = "bottom"
	Left        Placement = "left"
	Right       Placement = "right"
	TopLeft     Placement = "topLeft"
	TopRight    Placement = "topRight"
	BottomLeft  Placement = "bottomLeft"
	BottomRight Placement = "bottomRight"
	LeftTop     Placement = "leftTop"
	LeftBottom  Placement = "leftBottom"
	RightTop    Placement = "rightTop"
	RightBottom Placement = "rightBottom"
)

var placements = []string{"top", "bottom", "left", "right", "topLeft", "topRight", "bottomLeft", "bottomRight", "leftTop", "leftBottom", "rightTop", "rightBottom"}

type Overflow = popupalign.Overflow
type Align = popupalign.Align
type Ref struct{ id string }

func NewRef(id string) Ref              { return Ref{id} }
func (r Ref) ID() string                { return r.id }
func (r Ref) TriggerID() string         { return r.id + "-trigger" }
func (r Ref) ContentID() string         { return r.id + "-content" }
func (r Ref) PopupID() string           { return r.id + "-popup" }
func (r Ref) ForceAlign() event.Command { return event.NewCommand[any]("tooltip.align", r.id, nil) }

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("tooltip-static")
		}
		return err
	})
}

type Props struct {
	ID, PrefixCls, RootClass, Class, OpenClass string
	TriggerID, ContentID                       string
	Key                                        key.Value
	Ref                                        Ref
	Title, Overlay                             content.Node
	ContentSource                              *content.AsyncSource
	// PrepareTitle explicitly prepares finite Go content once, before client interaction.
	PrepareTitle                                              func() templ.Component
	RenderTrigger                                             element.Renderer
	TriggerAttrs                                              templ.Attributes
	TriggerClass                                              string
	TriggerStyle                                              semantic.Style
	Events                                                    event.DOMEvents
	Open, DefaultOpen, Disabled                               option.Value[bool]
	Bind                                                      state.Binding[bool]
	BindTitle                                                 state.Binding[string]
	Trigger                                                   []string
	Placement                                                 Placement
	Arrow, PointAtCenter, AutoAdjustOverflow                  option.Value[bool]
	ArrowWhen, PointAtCenterWhen                              state.Condition
	Overflow                                                  *Overflow
	Align                                                     Align
	BuiltinPlacements                                         map[Placement]Align
	MouseEnterDelay, MouseLeaveDelay                          option.Value[float64]
	DestroyOnHidden, DestroyTooltipOnHide, Fresh, ForceRender option.Value[bool]
	PopupContainer, TooltipContainer                          string
	ZIndex                                                    option.Value[float64]
	MotionName                                                string
	Color                                                     option.Value[string]
	ClassNames                                                semantic.ClassNames
	Styles                                                    semantic.Styles
	Style                                                     semantic.Style
	ResolveSemantic                                           semantic.Resolver
	OverlayClass                                              string
	OverlayStyle, OverlayInnerStyle                           semantic.Style
	OnOpenChange, AfterOpenChange                             event.Binding[bool]
}
type UniqueOptions struct {
	ID       string
	Disabled bool
}

func UniqueProvider(p UniqueOptions, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if p.ID == "" {
			return fmt.Errorf("tooltip: UniqueProvider needs a stable ID")
		}
		name := p.ID
		if p.Disabled {
			name = ""
		}
		ctx, nodes := render.Children(ctx, children)
		if name != "" {
			name = "explicit:" + name
		}
		if name == "" {
			return render.Group(nodes...).Render(tooltipcontext.With(ctx, ""), w)
		}
		metadata, err := render.TooltipProviderContext(ctx)
		if err != nil {
			return err
		}
		provider := tooltipcontext.WithProvider(ctx, name, ctx, metadata)
		if err = render.Group(nodes...).Render(provider, w); err != nil {
			return err
		}
		return render.TooltipProviderMarker(ctx, w, name)
	})
}

// CloneProps returns an independent snapshot using the component's canonical clone.
func CloneProps(p Props) Props { return clone(p) }

func clone(p Props) Props {
	p.TriggerAttrs = maps.Clone(p.TriggerAttrs)
	p.Trigger = slices.Clone(p.Trigger)
	p.Events = slices.Clone(p.Events)
	p.TriggerStyle = maps.Clone(p.TriggerStyle)
	p.Style = maps.Clone(p.Style)
	p.OverlayStyle = maps.Clone(p.OverlayStyle)
	p.OverlayInnerStyle = maps.Clone(p.OverlayInnerStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	if p.Overflow != nil {
		v := *p.Overflow
		p.Overflow = &v
	}
	p.Align = popupalign.Clone(p.Align)
	if p.BuiltinPlacements != nil {
		v := map[Placement]Align{}
		for k, a := range p.BuiltinPlacements {
			v[k] = popupalign.Clone(a)
		}
		p.BuiltinPlacements = v
	}
	return p
}
func truthy(n content.Node) bool {
	switch n.Kind() {
	case "", "null":
		return false
	case "bool":
		return n.BoolValue()
	case "number":
		return n.NumberValue() != 0
	case "text":
		return n.TextValue() != ""
	}
	return true
}
func zero(n content.Node) bool { return n.Kind() == "number" && n.NumberValue() == 0 }
func cached(b []byte) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, e := w.Write(b); return e })
}
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props)
		family, isPopover := popupfamily.Current(ctx)
		ctx = popupfamily.Clear(ctx)
		kind := "tooltip"
		semanticParts := []string{"root", "container", "arrow", "trigger"}
		if isPopover {
			kind = "popover"
			semanticParts = append(semanticParts, "title", "content")
			if family.Popconfirm != nil {
				semanticParts = append(semanticParts, "confirmTitle", "confirmContent", "confirmIcon")
			}
		}
		for _, n := range []content.Node{p.Title, p.Overlay} {
			if err := n.Validate(); err != nil {
				return err
			}
		}
		if p.PrepareTitle != nil && (p.Title.IsSet() || p.Overlay.IsSet() || p.BindTitle.IsSet()) {
			return fmt.Errorf("tooltip: title owners are exclusive")
		}
		if p.ContentSource != nil && (p.Title.IsSet() || p.Overlay.IsSet() || p.BindTitle.IsSet() || p.PrepareTitle != nil) {
			return fmt.Errorf("tooltip: asynchronous content requires its own title slot")
		}
		if p.Bind.IsSet() && (p.Open.IsSet() || p.DefaultOpen.IsSet()) {
			return fmt.Errorf("tooltip: open owners are exclusive")
		}
		if p.BindTitle.IsSet() && (p.Title.IsSet() || p.Overlay.IsSet()) {
			return fmt.Errorf("tooltip: title binding and static title are exclusive")
		}

		var err error
		p.TriggerAttrs, err = render.NativeAttributes(p.TriggerAttrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(p.TriggerAttrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Tooltip
		if isPopover {
			defaults = nil
		}
		if defaults == nil {
			defaults = &config.TooltipConfig{}
		}
		prefix, err := config.Prefix(ctx, kind, p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.id != "" {
			if stable != "" && stable != p.Ref.id {
				return fmt.Errorf("tooltip: ID and Ref disagree")
			}
			stable = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, stable, kind, p.Key)
		if err != nil {
			return err
		}
		selectedTitle := p.Title
		if !zero(p.Title) && truthy(p.Overlay) {
			selectedTitle = p.Overlay
		}
		if p.PrepareTitle != nil {
			selectedTitle = content.View(templ.NopComponent)
		}
		if p.ContentSource != nil && !isPopover {
			selectedTitle = content.View(p.ContentSource.Slot())
		}

		open := p.Open.Or(p.DefaultOpen.Or(false))
		if p.Open.IsNull() {
			open = false
		}
		var binding, titleBinding *protocol.ValueBinding
		if p.Bind.IsSet() {
			raw, v, e := p.Bind.Source(ctx)
			if e != nil {
				return e
			}
			open = v
			var b protocol.ValueBinding
			if err = json.Unmarshal(raw, &b); err != nil {
				return err
			}
			binding = &b
		}
		if p.BindTitle.IsSet() {
			raw, v, e := p.BindTitle.Source(ctx)
			if e != nil {
				return e
			}
			selectedTitle = content.Text(v)
			var b protocol.ValueBinding
			if err = json.Unmarshal(raw, &b); err != nil {
				return err
			}
			titleBinding = &b
		}

		trigger := p.Trigger
		if trigger == nil {
			trigger = defaults.Trigger
		}
		if trigger == nil {
			trigger = []string{"hover"}
		}
		for _, name := range trigger {
			if !slices.Contains([]string{"hover", "focus", "click", "contextMenu", "touch"}, name) {
				return fmt.Errorf("tooltip: invalid trigger")
			}
		}
		placement := p.Placement
		if placement == "" {
			placement = Top
		}
		if !slices.Contains(placements, string(placement)) {
			return fmt.Errorf("tooltip: invalid placement")
		}
		enter := p.MouseEnterDelay.Or(defaults.MouseEnterDelay.Or(.1))
		leave := p.MouseLeaveDelay.Or(defaults.MouseLeaveDelay.Or(.1))
		for _, v := range []float64{enter, leave, p.ZIndex.Or(0)} {
			if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) > 9007199254740991 {
				return fmt.Errorf("tooltip: unsafe scalar")
			}
		}
		if titleBinding != nil && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("tooltip: bound title needs declarative styles")
		}
		color := p.Color.Or("")
		custom := semantic.Style{}
		arrowStyle := semantic.Style{}
		if color != "" && !isPreset(color) {
			contrast, e := themeengine.TooltipContrast(color)
			if e != nil {
				return e
			}
			custom["background"] = color
			custom["--"+strings.ReplaceAll(settings.PrefixCls, ".", "")+"-tooltip-overlay-color"] = contrast["color"].(string)
			arrowStyle["--"+strings.ReplaceAll(settings.PrefixCls, ".", "")+"-tooltip-arrow-background-color"] = color
		}
		align, err := popupalign.Encode("tooltip", p.Align)
		if err != nil {
			return err
		}
		builtin := map[string]protocol.TooltipAlign{}
		for name, a := range p.BuiltinPlacements {
			if !slices.Contains(placements, string(name)) {
				return fmt.Errorf("tooltip: invalid custom placement")
			}
			v, e := popupalign.Encode("tooltip", a)
			if e != nil {
				return e
			}
			builtin[string(name)] = v
		}
		var overflowWire *protocol.TooltipAlign
		if p.Overflow != nil {
			if p.AutoAdjustOverflow.IsSet() {
				return fmt.Errorf("tooltip: overflow object and boolean are exclusive")
			}
			v, e := popupalign.Encode("tooltip", Align{Overflow: p.Overflow})
			if e != nil {
				return e
			}
			overflowWire = &v
		}
		if err = semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"container": custom, "root": arrowStyle, "trigger": p.TriggerStyle}}, "container", "root", "trigger"); err != nil {
			return err
		}
		if isPopover && family.Prepare != nil {
			family, err = family.Prepare(ctx)
			if err != nil {
				return err
			}
		}
		hasTitle := truthy(selectedTitle) || zero(selectedTitle)
		if isPopover {
			hasTitle = family.Overlay.TitleRenderable || family.Overlay.ContentRenderable
		}
		controlled := p.Open.IsSet() || p.Bind.IsSet()
		visible := open && !p.Disabled.Or(false) && (controlled || isPopover || hasTitle)
		states := []protocol.SemanticState{}
		if isPopover {
			for _, selected := range family.Semantics {
				v := selected
				styles := []protocol.SemanticStyle{}
				for _, style := range selected.Styles {
					switch style.Part {
					case "root":
						styles = append(styles, semanticstyles.MergeOrderedStyles("root", semanticstyles.OrderedStyle("root", arrowStyle), style))
					case "container":
						styles = append(styles, semanticstyles.MergeOrderedStyles("container", style, semanticstyles.OrderedStyle("container", p.OverlayInnerStyle, custom)))
					default:
						styles = append(styles, style)
					}
				}
				styles = append(styles, semanticstyles.OrderedStyle("trigger", p.TriggerStyle))
				v.Styles = styles
				states = append(states, v)
			}
		} else {
			for _, visible := range []bool{false, true} {
				normalized := clone(p)
				if p.Bind.IsSet() {
					normalized.Open = option.Some(visible)
				}
				normalized.Trigger = slices.Clone(trigger)
				normalized.MouseEnterDelay = option.Some(enter)
				normalized.MouseLeaveDelay = option.Some(leave)
				normalized.DestroyOnHidden = option.Some(p.DestroyOnHidden.Or(p.DestroyTooltipOnHide.Or(false)))
				provider, local := semantic.Slots{}, semantic.Slots{}
				if defaults.Resolve.IsSet() {
					provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(normalized)})
					if err != nil {
						return err
					}
				}
				if p.ResolveSemantic != nil {
					local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(normalized)}))
				}
				for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
					if err = semanticstyles.ValidateSlots(slot, "root", "container", "arrow"); err != nil {
						return err
					}
				}
				styles := []protocol.SemanticStyle{
					semanticstyles.OrderedStyle("arrow", defaults.Styles["arrow"], provider.Styles["arrow"], p.Styles["arrow"], local.Styles["arrow"]),
					semanticstyles.OrderedStyle("container", defaults.Styles["container"], provider.Styles["container"], p.Styles["container"], local.Styles["container"], p.OverlayInnerStyle, custom),
					semanticstyles.OrderedStyle("root", arrowStyle, defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.OverlayStyle),
					semanticstyles.OrderedStyle("trigger", p.TriggerStyle),
				}

				state := "closed"
				if visible {
					state = "open"
				}
				states = append(states, protocol.SemanticState{Key: state, ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles})
			}
		}

		if err = semanticstyles.Validate(states, semanticParts...); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}

		container := p.PopupContainer
		if container == "" {
			container = p.TooltipContainer
			if container == "" {
				container = settings.PopupContainer
			}
		}
		unique := tooltipcontext.Current(ctx)
		if isPopover && !family.Unique {
			unique = ""
		}
		titleWire := protocol.ContentNode{Kind: "undefined"}
		if selectedTitle.Kind() != "view" && selectedTitle.Kind() != "ref" {
			raw, e := selectedTitle.MarshalJSON()
			if e != nil {
				return e
			}
			if e = json.Unmarshal(raw, &titleWire); e != nil {
				return e
			}
		}
		onChange, err := control.Event(ctx, p.OnOpenChange)
		if err != nil {
			return err
		}
		after, err := control.Event(ctx, p.AfterOpenChange)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		if p.Arrow.IsSet() && p.ArrowWhen.IsSet() || p.PointAtCenter.IsSet() && p.PointAtCenterWhen.IsSet() {
			return fmt.Errorf("tooltip: use either a static arrow option or its condition")
		}
		arrowWhen, _, err := control.Condition(ctx, p.ArrowWhen)
		if err != nil {
			return err
		}
		centerWhen, _, err := control.Condition(ctx, p.PointAtCenterWhen)
		if err != nil {
			return err
		}
		c := protocol.TooltipConfig{ArrowWhen: arrowWhen, PointAtCenterWhen: centerWhen, TriggerId: id + "-trigger", ContentId: id + "-content", PopupId: id + "-popup", Open: open, Controlled: controlled, Disabled: p.Disabled.Or(false), HasTitle: hasTitle, Title: titleWire, TitleBinding: titleBinding, Binding: binding, Placement: string(placement), Triggers: trigger, ShowArrow: p.Arrow.Or(defaults.Arrow.Or(true)), PointAtCenter: p.PointAtCenter.Or(defaults.PointAtCenter.Or(false)), EnterDelay: enter * 1000, LeaveDelay: leave * 1000, Destroy: p.DestroyOnHidden.Or(p.DestroyTooltipOnHide.Or(false)), Fresh: p.Fresh.Or(false), ForceRender: p.ForceRender.Or(false), OpenClass: p.OpenClass, RootClass: strings.TrimSpace(p.OverlayClass + " " + p.RootClass + " " + defaults.Class), Rtl: settings.Direction == config.RTL, Prefix: prefix, AntPrefix: settings.PrefixCls, Container: container, Unique: unique, Color: color, Adjust: p.AutoAdjustOverflow.Or(true), Align: align, Placements: builtin, Overflow: overflowWire, MotionName: p.MotionName, Semantics: states, OnChange: onChange, AfterChange: after, Events: events, Warnings: []protocol.DevWarning{}}
		if c.ContentSource, err = contents.AsyncContent(ctx, p.ContentSource); err != nil {
			return err
		}
		if isPopover {
			c.Kind = &kind
			metadata := family.Overlay
			c.Overlay = &metadata
			c.Popconfirm = family.Popconfirm
		}
		if p.TriggerID != "" {
			c.TriggerId = p.TriggerID
		}
		if p.ContentID != "" {
			c.ContentId = p.ContentID
		}
		for _, reserved := range []string{c.TriggerId, c.PopupId, c.ContentId} {
			if err = scope.ClaimID(reserved); err != nil {
				return err
			}
		}
		if c.OpenClass == "" {
			c.OpenClass = prefix + "-open"
		}
		c.KeepOpenClasses = []string{}
		for _, class := range strings.Fields(c.OpenClass) {
			if slices.Contains(strings.Fields(p.TriggerClass), class) {
				c.KeepOpenClasses = append(c.KeepOpenClasses, class)
			}
		}

		if c.MotionName == "" {
			if isPopover {
				c.MotionName = settings.PrefixCls + "-zoom-big"
			} else {
				c.MotionName = settings.PrefixCls + "-zoom-big-fast"
			}
		}
		if _, ok := p.ZIndex.Get(); ok {
			z := p.ZIndex.Or(0)
			c.ZIndex = &z
		}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		for _, d := range []struct {
			on        bool
			old, next string
		}{{!isPopover && p.OverlayStyle != nil, "overlayStyle", "styles.root"}, {p.OverlayInnerStyle != nil, "overlayInnerStyle", "styles.container"}, {!isPopover && p.OverlayClass != "", "overlayClassName", "classNames.root"}, {p.DestroyTooltipOnHide.IsSet(), "destroyTooltipOnHide", "destroyOnHidden"}} {
			if d.on {
				c.Warnings = append(c.Warnings, devwarning.Add(ctx, "Tooltip", "deprecated", "`"+d.old+"` is deprecated. Please use `"+d.next+"` instead.", strict)...)
			}
		}
		encoded, err := protocol.Marshal("TooltipConfig", c)
		if err != nil {
			return err
		}
		ctx, nodes := render.Children(ctx, children)
		var body bytes.Buffer
		if err = render.Group(nodes...).Render(ctx, &body); err != nil {
			return err
		}
		attrs := maps.Clone(p.TriggerAttrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["id"] = c.TriggerId
		attrs["data-antgo-tooltip-trigger"] = id
		attrs["data-antgo-semantic-part"] = "trigger"
		attrs["data-antgo-semantic-part-owner"] = id
		classes := p.TriggerClass
		if visible {
			classes = strings.TrimSpace(classes + " " + c.OpenClass)
		}
		attrs["class"] = classes
		attrs["data-antgo-reset"] = "false"
		attrs["data-antgo-semantic-owner"] = c.TriggerId
		attrs["data-antgo-semantic-state"] = "static"
		if visible {
			v := ""
			if prior, ok := attrs["aria-describedby"]; ok {
				v = fmt.Sprint(prior) + " "
			}
			attrs["aria-describedby"] = v + c.ContentId
		}
		triggerState := []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": p.TriggerStyle})}}
		triggerCSS, e := semanticstyles.OwnedCSS(c.TriggerId, triggerState)
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id+":trigger"), c.TriggerId, triggerCSS); e != nil {
			return e
		}

		triggerNode := element.HTML("span")(attrs, cached(body.Bytes()))
		if p.RenderTrigger != nil {
			triggerNode = p.RenderTrigger(attrs, cached(body.Bytes()))
			if triggerNode == nil {
				return fmt.Errorf("tooltip: nil trigger renderer")
			}
			triggerNode = render.ForwardIdentity(c.TriggerId, triggerNode)
		}
		var prepared bytes.Buffer
		if isPopover {
			component, e := family.Render(ctx, id, prefix)
			if e != nil {
				return e
			}
			if component == nil {
				return fmt.Errorf("popover: nil overlay renderer")
			}
			selectedTitle = content.View(component)
		}
		if p.PrepareTitle != nil {
			component := p.PrepareTitle()
			if component == nil {
				return fmt.Errorf("tooltip: nil prepared title")
			}
			selectedTitle = content.View(component)
		}
		baseTitleCtx := ctx
		if !isPopover || family.Unique {
			baseTitleCtx = tooltipcontext.Provider(ctx)
		}
		baseTitleCtx = render.WithIdentityFrom(baseTitleCtx, ctx)
		titleCtx := compact.With(control.WithoutField(control.WithoutStatus(templ.ClearChildren(baseTitleCtx))), nil)
		if err = func() error {
			// The source is inert in SSR even for an initially open/force-render popup.
			// Declare IDs/models/resources now; publish its style consumers on activation.
			done := scope.DeferStyles()
			defer done()
			return contents.Render(selectedTitle, nil).Render(titleCtx, &prepared)
		}(); err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		if isPopover {
			if err = scope.RequireSharedStyle(popoverstyles.ID(prefix, strings.ReplaceAll(settings.PrefixCls, ".", "")), func() string { return popoverstyles.CSS(prefix, strings.ReplaceAll(settings.PrefixCls, ".", "")) }); err != nil {
				return err
			}
		} else if !resolved.ZeroRuntime {
			if err = scope.RequireSharedStyle(tooltipstyles.ID(prefix, strings.ReplaceAll(settings.PrefixCls, ".", "")), func() string { return tooltipstyles.CSS(prefix, strings.ReplaceAll(settings.PrefixCls, ".", "")) }); err != nil {
				return err
			}
		}
		scope.Require(kind)
		consumer := false
		if isPopover {
			consumer, err = configuration.TokenConsumer(ctx, "Popover")
			if err != nil {
				return err
			}
		}
		return template(view{Consumer: consumer, Kind: kind, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), Open: open, Trigger: triggerNode, Title: cached(prepared.Bytes())}).Render(ctx, w)
	})
}
func isPreset(color string) bool {
	return slices.Contains([]string{"blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "lime", "gold"}, strings.TrimSuffix(color, "-inverse"))
}
