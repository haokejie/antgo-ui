package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
)

type PaginationConfig struct {
	semantic.Config
	ShowSizeChanger              option.Value[bool]
	TotalBoundaryShowSizeChanger option.Value[float64]
	SizeChanger                  *PaginationSizeChanger
}

type PaginationSizeChanger struct {
	PopupContainer, PopupClassName, Placement string
	ShowSearch, Virtual, MatchWidth           option.Value[bool]
}

func EncodePagination(value *PaginationConfig) (*protocol.PaginationDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.ShowSizeChanger.IsNull() || value.TotalBoundaryShowSizeChanger.IsNull() {
		return nil, fmt.Errorf("pagination: Provider options cannot be null")
	}
	result := &protocol.PaginationDefaults{Semantic: *semanticstyles.Encode(&value.Config)}
	if v, ok := value.ShowSizeChanger.Get(); ok {
		result.ShowSizeChanger = &v
	}
	if v := value.SizeChanger; v != nil {
		options := &protocol.PaginationSizeChanger{}
		for _, field := range []struct {
			value string
			out   **string
		}{{v.PopupContainer, &options.PopupContainer}, {v.PopupClassName, &options.PopupClassName}, {v.Placement, &options.Placement}} {
			if field.value != "" {
				*field.out = &field.value
			}
		}
		for _, field := range []struct {
			source option.Value[bool]
			out    **bool
		}{{v.ShowSearch, &options.ShowSearch}, {v.Virtual, &options.Virtual}, {v.MatchWidth, &options.MatchWidth}} {
			if field.source.IsNull() {
				return nil, fmt.Errorf("pagination: size changer options cannot be null")
			}
			if flag, ok := field.source.Get(); ok {
				*field.out = &flag
			}
		}
		result.SizeChanger = options
	}
	if v, ok := value.TotalBoundaryShowSizeChanger.Get(); ok {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return nil, fmt.Errorf("pagination: size changer boundary must be finite")
		}
		result.TotalBoundaryShowSizeChanger = &v
	}
	return result, nil
}

func DecodePagination(value *protocol.PaginationDefaults) *PaginationConfig {
	if value == nil {
		return nil
	}
	result := &PaginationConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.ShowSizeChanger != nil {
		result.ShowSizeChanger = option.Some(*value.ShowSizeChanger)
	}
	if v := value.SizeChanger; v != nil {
		options := &PaginationSizeChanger{}
		for _, field := range []struct {
			value *string
			out   *string
		}{{v.PopupContainer, &options.PopupContainer}, {v.PopupClassName, &options.PopupClassName}, {v.Placement, &options.Placement}} {
			if field.value != nil {
				*field.out = *field.value
			}
		}
		for _, field := range []struct {
			source *bool
			out    *option.Value[bool]
		}{{v.ShowSearch, &options.ShowSearch}, {v.Virtual, &options.Virtual}, {v.MatchWidth, &options.MatchWidth}} {
			if field.source != nil {
				*field.out = option.Some(*field.source)
			}
		}
		result.SizeChanger = options
	}
	if value.TotalBoundaryShowSizeChanger != nil {
		result.TotalBoundaryShowSizeChanger = option.Some(*value.TotalBoundaryShowSizeChanger)
	}
	return result
}
