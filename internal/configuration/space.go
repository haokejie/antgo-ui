package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"reflect"
)

// SpaceConfig is a whole-object context; Size accepts a preset, finite number or pair.
type SpaceConfig struct {
	semantic.Config
	Size any
}

func SpaceGap(value any) (any, error) {
	if value == nil {
		return nil, fmt.Errorf("space: missing gap")
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.String {
		s := v.String()
		if s != "small" && s != "medium" && s != "middle" && s != "large" {
			return nil, fmt.Errorf("space: invalid gap preset %q", s)
		}
		return s, nil
	}
	_, set, err := semanticstyles.Scalar(value, "")
	if err != nil || !set {
		return nil, fmt.Errorf("space: invalid numeric gap: %v", err)
	}
	// Preserve a canonical number on both transports, including explicit zero.
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return float64(v.Int()), nil
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return float64(v.Uint()), nil
	case reflect.Float32, reflect.Float64:
		return v.Float(), nil
	}
	return nil, fmt.Errorf("space: invalid gap type")
}
func SpaceSize(value any) (*protocol.SpaceSize, error) {
	if value == nil {
		return nil, nil
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.Slice || v.Kind() == reflect.Array {
		if v.Len() != 2 {
			return nil, fmt.Errorf("space: size pair needs two values")
		}
		h, err := encodeGap(v.Index(0).Interface())
		if err != nil {
			return nil, err
		}
		z, err := encodeGap(v.Index(1).Interface())
		return &protocol.SpaceSize{Horizontal: h, Vertical: z, Pair: true}, err
	}
	n, err := encodeGap(value)
	return &protocol.SpaceSize{Horizontal: n, Vertical: n}, err
}
func EncodeSpace(value *SpaceConfig) (*protocol.SpaceDefaults, error) {
	if value == nil {
		return nil, nil
	}
	size, err := SpaceSize(value.Size)
	if err != nil {
		return nil, err
	}
	return &protocol.SpaceDefaults{Semantic: *semanticstyles.Encode(&value.Config), Size: size}, nil
}
func DecodeSpace(value *protocol.SpaceDefaults) (*SpaceConfig, error) {
	if value == nil {
		return nil, nil
	}
	out := &SpaceConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.Size != nil {
		h, err := GapValue(value.Size.Horizontal)
		if err != nil {
			return nil, err
		}
		v, err := GapValue(value.Size.Vertical)
		if err != nil {
			return nil, err
		}
		if value.Size.Pair {
			out.Size = [2]any{h, v}
		} else {
			if h != v {
				return nil, fmt.Errorf("space: unequal scalar size")
			}
			out.Size = h
		}
	}
	return out, nil
}

func encodeGap(value any) (protocol.SpaceGap, error) {
	v, err := SpaceGap(value)
	if err != nil {
		return protocol.SpaceGap{}, err
	}
	switch x := v.(type) {
	case string:
		return protocol.SpaceGap{Preset: &x}, nil
	case float64:
		return protocol.SpaceGap{Number: &x}, nil
	}
	return protocol.SpaceGap{}, fmt.Errorf("space: invalid gap")
}
func GapValue(value protocol.SpaceGap) (any, error) {
	if (value.Preset == nil) == (value.Number == nil) {
		return nil, fmt.Errorf("space: gap requires exactly one scalar")
	}
	if value.Preset != nil {
		return SpaceGap(*value.Preset)
	}
	return SpaceGap(*value.Number)
}
