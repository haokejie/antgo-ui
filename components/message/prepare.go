package message

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"unicode/utf8"
)

var publicParts = []string{"list", "listContent", "root", "wrapper", "icon", "title"}

func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0)
}
func cloneArgs(p Args) Args {
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return p
}
func cloneHolder(p HolderProps) HolderProps {
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Sources = slices.Clone(p.Sources)
	for i := range p.Sources {
		p.Sources[i] = cloneArgs(p.Sources[i])
	}
	return p
}
func numeric(raw any) (float64, error) {
	v := reflect.ValueOf(raw)
	var n float64
	if !v.IsValid() {
		return 0, fmt.Errorf("message: expected a number")
	}
	switch v.Kind() {
	case reflect.Float32, reflect.Float64:
		n = v.Float()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(v.Uint())
	default:
		return 0, fmt.Errorf("message: expected a number")
	}
	if !finite(n) {
		return 0, fmt.Errorf("message: number must be finite")
	}
	return n, nil
}
func number(n float64) protocol.ComputedValue {
	s := strconv.FormatFloat(n, 'g', -1, 64)
	return protocol.ComputedValue{Kind: "number", Number: &s}
}
func offset(raw any) (protocol.ComputedValue, error) {
	if raw == nil {
		return number(8), nil
	}
	if s, ok := raw.(string); ok {
		if !utf8.ValidString(s) {
			return protocol.ComputedValue{}, fmt.Errorf("message: Top must be valid UTF-8")
		}
		v, _ := json.Marshal(s)
		return protocol.ComputedValue{Kind: "string", Scalar: v}, nil
	}
	n, err := numeric(raw)
	if err != nil {
		return protocol.ComputedValue{}, err
	}
	return number(n), nil
}
func duration(p Duration, holder bool) (*protocol.ComputedValue, error) {
	if !p.IsSet() {
		if !holder {
			return nil, nil
		}
		v := number(3)
		return &v, nil
	}
	if p.IsNull() {
		v := protocol.ComputedValue{Kind: "null"}
		return &v, nil
	}
	v, _ := p.Get()
	if flag, ok := v.(bool); ok {
		if flag {
			return nil, fmt.Errorf("message: duration accepts false or a number")
		}
		q := protocol.ComputedValue{Kind: "boolean", Scalar: json.RawMessage("false")}
		return &q, nil
	}
	n, err := numeric(v)
	if err != nil {
		return nil, err
	}

	q := number(n)
	return &q, nil
}
func keyWire(k key.Value) (*protocol.ComputedValue, error) {
	if !k.IsSet() {
		return nil, nil
	}
	var pair []string
	if err := json.Unmarshal([]byte(k.Canonical()), &pair); err != nil || len(pair) != 2 {
		return nil, fmt.Errorf("message: invalid key")
	}
	if pair[0] == "string" {
		s, _ := json.Marshal(pair[1])
		q := protocol.ComputedValue{Kind: "string", Scalar: s}
		return &q, nil
	}
	n, err := strconv.ParseFloat(pair[1], 64)
	if err != nil || !finite(n) || math.Abs(n) > 9007199254740991 {
		return nil, fmt.Errorf("message: unsafe numeric key")
	}
	q := number(n)
	return &q, nil
}
func attrs(p templ.Attributes) (map[string]string, error) {
	if err := render.Attributes(p); err != nil {
		return nil, err
	}
	native, err := render.NativeAttributes(p)
	if err != nil {
		return nil, err
	}
	out := map[string]string{}
	for name, value := range native {
		switch v := value.(type) {
		case string:
			out[name] = v
		case bool:
			if v {
				out[name] = ""
			}
		default:
			out[name] = fmt.Sprint(v)
		}
	}
	return out, nil
}
func target(raw any, inherited string) (string, error) {
	if raw == nil {
		return inherited, nil
	}
	switch v := raw.(type) {
	case string:
		if v == "" {
			return inherited, nil
		}
		return v, nil
	case container.Ref:
		if err := v.Validate(); err != nil {
			return "", err
		}
		switch v.Kind() {
		case "", "null", "window":
			return inherited, nil
		case "element":
			return `[id="` + semanticstyles.Quote(v.ID()) + `"]`, nil
		}
	}
	return "", fmt.Errorf("message: GetContainer requires a selector or container.Ref")
}
func stack(raw any) (bool, *float64, error) {
	if raw == nil {
		return false, nil, nil
	}
	if flag, ok := raw.(bool); ok {
		return flag, nil, nil
	}
	var v StackConfig
	switch q := raw.(type) {
	case StackConfig:
		v = q
	case *StackConfig:
		if q == nil {
			return false, nil, nil
		}
		v = *q
	default:
		return false, nil, fmt.Errorf("message: Stack requires bool or StackConfig")
	}
	if v.Threshold.IsNull() {
		return false, nil, fmt.Errorf("message: stack threshold cannot be null")
	}
	threshold, err := optionalNumber(v.Threshold, "stack threshold")
	return true, threshold, err
}
func optionalNumber(v option.Value[float64], name string) (*float64, error) {
	if v.IsNull() {
		return nil, fmt.Errorf("message: %s cannot be null", name)
	}
	if n, ok := v.Get(); ok {
		if !finite(n) {
			return nil, fmt.Errorf("message: %s must be finite", name)
		}
		return &n, nil
	}
	return nil, nil
}
func scalarNode(n content.Node) (bool, error) {
	if err := n.Validate(); err != nil {
		return false, err
	}
	return n.Kind() != "view" && n.Kind() != "ref" && n.Kind() != "builtin", nil
}
