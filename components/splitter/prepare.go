package splitter

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
)

func clonePanel(p PanelProps) PanelProps {
	p.Style = maps.Clone(p.Style)
	if c, ok := p.Collapsible.(*PanelCollapse); ok && c != nil {
		v := *c
		p.Collapsible = &v
	}
	return p
}
func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Items = slices.Clone(p.Items)
	for i := range p.Items {
		p.Items[i] = clonePanel(p.Items[i])
	}
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	if p.Collapsible != nil {
		v := *p.Collapsible
		if v.Icon != nil {
			icons := *v.Icon
			v.Icon = &icons
		}
		p.Collapsible = &v
	}
	if p.CollapsibleIcon != nil {
		v := *p.CollapsibleIcon
		p.CollapsibleIcon = &v
	}
	return p
}
func numeric(raw any) (float64, bool) {
	v := reflect.ValueOf(raw)
	if !v.IsValid() {
		return 0, false
	}
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return float64(v.Int()), true
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return float64(v.Uint()), true
	case reflect.Float32, reflect.Float64:
		return v.Float(), true
	}
	return 0, false
}
func size(raw any) (protocol.ComputedValue, error) {
	result := protocol.ComputedValue{Kind: "undefined"}
	if raw == nil {
		return result, nil
	}
	if v, ok := raw.(value.Value); ok {
		encoded, err := v.MarshalJSON()
		if err != nil {
			return result, err
		}
		result, err = computed.Decode(encoded)
		if err != nil {
			return result, err
		}
	} else if n, ok := numeric(raw); ok {
		text := strconv.FormatFloat(n, 'g', -1, 64)
		if n == 0 && math.Signbit(n) {
			text = "-0"
		}
		result = protocol.ComputedValue{Kind: "number", Number: &text}
	} else if reflect.ValueOf(raw).Kind() == reflect.String {
		encoded, err := json.Marshal(reflect.ValueOf(raw).String())
		if err != nil {
			return result, err
		}
		result = protocol.ComputedValue{Kind: "string", Scalar: encoded}
	} else {
		return result, fmt.Errorf("splitter: size requires a number, string or value.Value")
	}
	switch result.Kind {
	case "undefined", "null":
	case "number":
		n, err := computed.Number(*result.Number)
		if err != nil || math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return result, fmt.Errorf("splitter: size requires a finite safe number")
		}
	case "string":
		var text string
		if err := json.Unmarshal(result.Scalar, &text); err != nil {
			return result, err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": {"flex-basis": text}}}, "root"); err != nil {
			return result, err
		}
	default:
		return result, fmt.Errorf("splitter: invalid size kind %s", result.Kind)
	}
	return result, nil
}
func collapsePanel(raw any) (start, end bool, show string, err error) {
	show = "auto"
	var c PanelCollapse
	switch v := raw.(type) {
	case nil:
		return
	case bool:
		return v, v, show, nil
	case PanelCollapse:
		c = v
	case *PanelCollapse:
		if v == nil {
			return
		}
		c = *v
	default:
		err = fmt.Errorf("splitter: Collapsible requires bool or PanelCollapse")
		return
	}
	start, end = c.Start.Or(false), c.End.Or(false)
	switch v := c.ShowCollapsibleIcon.(type) {
	case nil:
	case bool:
		show = strconv.FormatBool(v)
	case string:
		if v != "auto" {
			err = fmt.Errorf("splitter: invalid collapse icon visibility")
		}
	default:
		err = fmt.Errorf("splitter: invalid collapse icon visibility")
	}
	return
}

func normalizeClasses(classes semantic.ClassNames) semantic.ClassNames {
	result := maps.Clone(classes)
	if name, ok := result["dragger"]; ok {
		delete(result, "dragger")
		if result == nil {
			result = semantic.ClassNames{}
		}
		result["dragger.default"] = semanticstyles.MergeClasses(semantic.ClassNames{"dragger.default": name}, result)["dragger.default"]
	}
	return result
}
