package carousel

import (
	"github.com/haokejie/antgo-ui/option"

	"fmt"
	"maps"
	"math"
	"regexp"
	"slices"
)

func cloneProps(p Props) Props {
	p.Style = maps.Clone(p.Style)
	p.Slides = slices.Clone(p.Slides)
	p.Events = slices.Clone(p.Events)
	p.Responsive = slices.Clone(p.Responsive)
	for i := range p.Slides {
		p.Slides[i].Style = maps.Clone(p.Slides[i].Style)
		p.Slides[i].Attrs = maps.Clone(p.Slides[i].Attrs)
	}
	return p
}
func unions(p Props) (bool, string, bool, bool, error) {
	dots, classes := true, ""
	switch v := p.Dots.(type) {
	case nil:
	case bool:
		dots = v
	case DotsOptions:
		classes = v.Class
	case *DotsOptions:
		if v != nil {
			classes = v.Class
		}
	default:
		return false, "", false, false, fmt.Errorf("carousel: Dots requires bool or DotsOptions")
	}
	autoplay, duration := false, false
	switch v := p.Autoplay.(type) {
	case nil:
	case bool:
		autoplay = v
	case AutoplayOptions:
		autoplay, duration = true, v.DotDuration
	case *AutoplayOptions:
		if v != nil {
			autoplay, duration = true, v.DotDuration
		}
	default:
		return false, "", false, false, fmt.Errorf("carousel: Autoplay requires bool or AutoplayOptions")
	}
	return dots, classes, autoplay, duration, nil
}
func numeric(v option.Value[float64], fallback float64, positive bool) (float64, error) {
	if v.IsNull() {
		return 0, fmt.Errorf("carousel: numeric option cannot be null")
	}
	n := v.Or(fallback)
	if math.IsNaN(n) || math.IsInf(n, 0) || n < 0 || positive && n == 0 {
		return 0, fmt.Errorf("carousel: invalid finite numeric option")
	}
	return n, nil
}
func normalized(p Props, providerRTL bool) (map[string]any, DotPlacement, bool, bool, string, error) {
	for _, v := range []option.Value[bool]{p.Fade, p.Vertical, p.RTL, p.Draggable, p.WaitForAnimate, p.Infinite, p.Accessibility, p.AdaptiveHeight, p.Swipe, p.TouchMove, p.PauseOnHover, p.PauseOnFocus, p.PauseOnDotsHover, p.FocusOnSelect, p.SwipeToSlide, p.UseCSS, p.UseTransform, p.CenterMode, p.VariableWidth} {
		if v.IsNull() {
			return nil, "", false, false, "", fmt.Errorf("carousel: boolean option cannot be null")
		}
	}
	rows, columns := p.Rows.Or(1), p.SlidesPerRow.Or(1)
	if p.Rows.IsNull() || p.SlidesPerRow.IsNull() || rows < 1 || columns < 1 || rows > 9_007_199_254_740_991/columns {
		return nil, "", false, false, "", fmt.Errorf("carousel: rows and slidesPerRow must be positive safe counts")
	}
	if p.InitialSlide.IsNull() {
		return nil, "", false, false, "", fmt.Errorf("carousel: initialSlide cannot be null")
	}
	if p.Effect != "" && p.Effect != ScrollX && p.Effect != Fade {
		return nil, "", false, false, "", fmt.Errorf("carousel: invalid effect")
	}
	if p.LazyLoad != "" && p.LazyLoad != LazyOnDemand && p.LazyLoad != LazyProgressive {
		return nil, "", false, false, "", fmt.Errorf("carousel: invalid lazyLoad")
	}
	if !validCenterPadding(p.CenterPadding) {
		return nil, "", false, false, "", fmt.Errorf("carousel: centerPadding requires nonnegative px or %%")
	}
	placement := p.DotPlacement
	if placement == "" {
		placement = DotPlacement(p.DotPosition)
	}
	switch placement {
	case "":
		placement = Bottom
	case "left":
		placement = Start
	case "right":
		placement = End
	}
	if placement != Top && placement != Bottom && placement != Start && placement != End {
		return nil, "", false, false, "", fmt.Errorf("carousel: invalid dot placement")
	}
	vertical := p.Vertical.Or(placement == Start || placement == End)
	// A bound placement can return to horizontal after a vertical first render.
	// Keep the horizontal preference for Slick to resolve on each axis change.
	rtl := p.RTL.Or(providerRTL) && (!vertical || p.BindDotPlacement.IsSet())
	dots, classes, autoplay, duration, e := unions(p)
	if e != nil {
		return nil, "", false, false, "", e
	}
	s := map[string]any{"accessibility": p.Accessibility.Or(true), "adaptiveHeight": p.AdaptiveHeight.Or(false), "arrows": p.Arrows, "autoplay": autoplay, "cssEase": "ease", "draggable": p.Draggable.Or(false), "easing": "linear", "fade": p.Effect == Fade || p.Fade.Or(false), "focusOnSelect": p.FocusOnSelect.Or(false), "infinite": p.Infinite.Or(true), "initialSlide": p.InitialSlide.Or(0), "pauseOnDotsHover": p.PauseOnDotsHover.Or(false), "pauseOnFocus": p.PauseOnFocus.Or(false), "pauseOnHover": p.PauseOnHover.Or(true), "rtl": rtl, "swipe": p.Swipe.Or(true), "swipeToSlide": p.SwipeToSlide.Or(false), "touchMove": p.TouchMove.Or(true), "useCSS": p.UseCSS.Or(true), "useTransform": p.UseTransform.Or(true), "vertical": vertical, "verticalSwiping": vertical, "waitForAnimate": p.WaitForAnimate.Or(false)}
	if p.Rows.IsSet() {
		s["rows"] = rows
	}
	if p.SlidesPerRow.IsSet() {
		s["slidesPerRow"] = columns
	}
	if p.CSSEase != "" {
		s["cssEase"] = p.CSSEase
	}
	if p.Easing != "" {
		s["easing"] = p.Easing
	}
	if p.CenterMode.IsSet() {
		s["centerMode"] = p.CenterMode.Or(false)
	}
	if p.CenterPadding != "" {
		s["centerPadding"] = p.CenterPadding
	}
	if p.VariableWidth.IsSet() {
		s["variableWidth"] = p.VariableWidth.Or(false) && rows == 1 && columns == 1
	}
	if p.LazyLoad != "" {
		s["lazyLoad"] = p.LazyLoad
	}
	for name, v := range map[string]struct {
		value    option.Value[float64]
		fallback float64
		positive bool
	}{"autoplaySpeed": {p.AutoplaySpeed, 3000, false}, "speed": {p.Speed, 500, false}, "edgeFriction": {p.EdgeFriction, 0.35, false}, "slidesToShow": {p.SlidesToShow, 1, true}, "slidesToScroll": {p.SlidesToScroll, 1, true}, "touchThreshold": {p.TouchThreshold, 5, true}} {
		n, err := numeric(v.value, v.fallback, v.positive)
		if err != nil {
			return nil, "", false, false, "", err
		}
		s[name] = n
	}
	return s, placement, dots, duration, classes, nil
}

