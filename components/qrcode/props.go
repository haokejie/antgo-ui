package qrcode

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"slices"
	"strings"
	"unicode/utf8"
)

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	if items, ok := p.Value.([]string); ok {
		p.Value = slices.Clone(items)
	}
	if p.Styles != nil {
		styles := semantic.Styles{}
		for key, value := range p.Styles {
			styles[key] = maps.Clone(value)
		}
		p.Styles = styles
	}
	return p
}
func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func iconDimensions(raw any) (float64, float64, error) {
	if raw == nil {
		return 40, 40, nil
	}
	if pair, ok := raw.(IconSize); ok {
		if !finite(pair.Width) || !finite(pair.Height) {
			return 0, 0, fmt.Errorf("qrcode: invalid IconSize")
		}
		return pair.Width, pair.Height, nil
	}
	value := reflect.ValueOf(raw)
	var n float64
	switch value.Kind() {
	case reflect.Float32, reflect.Float64:
		n = value.Float()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(value.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(value.Uint())
	default:
		return 0, 0, fmt.Errorf("qrcode: IconSize requires a number or IconSize")
	}
	if !finite(n) {
		return 0, 0, fmt.Errorf("qrcode: invalid IconSize")
	}
	return n, n, nil
}
func validate(p Props) (json.RawMessage, bool, error) {
	raw, present, err := rawValue(p.Value)
	if err != nil {
		return nil, false, err
	}
	values := []string{}
	switch value := p.Value.(type) {
	case string:
		values = []string{value}
	case []string:
		values = value
	}
	for _, value := range values {
		if !utf8.ValidString(value) {
			return nil, false, fmt.Errorf("qrcode: Value must be valid UTF-8")
		}
	}
	if !slices.Contains([]Type{Canvas, SVG}, p.Type) || !slices.Contains([]ErrorLevel{L, M, Q, H}, p.ErrorLevel) || !slices.Contains([]Status{Active, Expired, Loading, Scanned}, p.Status) {
		return nil, false, fmt.Errorf("qrcode: invalid Type, ErrorLevel or Status")
	}
	if p.RenderMode != Browser && p.RenderMode != Server {
		return nil, false, fmt.Errorf("qrcode: invalid RenderMode")
	}
	if p.RenderMode == Server && p.Type != SVG {
		return nil, false, fmt.Errorf("qrcode: server rendering requires SVG, omit Type or use qrcode.SVG")
	}
	if p.RenderMode == Browser && !fitsCapacity(values, p.ErrorLevel) {
		return nil, false, fmt.Errorf("qrcode: Data too long")
	}
	if p.Size.IsNull() || p.MarginSize.IsNull() || p.Color.IsNull() || p.BgColor.IsNull() || p.BoostLevel.IsNull() || p.Bordered.IsNull() {
		return nil, false, fmt.Errorf("qrcode: declarations cannot be null")
	}
	for _, n := range []float64{p.Size.Or(160), p.MarginSize.Or(0)} {
		if !finite(n) {
			return nil, false, fmt.Errorf("qrcode: dimensions require finite safe numbers")
		}
	}
	if _, _, err = iconDimensions(p.IconSize); err != nil {
		return nil, false, err
	}
	if p.Icon != "" {
		if _, err = contents.ImageURLProfile(p.Icon, true); err != nil {
			return nil, false, err
		}
	}
	if err = render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return nil, false, err
	}
	return raw, present, nil
}

// Check capacity without starting the SSR encoder. rc-qrcode's makeSegments
// selects one mode per nonempty string. Version 40 has the largest capacity.
func fitsCapacity(values []string, level ErrorLevel) bool {
	remaining := 8 * map[ErrorLevel]int{L: 2956, M: 2334, Q: 1666, H: 1276}[level]
	for _, value := range values {
		n := len(value)
		if n == 0 {
			continue
		}
		if n > remaining {
			return false
		}
		// Each segment has a 4-bit mode, a character count, and its data.
		switch {
		case strings.Trim(value, "0123456789") == "":
			remaining -= 4 + 14 + (10*n+2)/3
		case strings.Trim(value, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:") == "":
			remaining -= 4 + 13 + (11*n+1)/2
		default:
			remaining -= 4 + 16 + 8*n
		}
		if remaining < 0 {
			return false
		}
	}
	return true
}
func semanticState(ctx context.Context, p, raw Props, defaults *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(raw)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(raw)}))
	}
	for _, slot := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slot, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	rootFinal := semantic.Style{}
	for _, name := range []string{"width", "height"} {
		value, ok := p.Style[name]
		if !ok {
			value = numeral(p.Size.Or(160)) + "px"
		}
		rootFinal[name] = value
	}
	root := semanticstyles.OrderedStyle("root", semantic.Style{"background-color": p.BgColor.Or("transparent")}, defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style, rootFinal)
	cover := semanticstyles.OrderedStyle("cover", defaults.Styles["cover"], provider.Styles["cover"], p.Styles["cover"], local.Styles["cover"])
	sizes := semantic.Style{}
	for _, name := range []string{"width", "height"} {
		if value, ok := p.Style[name]; ok {
			sizes[name] = value
		}
	}
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{root, cover, semanticstyles.OrderedStyle("code", sizes), semanticstyles.OrderedStyle("image", semantic.Style{"display": "none"})}}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, renderedParts...)
}
