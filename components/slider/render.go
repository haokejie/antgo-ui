package slider

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"strconv"
	"strings"
)

func renderBody[T any](ctx context.Context, p Props[T], v view, state protocol.SemanticState, plan sliderLayout, wire map[string]any, labels []content.Node, field templ.Attributes) (templ.Component, templ.Component, error) {
	children := []templ.Component{div(v.Prefix+"-rail "+state.ClassNames["rail"], indexPart(v.ID, "rail"))}
	showTracks := state.ClassNames["tracks"] != ""
	for _, s := range state.Styles {
		if s.Part == "tracks" {
			showTracks = true
		}
	}
	if showTracks && len(plan.Tracks) > 0 {
		a := indexPart(v.ID, "tracks-layout")
		a["data-antgo-slider-tracks"] = true
		children = append(children, div(v.Prefix+"-tracks "+state.ClassNames["tracks"], a))
	}
	draggable := wire["draggableTrack"] == true && !plan.Disabled
	for i := range plan.Values {
		if flags, ok := wire["disabled"].([]bool); ok && i < len(flags) && flags[i] {
			draggable = false
		}
		if wire["disabled"] == true {
			draggable = false
		}
	}
	for i := range plan.Tracks {
		a := indexPart(v.ID, fmt.Sprintf("track-%d", i))
		a["data-antgo-slider-track"] = strconv.Itoa(i)
		class := v.Prefix + "-track"
		if wire["range"] == true {
			class += fmt.Sprintf(" %s-track-%d", v.Prefix, i+1)
		}
		if draggable {
			class += " " + v.Prefix + "-track-draggable"
		}
		class += " " + state.ClassNames["track"]
		children = append(children, div(class, a))
	}
	dots := []templ.Component{}
	for i, d := range plan.Dots {
		a := indexPart(v.ID, fmt.Sprintf("dot-%d", i))
		a["data-antgo-slider-dot"] = strconv.Itoa(i)
		classes := v.Prefix + "-dot"
		if d.Active {
			classes += " " + v.Prefix + "-dot-active"
		}
		dots = append(dots, element.HTML("span")(withClass(a, classes), templ.NopComponent))
	}
	children = append(children, div(v.Prefix+"-step", templ.Attributes{"data-antgo-slider-step": v.ID}, dots...))
	initialOff := func(i int) bool {
		if plan.Disabled {
			return true
		}
		if flag, ok := p.Disabled.(bool); ok && flag {
			return true
		}
		if flags, ok := wire["disabled"].([]bool); ok && i < len(flags) {
			return flags[i]
		}
		return plan.Disabled
	}
	activeTooltip, _ := wire["tooltipActiveHandle"].(bool)
	for i, n := range plan.Values {
		attrs := indexPart(v.ID, fmt.Sprintf("handle-%d", i))
		maps.Copy(attrs, field)
		attrs["data-antgo-slider-handle"] = strconv.Itoa(i)
		attrs["id"] = fmt.Sprintf("%s-handle-%d", v.ID, i)
		attrs["role"] = "slider"
		attrs["aria-valuemin"] = numericText(wire["min"].(float64))
		attrs["aria-valuemax"] = numericText(wire["max"].(float64))
		attrs["aria-valuenow"] = numericText(n)
		attrs["aria-disabled"] = strconv.FormatBool(initialOff(i))
		orientation := "horizontal"
		if wire["vertical"] == true {
			orientation = "vertical"
		}
		attrs["aria-orientation"] = orientation
		if !initialOff(i) {
			if n := indexNumber(wire["tabIndex"], i); n != nil {
				attrs["tabindex"] = n
			}
		}
		for key, name := range map[string]string{"ariaLabel": "aria-label", "ariaLabelledBy": "aria-labelledby", "ariaDescribedBy": "aria-describedby", "ariaRequired": "aria-required"} {
			if n := indexNumber(wire[key], i); n != nil {
				attrs[name] = fmt.Sprint(n)
			}
		}
		if i < len(plan.AriaTexts) && plan.AriaTexts[i] != nil {
			attrs["aria-valuetext"] = *plan.AriaTexts[i]
		}
		class := v.Prefix + "-handle"
		if wire["range"] == true {
			class += fmt.Sprintf(" %s-handle-%d", v.Prefix, i+1)
		}
		if initialOff(i) {
			class += " " + v.Prefix + "-handle-disabled"
		}
		if s := state.ClassNames["handle"]; s != "" {
			class += " " + s
		}
		if activeTooltip {
			children = append(children, div(class, attrs))
		} else {
			node, err := handleTooltip(p, v, fmt.Sprintf("item-%d", i), class, attrs)
			if err != nil {
				return nil, nil, err
			}
			children = append(children, node)
		}
	}
	if len(labels) > 0 {
		marks := []templ.Component{}
		for i, label := range labels {
			a := indexPart(v.ID, fmt.Sprintf("mark-%d", i))
			a["data-antgo-slider-mark"] = strconv.Itoa(i)
			class := v.Prefix + "-mark-text"
			if i < len(plan.Marks) && plan.Marks[i].Active {
				class += " " + v.Prefix + "-mark-text-active"
			}
			marks = append(marks, element.HTML("span")(withClass(a, class), markBody(label)))
		}
		children = append(children, div(v.Prefix+"-mark", templ.Attributes{"data-antgo-slider-mark-owner": v.ID}, marks...))
	}
	attrs := indexPart(v.ID, "helper")
	attrs["aria-hidden"] = "true"
	attrs["data-antgo-slider-helper"] = v.ID
	prototype, err := handleTooltip(p, v, "prototype", v.Prefix+"-handle "+state.ClassNames["handle"], attrs)
	if err != nil {
		return nil, nil, err
	}
	_ = ctx
	return render.Group(children...), prototype, nil
}
func withClass(attrs templ.Attributes, class string) templ.Attributes {
	attrs["class"] = strings.TrimSpace(class)
	return attrs
}
func handleTooltip[T any](p Props[T], v view, name, class string, attrs templ.Attributes) (templ.Component, error) {
	q := tooltip.Props{}
	if p.Tooltip != nil {
		q = tooltip.CloneProps(p.Tooltip.Props)
	}
	if q.Title.IsSet() || q.Overlay.IsSet() || q.PrepareTitle != nil || q.RenderTrigger != nil || q.BindTitle.IsSet() || q.Bind.IsSet() {
		return nil, fmt.Errorf("slider: Tooltip title, trigger and open binding belong to Slider")
	}
	if q.DefaultOpen.IsSet() {
		return nil, fmt.Errorf("slider: Tooltip.DefaultOpen is not consumed by native Slider; use Tooltip.Open")
	}
	q.ID = fmt.Sprintf("%s-tip-%s", v.ID, name)
	q.Ref = tooltip.Ref{}
	q.TriggerID = fmt.Sprintf("%s-trigger", q.ID)
	q.ContentID = fmt.Sprintf("%s-content", q.ID)
	q.Title = content.Number(0)
	q.Open = option.Some(false)
	if q.Placement == "" {
		q.Placement = tooltip.Top
		if p.Orientation == Vertical || p.Orientation == "" && p.Vertical.Or(false) {
			q.Placement = tooltip.Right
			if strings.Contains(v.Class, v.Prefix+"-rtl") {
				q.Placement = tooltip.Left
			}
		}
	}
	q.ClassNames = semantic.ClassNames{"root": v.Prefix + "-tooltip"}
	q.TriggerClass = class
	q.RenderTrigger = func(forward templ.Attributes, _ templ.Component) templ.Component {
		maps.Copy(forward, attrs)
		forward["id"] = q.TriggerID
		forward["class"] = class
		return element.HTML("div")(forward, templ.NopComponent)
	}
	return tooltip.New(q), nil
}
