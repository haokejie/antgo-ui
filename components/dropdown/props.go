package dropdown

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

var parts = []string{"root", "menu", "item", "itemTitle", "itemIcon", "itemContent"}
var placements = []Placement{Top, TopLeft, TopRight, Bottom, BottomLeft, BottomRight, Left, LeftTop, LeftBottom, Right, RightTop, RightBottom, TopCenter, BottomCenter}

func hasChild(node templ.Component) bool {
	if node == nil {
		return false
	}
	value := reflect.ValueOf(node)
	if (value.Kind() == reflect.Func || value.Kind() == reflect.Pointer) && value.IsNil() {
		return false
	}
	return !(value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer())
}
func cloneProps(p Props) Props {
	p.TriggerAttrs = maps.Clone(p.TriggerAttrs)
	p.Events = slices.Clone(p.Events)
	p.Trigger = slices.Clone(p.Trigger)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.OverlayStyle = maps.Clone(p.OverlayStyle)
	p.Align = cloneAlign(p.Align)
	if p.Overflow != nil {
		copy := *p.Overflow
		p.Overflow = &copy
	}
	if p.Menu != nil {
		copy := *p.Menu
		p.Menu = &copy
	}
	return p
}
func cloneAlign(a tooltip.Align) tooltip.Align {
	a.Points = slices.Clone(a.Points)
	a.Offset = slices.Clone(a.Offset)
	a.TargetOffset = slices.Clone(a.TargetOffset)
	if a.Overflow != nil {
		copy := *a.Overflow
		a.Overflow = &copy
	}
	return a
}
func validate(p Props) error {
	if p.Placement != "" && !slices.Contains(placements, p.Placement) {
		return fmt.Errorf("dropdown: invalid Placement")
	}
	for _, t := range p.Trigger {
		if t != Click && t != Hover && t != ContextMenu {
			return fmt.Errorf("dropdown: invalid trigger")
		}
	}
	if p.Bind.IsSet() && p.Open.IsSet() {
		return fmt.Errorf("dropdown: Open and Bind are exclusive")
	}
	if p.Disabled.IsNull() || p.Arrow.IsNull() || p.AutoAdjustOverflow.IsNull() || p.DestroyOnHidden.IsNull() || p.DestroyPopupOnHide.IsNull() || p.ChildDisabled.IsNull() || p.TransitionName.IsNull() || p.OpenClass.IsNull() || p.MouseEnterDelay.IsNull() || p.MouseLeaveDelay.IsNull() {
		return fmt.Errorf("dropdown: null declaration")
	}
	if p.MenuActiveKey.IsNull() {
		return fmt.Errorf("dropdown: MenuActiveKey cannot be null")
	}
	for _, n := range []float64{p.MouseEnterDelay.Or(.15), p.MouseLeaveDelay.Or(.1)} {
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return fmt.Errorf("dropdown: delay must be finite and safe")
		}
	}
	if _, err := encodeAlign(p.Align); err != nil {
		return err
	}
	if p.Overflow != nil {
		if _, err := encodeAlign(tooltip.Align{Overflow: p.Overflow}); err != nil {
			return err
		}
	}
	if err := p.Child.Validate(); err != nil {
		return err
	}
	return render.Attributes(p.TriggerAttrs, "id", "class", "style", "disabled")
}

var offsetNumber = regexp.MustCompile(`^[+-]?(?:[0-9]*\.)?[0-9]+(?:[eE][+-]?[0-9]+)?`)

func encodeAlign(a tooltip.Align) (protocol.TooltipAlign, error) {
	v := protocol.TooltipAlign{Points: slices.Clone(a.Points)}
	if a.HTMLRegion != "" {
		if !slices.Contains([]string{"visible", "scroll", "visibleFirst"}, a.HTMLRegion) {
			return v, fmt.Errorf("dropdown: invalid HTMLRegion")
		}
		v.HtmlRegion = &a.HTMLRegion
	}
	if a.Points != nil {
		if len(a.Points) != 2 {
			return v, fmt.Errorf("dropdown: points need two coordinates")
		}
		for _, p := range a.Points {
			if len(p) != 2 || !strings.ContainsRune("tbc", rune(p[0])) || !strings.ContainsRune("lrc", rune(p[1])) {
				return v, fmt.Errorf("dropdown: invalid align point")
			}
		}
	}
	for _, p := range []struct {
		source []any
		target *[]json.RawMessage
	}{{a.Offset, &v.Offset}, {a.TargetOffset, &v.TargetOffset}} {
		if p.source != nil && len(p.source) != 2 {
			return v, fmt.Errorf("dropdown: offset needs two coordinates")
		}
		for _, raw := range p.source {
			switch n := raw.(type) {
			case int:
			case float64:
				if math.IsNaN(n) || math.IsInf(n, 0) {
					return v, fmt.Errorf("dropdown: invalid offset")
				}
			case string:
				if value, err := strconv.ParseFloat(offsetNumber.FindString(strings.TrimSpace(n)), 64); err != nil || math.IsNaN(value) || math.IsInf(value, 0) {
					return v, fmt.Errorf("dropdown: invalid offset string")
				}
			default:
				return v, fmt.Errorf("dropdown: offset requires a number or string")
			}
			encoded, err := json.Marshal(raw)
			if err != nil {
				return v, err
			}
			*p.target = append(*p.target, encoded)
		}
	}
	if a.DynamicInset.IsNull() || a.AutoArrow.IsNull() {
		return v, fmt.Errorf("dropdown: null alignment flag")
	}
	if value, ok := a.DynamicInset.Get(); ok {
		v.DynamicInset = &value
	}
	if value, ok := a.AutoArrow.Get(); ok {
		v.AutoArrow = &value
	}
	if a.Overflow != nil {
		yes := true
		v.ResetOverflow = &yes
		for _, entry := range []struct {
			source any
			target *json.RawMessage
		}{{a.Overflow.AdjustX, &v.AdjustX}, {a.Overflow.AdjustY, &v.AdjustY}, {a.Overflow.ShiftX, &v.ShiftX}, {a.Overflow.ShiftY, &v.ShiftY}} {
			if entry.source == nil {
				continue
			}
			switch n := entry.source.(type) {
			case bool:
			case int:
			case float64:
				if math.IsNaN(n) || math.IsInf(n, 0) {
					return v, fmt.Errorf("dropdown: invalid overflow")
				}
			default:
				return v, fmt.Errorf("dropdown: overflow requires boolean or finite number")
			}
			b, err := json.Marshal(entry.source)
			if err != nil {
				return v, err
			}
			*entry.target = b
		}
	}
	return v, nil
}
