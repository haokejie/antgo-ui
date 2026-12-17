package carousel

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/carouselstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"strconv"
	"strings"
)

type physical struct {
	Role                Role
	SourceIndex, Index  int
	Key                 string
	Classes             []string
	AriaHidden, Present bool
}
type dot struct{ Active bool }
type nativeView struct {
	Slides                                                         []physical
	Dots                                                           []dot
	Arrows, PreviousDisabled, NextDisabled, Vertical, RTL, Unslick bool
}
type initialView struct {
	MaxDots                      int
	Groups                       [][][]int
	State                        json.RawMessage
	View                         nativeView
	Dormant                      []physical
	SemanticCSS, PresentationCSS string
}
type slideView struct {
	physical
	Rows [][]slideItem
}
type slideItem struct {
	Index int
	Attrs templ.Attributes
	Class string
	Body  templ.Component
}
type view struct {
	Paging, ExtraPages                                                                                templ.Component
	PrevArrow, NextArrow                                                                              templ.Component
	Consumer                                                                                          bool
	ID, Prefix, Classes, InnerClass, Config, Theme, CSSVar, StateKey, DotsClass, PrevLabel, NextLabel string
	Native                                                                                            nativeView
	Slides                                                                                            []slideView
	Dormant                                                                                           []slideView
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("carousel-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := cloneProps(frozen)
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("carousel: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		s, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "carousel", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "carousel", p.PrefixCls)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		var placementBinding *protocol.ValueBinding
		if p.BindDotPlacement.IsSet() {
			if p.DotPlacement != "" || p.DotPosition != "" || p.Vertical.IsSet() {
				return fmt.Errorf("carousel: BindDotPlacement conflicts with DotPlacement, DotPosition or Vertical")
			}
			value, _, binding, err := control.Resolve(control.WithoutField(ctx), option.Value[DotPlacement]{}, option.Value[DotPlacement]{}, p.BindDotPlacement, "")
			if err != nil {
				return err
			}
			if err = control.ValidateStringBinding(ctx, binding, "carousel"); err != nil {
				return err
			}
			switch value {
			case Top, Bottom, Start, End:
			default:
				return fmt.Errorf("carousel: invalid bound dot placement %q", value)
			}
			placementBinding = binding
			p.DotPlacement = value
		}
		settings, placement, dots, duration, dotsClass, e := normalized(p, s.Direction == config.RTL)
		if e != nil {
			return e
		}
		defaults := s.Carousel
		if defaults == nil {
			defaults = &config.CarouselConfig{}
		}
		inner := semanticstyles.OrderedStyle("inner", defaults.Style, p.Style)
		if e = semanticstyles.Validate([]protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{inner}}}, "inner"); e != nil {
			return e
		}
		hash := themestyle.HashClass(s.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		consumer, e := configuration.TokenConsumer(ctx, "Carousel")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(carouselstyles.IDWithIcon(prefix, hash, s.CSSVar.Prefix, s.PrefixCls, s.IconPrefixCls), carouselstyles.CSSWithIcon(prefix, hash, s.CSSVar.Prefix, s.PrefixCls, s.IconPrefixCls)); e != nil {
				return e
			}
		}
		prev, e := s.Locale.Text("Carousel", "prevSlide")
		if e != nil {
			return e
		}
		next, e := s.Locale.Text("Carousel", "nextSlide")
		if e != nil {
			return e
		}
		if settings["rtl"] == true && settings["vertical"] != true {
			prev, next = next, prev
		}
		slides := []map[string]any{}
		seen := map[string]bool{}
		for i, slide := range p.Slides {
			if slide.Content != nil && slide.ContentFor != nil {
				return fmt.Errorf("carousel: Content and ContentFor are mutually exclusive")
			}
			if e = render.Attributes(slide.Attrs, "class", "style", "tabindex", "data-index"); e != nil {
				return e
			}
			k := slide.Key.Canonical()
			if k == "" {
				k = "index:" + strconv.Itoa(i)
			}
			if seen[k] {
				return fmt.Errorf("carousel: duplicate slide key")
			}
			seen[k] = true
			entry := map[string]any{"key": k, "source": "slide-" + strconv.Itoa(i)}
			if settings["variableWidth"] == true {
				width, err := numeric(slide.Width, 0, true)
				if err != nil {
					return fmt.Errorf("carousel: slide %d requires a positive Width with VariableWidth", i)
				}
				entry["width"] = width
			} else if slide.Width.IsSet() && !p.VariableWidth.Or(false) {
				return fmt.Errorf("carousel: Width requires VariableWidth")
			}
			if len(slide.Style) != 0 {
				style := semanticstyles.OrderedStyle("slide", slide.Style)
				if err := semanticstyles.Validate([]protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{style}}}, "slide"); err != nil {
					return err
				}
				entry["style"] = style
			}
			slides = append(slides, entry)
		}
		events, e := control.DOMEvents(ctx, p.Events)
		if e != nil {
			return e
		}
		wire := map[string]any{"settings": settings, "slides": slides, "dots": dots, "dotsClass": strings.TrimSpace(templ.Classes("slick-dots", "slick-dots-"+string(placement), dotsClass).String()), "dotPlacement": placement, "dotDuration": duration, "callerClass": strings.TrimSpace(templ.Classes(p.Class, defaults.Class).String()), "rootClass": p.RootClass, "innerStyle": inner, "rootPrefix": s.PrefixCls, "hashClass": hash, "zeroRuntime": zero, "prevLabel": prev, "nextLabel": next, "events": events}
		if placementBinding != nil {
			wire["dotPlacementBinding"] = placementBinding
		}
		if p.VariableWidth.Or(false) && settings["variableWidth"] == false {
			if warnings := devwarning.Add(ctx, "Carousel", "usage", "variableWidth is not supported in case of rows > 1 or slidesPerRow > 1", s.Warning == nil || s.Warning.Strict.Or(true)); len(warnings) > 0 {
				wire["warnings"] = warnings
			}
		}
		responsive, e := responsiveSettings(p.Responsive)
		if e != nil {
			return e
		}
		if len(responsive) > 0 {
			wire["responsive"] = responsive
		}
		if nav := p.AsNavFor.ID(); nav != "" {
			if strings.ContainsAny(nav, " \t\n\r\x00") || nav == id {
				return fmt.Errorf("carousel: invalid AsNavFor reference")
			}
			wire["asNavFor"] = nav
		}
		before, e := control.Event(ctx, p.OnBeforeChange)
		if e != nil {
			return e
		}
		if before != nil {
			wire["onBeforeChange"] = before
		}
		after, e := control.Event(ctx, p.OnAfterChange)
		if e != nil {
			return e
		}
		if after != nil {
			wire["onAfterChange"] = after
		}
		swipe, e := control.Event(ctx, p.OnSwipe)
		if e != nil {
			return e
		}
		if swipe != nil {
			wire["onSwipe"] = swipe
		}
		swipeEnd, e := control.Event(ctx, p.OnSwipeEnd)
		if e != nil {
			return e
		}
		if swipeEnd != nil {
			wire["onSwipeEnd"] = swipeEnd
		}
		lazy, e := control.Event(ctx, p.OnLazyLoad)
		if e != nil {
			return e
		}
		if lazy != nil {
			wire["onLazyLoad"] = lazy
		}
		lazyError, e := control.Event(ctx, p.OnLazyLoadError)
		if e != nil {
			return e
		}
		if lazyError != nil {
			wire["onLazyLoadError"] = lazyError
		}
		edge, e := control.Event(ctx, p.OnEdge)
		if e != nil {
			return e
		}
		if edge != nil {
			wire["onEdge"] = edge
		}
		init, e := control.Event(ctx, p.OnInit)
		if e != nil {
			return e
		}
		if init != nil {
			wire["onInit"] = init
		}
		reinit, e := control.Event(ctx, p.OnReInit)
		if e != nil {
			return e
		}
		if reinit != nil {
			wire["onReInit"] = reinit
		}
		encoded, e := protocol.Marshal("CarouselConfig", wire)
		if e != nil {
			return e
		}
		var initial initialView
		if e = run(ctx, "prepare", map[string]any{"id": id, "config": wire}, &initial); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, initial.SemanticCSS); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-carousel", id+":motion:carousel", initial.PresentationCSS); e != nil {
			return e
		}
		prepareItem := func(physical physical, index int) (slideItem, error) {
			if index < 0 || index >= len(p.Slides) {
				return slideItem{}, fmt.Errorf("carousel: invalid source slide")
			}
			slide := p.Slides[index]
			attrs := maps.Clone(slide.Attrs)
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			if declared, ok := attrs["id"]; ok {
				nativeID, ok := declared.(string)
				if !ok {
					return slideItem{}, fmt.Errorf("carousel: slide id must be string")
				}
				if e = scope.ClaimID(nativeID); e != nil {
					return slideItem{}, e
				}
			}
			child := slide.Content
			if slide.ContentFor != nil {
				child = slide.ContentFor(physical.Role, index)
			}
			var b bytes.Buffer
			if child != nil {
				if e = child.Render(control.WithoutField(ctx), &b); e != nil {
					return slideItem{}, e
				}
			}
			return slideItem{Index: index, Attrs: attrs, Class: slide.Class, Body: templ.Raw(b.String())}, nil
		}
		prepareSlide := func(physical physical) (slideView, error) {
			if physical.SourceIndex < 0 || physical.SourceIndex >= len(initial.Groups) {
				return slideView{}, fmt.Errorf("carousel: invalid slide group")
			}
			view := slideView{physical: physical}
			if !physical.Present {
				defer scope.DeferStyles()()
			}
			for _, indices := range initial.Groups[physical.SourceIndex] {
				row := make([]slideItem, 0, len(indices))
				for _, index := range indices {
					item, err := prepareItem(physical, index)
					if err != nil {
						return slideView{}, err
					}
					row = append(row, item)
				}
				view.Rows = append(view.Rows, row)
			}
			return view, nil
		}
		renderSlides := func(rows []physical) ([]slideView, error) {
			rendered := make([]slideView, 0, len(rows))
			for _, row := range rows {
				slide, err := prepareSlide(row)
				if err != nil {
					return nil, err
				}
				rendered = append(rendered, slide)
			}
			return rendered, nil
		}
		rendered, e := renderSlides(initial.View.Slides)
		if e != nil {
			return e
		}
		dormant, e := renderSlides(initial.Dormant)
		if e != nil {
			return e
		}
		scope.Require("carousel")
		v := view{ID: id, Prefix: prefix, Classes: strings.TrimSpace(templ.Classes(prefix, templ.KV(prefix+"-rtl", initial.View.RTL), templ.KV(prefix+"-vertical", initial.View.Vertical), hash, s.CSSVar.Key, p.RootClass).String()), InnerClass: strings.TrimSpace(templ.Classes("slick-slider", wire["callerClass"], templ.KV("slick-vertical", initial.View.Vertical), "slick-initialized").String()), Config: string(encoded), Theme: theme, CSSVar: s.CSSVar.Key, Consumer: consumer, StateKey: render.StateKey(id, p.Key), DotsClass: wire["dotsClass"].(string), PrevLabel: prev, NextLabel: next, Native: initial.View, Slides: rendered, Dormant: dormant}
		if v.Native.Arrows || hasResponsiveArrows(p.Responsive) {
			v.PrevArrow, e = prepareArrow(ctx, scope, v, false, p.PrevArrow)
			if e != nil {
				return e
			}
			v.NextArrow, e = prepareArrow(ctx, scope, v, true, p.NextArrow)
			if e != nil {
				return e
			}
		}
		if e = preparePaging(ctx, scope, p, &v, initial.MaxDots); e != nil {
			return e
		}
		return template(v).Render(control.WithoutField(ctx), w)
	})
}
func arrowLabel(v view, next bool) string {
	if next {
		return v.NextLabel
	}
	return v.PrevLabel
}
func arrowName(next bool) string {
	if next {
		return "next"
	}
	return "previous"
}
