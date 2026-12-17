// Package popover displays an anchored card with independently rendered title
// and content, using the library's single popup controller.
package popover

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/popupfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"slices"
	"strings"
)

type Placement = tooltip.Placement
type Overflow = tooltip.Overflow
type Align = tooltip.Align
type Ref = tooltip.Ref

const (
	Top         = tooltip.Top
	Bottom      = tooltip.Bottom
	Left        = tooltip.Left
	Right       = tooltip.Right
	TopLeft     = tooltip.TopLeft
	TopRight    = tooltip.TopRight
	BottomLeft  = tooltip.BottomLeft
	BottomRight = tooltip.BottomRight
	LeftTop     = tooltip.LeftTop
	LeftBottom  = tooltip.LeftBottom
	RightTop    = tooltip.RightTop
	RightBottom = tooltip.RightBottom
)

func NewRef(id string) Ref { return tooltip.NewRef(id) }

type Props struct {
	ID, PrefixCls, RootClass, Class, OpenClass string
	TriggerID, ContentID                       string
	Key                                        key.Value
	Ref                                        Ref
	Title, Content                             content.Node
	ContentSource                              *content.AsyncSource
	// Render functions execute only on an actual Go render. They are not serialized.
	RenderTitle, RenderContent                                func() content.Node
	BindTitle, BindContent                                    state.Binding[string]
	RenderTrigger                                             element.Renderer
	TriggerAttrs                                              templ.Attributes
	TriggerClass                                              string
	TriggerStyle                                              semantic.Style
	Events                                                    event.DOMEvents
	Open, DefaultOpen, Disabled                               option.Value[bool]
	Bind                                                      state.Binding[bool]
	Unique                                                    option.Value[bool]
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

var parts = []string{"root", "container", "arrow", "title", "content"}

func clone(p Props) Props {
	p.TriggerAttrs = maps.Clone(p.TriggerAttrs)
	p.Trigger = slices.Clone(p.Trigger)
	p.Events = slices.Clone(p.Events)
	p.TriggerStyle = maps.Clone(p.TriggerStyle)
	p.Style = maps.Clone(p.Style)
	p.OverlayStyle = maps.Clone(p.OverlayStyle)
	p.OverlayInnerStyle = maps.Clone(p.OverlayInnerStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	if p.Overflow != nil {
		v := *p.Overflow
		p.Overflow = &v
	}
	cloneAlign := func(a Align) Align {
		a.Points = slices.Clone(a.Points)
		a.Offset = slices.Clone(a.Offset)
		a.TargetOffset = slices.Clone(a.TargetOffset)
		if a.Overflow != nil {
			v := *a.Overflow
			a.Overflow = &v
		}
		return a
	}
	p.Align = cloneAlign(p.Align)
	if p.BuiltinPlacements != nil {
		v := map[Placement]Align{}
		for name, a := range p.BuiltinPlacements {
			v[name] = cloneAlign(a)
		}
		p.BuiltinPlacements = v
	}
	return p
}
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props)
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		defaults := settings.Popover
		if defaults == nil {
			defaults = &config.PopoverConfig{}
		}
		prefix, e := config.Prefix(ctx, "popover", p.PrefixCls)
		if e != nil {
			return e
		}
		trigger := p.Trigger
		if trigger == nil {
			trigger = defaults.Trigger
		}
		if trigger == nil {
			trigger = []string{"hover"}
		}
		enter := p.MouseEnterDelay.Or(defaults.MouseEnterDelay.Or(.1))
		leave := p.MouseLeaveDelay.Or(defaults.MouseLeaveDelay.Or(.1))
		placement := p.Placement
		if placement == "" {
			placement = Top
		}
		if p.RenderTitle != nil && (p.Title.IsSet() || p.BindTitle.IsSet()) || p.BindTitle.IsSet() && p.Title.IsSet() {
			return fmt.Errorf("popover: title owners are exclusive")
		}
		if p.RenderContent != nil && (p.Content.IsSet() || p.BindContent.IsSet()) || p.BindContent.IsSet() && p.Content.IsSet() {
			return fmt.Errorf("popover: content owners are exclusive")
		}
		if (p.BindTitle.IsSet() || p.BindContent.IsSet()) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("popover: bound slot text requires declarative styles")
		}
		adapter := popupfamily.Popover{Unique: p.Unique.Or(false), Prepare: func(ctx context.Context) (popupfamily.Popover, error) {
			states := []protocol.SemanticState{}
			for _, open := range []bool{false, true} {
				normalized := clone(p)
				normalized.Placement = placement
				normalized.Trigger = slices.Clone(trigger)
				normalized.MouseEnterDelay = option.Some(enter)
				normalized.MouseLeaveDelay = option.Some(leave)
				if normalized.OverlayStyle == nil {
					normalized.OverlayStyle = semantic.Style{}
				}
				if p.Bind.IsSet() {
					normalized.Open = option.Some(open)
				}
				provider, local := semantic.Slots{}, semantic.Slots{}
				if defaults.Resolve.IsSet() {
					provider, e = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(normalized)})
					if e != nil {
						return popupfamily.Popover{}, e
					}
				}
				if p.ResolveSemantic != nil {
					local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(normalized)}))
				}
				for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
					if e = semanticstyles.ValidateSlots(s, parts...); e != nil {
						return popupfamily.Popover{}, e
					}
				}
				styles := []protocol.SemanticStyle{}
				for _, part := range parts {
					if part == "root" {
						styles = append(styles, semanticstyles.OrderedStyle(part, defaults.Styles[part], provider.Styles[part], defaults.Style, p.Styles[part], local.Styles[part], p.OverlayStyle))
					} else {
						styles = append(styles, semanticstyles.OrderedStyle(part, defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part]))
					}
				}

				name := "closed"
				if open {
					name = "open"
				}
				states = append(states, protocol.SemanticState{Key: name, ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles})
			}
			title, body := p.Title, p.Content
			if p.RenderTitle != nil {
				title = p.RenderTitle()
			}
			if p.RenderContent != nil {
				body = p.RenderContent()
			}
			if p.ContentSource != nil {
				if p.Content.IsSet() || p.RenderContent != nil || p.BindContent.IsSet() {
					return popupfamily.Popover{}, fmt.Errorf("popover: content owners are exclusive")
				}
				body = content.View(p.ContentSource.Slot())
			}
			for _, node := range []content.Node{title, body} {
				if e = node.Validate(); e != nil {
					return popupfamily.Popover{}, e
				}
			}
			overlay := protocol.PopoverOverlay{TitleRenderable: title.Renderable(), ContentRenderable: body.Renderable()}
			if p.BindTitle.IsSet() {
				b, v, e := stringBinding(ctx, p.BindTitle)
				if e != nil {
					return popupfamily.Popover{}, e
				}
				overlay.TitleBinding = b
				overlay.TitleRenderable = v != ""
				title = content.Text(v)
			}
			if p.BindContent.IsSet() {
				b, v, e := stringBinding(ctx, p.BindContent)
				if e != nil {
					return popupfamily.Popover{}, e
				}
				overlay.ContentBinding = b
				overlay.ContentRenderable = v != ""
				body = content.Text(v)
			}
			prepared := popupfamily.Popover{Semantics: states, Overlay: overlay, Unique: p.Unique.Or(false), Render: func(titleCtx context.Context, id, prefix string) (templ.Component, error) {
				return overlaySources(id, title, body), nil
			}}
			return prepared, nil
		}}
		common := tooltip.Props{ID: p.ID, PrefixCls: prefix, RootClass: p.RootClass, Class: p.Class, OpenClass: p.OpenClass, TriggerID: p.TriggerID, ContentID: p.ContentID, Key: p.Key, Ref: p.Ref, RenderTrigger: p.RenderTrigger, TriggerAttrs: p.TriggerAttrs, TriggerClass: p.TriggerClass, TriggerStyle: p.TriggerStyle, Events: p.Events, Open: p.Open, DefaultOpen: p.DefaultOpen, Disabled: p.Disabled, Bind: p.Bind, Trigger: trigger, Placement: placement, ArrowWhen: p.ArrowWhen, PointAtCenterWhen: p.PointAtCenterWhen, Arrow: p.Arrow, PointAtCenter: p.PointAtCenter, AutoAdjustOverflow: p.AutoAdjustOverflow, Overflow: p.Overflow, Align: p.Align, BuiltinPlacements: p.BuiltinPlacements, MouseEnterDelay: option.Some(enter), MouseLeaveDelay: option.Some(leave), DestroyOnHidden: p.DestroyOnHidden, DestroyTooltipOnHide: p.DestroyTooltipOnHide, Fresh: p.Fresh, ForceRender: p.ForceRender, PopupContainer: p.PopupContainer, TooltipContainer: p.TooltipContainer, ZIndex: p.ZIndex, MotionName: p.MotionName, Color: p.Color, OverlayInnerStyle: p.OverlayInnerStyle, OnOpenChange: p.OnOpenChange, AfterOpenChange: p.AfterOpenChange}
		common.ContentSource = p.ContentSource
		if !common.Arrow.IsSet() && !common.ArrowWhen.IsSet() {
			common.Arrow = defaults.Arrow
		}
		if !common.PointAtCenter.IsSet() && !common.PointAtCenterWhen.IsSet() {
			common.PointAtCenter = defaults.PointAtCenter
		}
		common.OverlayClass = strings.TrimSpace(p.OverlayClass + " " + defaults.Class)
		return tooltip.New(common, children...).Render(popupfamily.WithPopover(ctx, adapter), w)
	})
}
func stringBinding(ctx context.Context, b state.Binding[string]) (*protocol.ValueBinding, string, error) {
	raw, v, e := b.Source(ctx)
	if e != nil {
		return nil, "", e
	}
	p, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if e != nil {
		return nil, "", e
	}
	if e = control.ValidateStringBinding(ctx, &p, "popover"); e != nil {
		return nil, "", e
	}
	return &p, v, nil
}
func slotContent(n content.Node) templ.Component { return contents.Render(n, nil) }
