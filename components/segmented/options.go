package segmented

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
	"strconv"
	"unicode/utf16"
	"unicode/utf8"
)

func scalarStored(c protocol.Codec, raw json.RawMessage) (protocol.ComputedValue, error) {
	if len(raw) == 0 {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	if bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return protocol.ComputedValue{Kind: "null"}, nil
	}
	if c.Kind == "value" {
		return computed.Decode(raw)
	}
	if c.Kind == "string" {
		return protocol.ComputedValue{Kind: "string", Scalar: slices.Clone(raw)}, nil
	}
	if c.Kind == "number" {
		var n float64
		if err := json.Unmarshal(raw, &n); err != nil {
			return protocol.ComputedValue{}, err
		}
		text := themeengine.NumberString(n)
		if n == 0 && math.Signbit(n) {
			text = "-0"
		}
		return protocol.ComputedValue{Kind: "number", Number: &text}, nil
	}
	return protocol.ComputedValue{}, fmt.Errorf("segmented: string or number value required")
}

func scalarValue[T any](value T) (protocol.ComputedValue, error) {
	c, raw, err := codec.Encode(value)
	if err != nil {
		return protocol.ComputedValue{}, err
	}
	return scalarStored(c, raw)
}

func validateValue(value protocol.ComputedValue, option bool) error {
	if err := computed.Validate(value, 0); err != nil {
		return err
	}
	if value.Kind == "string" || value.Kind == "number" {
		return nil
	}
	if !option && (value.Kind == "undefined" || value.Kind == "null") {
		return nil
	}
	return fmt.Errorf("segmented: option values require a string or number")
}

func equalValue(a, b protocol.ComputedValue) bool {
	if a.Kind != b.Kind {
		return false
	}
	if a.Kind == "number" {
		x, err := computed.Number(*a.Number)
		if err != nil {
			return false
		}
		y, err := computed.Number(*b.Number)
		return err == nil && x == y
	}
	if a.Kind == "string" {
		x, err := stringUnits(a.Scalar)
		if err != nil {
			return false
		}
		y, err := stringUnits(b.Scalar)
		return err == nil && slices.Equal(x, y)
	}
	return a.Kind == "null" || a.Kind == "undefined"
}

func scalarText(value protocol.ComputedValue) (string, error) {
	if value.Kind == "number" {
		n, err := computed.Number(*value.Number)
		if err != nil {
			return "", err
		}
		return themeengine.NumberString(n), nil
	}
	if value.Kind != "string" {
		return "", fmt.Errorf("segmented: scalar text requires a string or number")
	}
	units, err := stringUnits(value.Scalar)
	if err != nil {
		return "", err
	}
	for i := 0; i < len(units); i++ {
		if units[i] >= 0xd800 && units[i] <= 0xdbff {
			if i+1 >= len(units) || units[i+1] < 0xdc00 || units[i+1] > 0xdfff {
				return "", fmt.Errorf("segmented: a lone-surrogate raw label requires an explicit Go Label")
			}
			i++
		} else if units[i] >= 0xdc00 && units[i] <= 0xdfff {
			return "", fmt.Errorf("segmented: a lone-surrogate raw label requires an explicit Go Label")
		}
	}
	return string(utf16.Decode(units)), nil
}

// Compare JS string identities without encoding/json replacing lone UTF-16
// units. This reads only the validated JSON string, never an input program.
func stringUnits(raw []byte) ([]uint16, error) {
	if len(raw) < 2 || raw[0] != '"' || raw[len(raw)-1] != '"' || !json.Valid(raw) {
		return nil, fmt.Errorf("segmented: invalid string value")
	}
	units := []uint16{}
	for i := 1; i < len(raw)-1; {
		if raw[i] == '\\' {
			i++
			if raw[i] == 'u' {
				n, err := strconv.ParseUint(string(raw[i+1:i+5]), 16, 16)
				if err != nil {
					return nil, err
				}
				units = append(units, uint16(n))
				i += 5
				continue
			}
			var n uint16
			switch raw[i] {
			case '"', '\\', '/':
				n = uint16(raw[i])
			case 'b':
				n = '\b'
			case 'f':
				n = '\f'
			case 'n':
				n = '\n'
			case 'r':
				n = '\r'
			case 't':
				n = '\t'
			default:
				return nil, fmt.Errorf("segmented: invalid string escape")
			}
			units = append(units, n)
			i++
			continue
		}
		r, size := utf8.DecodeRune(raw[i : len(raw)-1])
		if r == utf8.RuneError && size == 1 {
			return nil, fmt.Errorf("segmented: invalid UTF-8 string")
		}
		if r <= 0xffff {
			units = append(units, uint16(r))
		} else {
			a, b := utf16.EncodeRune(r)
			units = append(units, uint16(a), uint16(b))
		}
		i += size
	}
	return units, nil
}

func cloneTooltip(p tooltip.Props) tooltip.Props {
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
	cloneAlign := func(a tooltip.Align) tooltip.Align {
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
		m := make(map[tooltip.Placement]tooltip.Align, len(p.BuiltinPlacements))
		for k, v := range p.BuiltinPlacements {
			m[k] = cloneAlign(v)
		}
		p.BuiltinPlacements = m
	}
	return p
}

func cloneProps[T any](p Props[T]) Props[T] {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Options = slices.Clone(p.Options)
	for i := range p.Options {
		if tip, ok := p.Options[i].Tooltip.(tooltip.Props); ok {
			p.Options[i].Tooltip = cloneTooltip(tip)
		}
	}
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	return p
}

func normalizeOptions[T any](options []Option[T]) ([]Option[T], []protocol.SegmentedOption, error) {
	result := slices.Clone(options)
	wire := make([]protocol.SegmentedOption, len(options))
	for i, option := range result {
		value, err := scalarValue(option.Value)
		if err != nil {
			return nil, nil, fmt.Errorf("segmented: option %d: %w", i, err)
		}
		if err = validateValue(value, true); err != nil {
			return nil, nil, fmt.Errorf("segmented: option %d: %w", i, err)
		}
		if option.raw {
			text, err := scalarText(value)
			if err != nil {
				return nil, nil, err
			}
			option.Label = content.Text(text)
			result[i].Label = option.Label
		}
		for _, node := range []content.Node{option.Label, option.Icon} {
			if err = node.Validate(); err != nil {
				return nil, nil, err
			}
		}
		switch option.Tooltip.(type) {
		case nil, string, tooltip.Props:
		default:
			return nil, nil, fmt.Errorf("segmented: option %d Tooltip requires string or tooltip.Props", i)
		}
		wire[i] = protocol.SegmentedOption{Value: value, Disabled: option.Disabled}
	}
	return result, wire, nil
}