var centerPaddingPattern = regexp.MustCompile(`^[0-9]+(\.[0-9]+)?(px|%)$`)

func validCenterPadding(value string) bool {
	return value == "" || centerPaddingPattern.MatchString(value)
}

func responsiveSettings(items []Breakpoint) ([]map[string]any, error) {
	result := make([]map[string]any, 0, len(items))
	widths := map[int]bool{}
	for _, item := range items {
		if item.MaxWidth <= 0 || widths[item.MaxWidth] || !validCenterPadding(item.CenterPadding) {
			return nil, fmt.Errorf("carousel: invalid or duplicate breakpoint")
		}
		widths[item.MaxWidth] = true
		wire := map[string]any{"maxWidth": item.MaxWidth}
		if item.Unslick {
			if item.Arrows.IsSet() || item.Dots.IsSet() || item.Infinite.IsSet() || item.CenterMode.IsSet() || item.SlidesToScroll.IsSet() || item.SlidesToShow.IsSet() || item.CenterPadding != "" {
				return nil, fmt.Errorf("carousel: unslick cannot be combined with breakpoint overrides")
			}
			wire["unslick"] = true
		}
		for name, value := range map[string]option.Value[bool]{
			"arrows": item.Arrows, "dots": item.Dots, "infinite": item.Infinite, "centerMode": item.CenterMode,
		} {
			if value.IsNull() {
				return nil, fmt.Errorf("carousel: responsive %s cannot be null", name)
			}
			if set, ok := value.Get(); ok {
				wire[name] = set
			}
		}
		for name, value := range map[string]option.Value[float64]{
			"slidesToShow": item.SlidesToShow, "slidesToScroll": item.SlidesToScroll,
		} {
			count, err := numeric(value, 1, true)
			if err != nil || math.Trunc(count) != count {
				return nil, fmt.Errorf("carousel: responsive %s requires a positive integer", name)
			}
			if value.IsSet() {
				wire[name] = count
			}
		}
		if item.CenterPadding != "" {
			wire["centerPadding"] = item.CenterPadding
		}
		result = append(result, wire)
	}
	return result, nil
}
