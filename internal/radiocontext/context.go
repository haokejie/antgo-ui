// Package radiocontext carries Radio.Group context across stateless Region rendering.
package radiocontext

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"math"
	"slices"
)

type contextKey struct{}

func clone(v *protocol.RadioContext) *protocol.RadioContext {
	if v == nil {
		return nil
	}
	c := *v
	if v.ItemSemantics != nil {
		item := *v.ItemSemantics
		item.ClassNames = maps.Clone(item.ClassNames)
		item.Styles = slices.Clone(item.Styles)
		for i, s := range item.Styles {
			item.Styles[i].Properties = maps.Clone(s.Properties)
			item.Styles[i].Order = slices.Clone(s.Order)
			item.Styles[i].NumberProperties = slices.Clone(s.NumberProperties)
		}
		c.ItemSemantics = &item
	}
	c.Value.Scalar = slices.Clone(v.Value.Scalar)
	if v.Value.Number != nil {
		n := *v.Value.Number
		c.Value.Number = &n
	}
	if v.Name != nil {
		n := *v.Name
		c.Name = &n
	}
	if v.Item.Format != nil {
		f := *v.Item.Format
		c.Item.Format = &f
	}
	if v.Item.Nullable != nil {
		n := *v.Item.Nullable
		c.Item.Nullable = &n
	}
	return &c
}
func With(ctx context.Context, value *protocol.RadioContext) context.Context {
	return context.WithValue(ctx, contextKey{}, clone(value))
}
func Current(ctx context.Context) *protocol.RadioContext {
	v, _ := ctx.Value(contextKey{}).(*protocol.RadioContext)
	return clone(v)
}
func ValidateItem(item protocol.Codec) error {
	if item.Kind != "string" && item.Kind != "number" && item.Kind != "boolean" && item.Kind != "value" || item.Nullable != nil && *item.Nullable {
		return fmt.Errorf("radio: non-nullable scalar item codec required")
	}
	if item.Items != nil || item.Properties != nil || item.Required != nil || item.Additional != nil || item.Format != nil && (item.Kind != "number" || *item.Format != "integer" && *item.Format != "float") {
		return fmt.Errorf("radio: invalid scalar item codec shape")
	}
	return nil
}

// ValidateScalar is Radio's narrower domain over the general lossless value codec.
func ValidateScalar(v protocol.ComputedValue) error {
	if err := computed.Validate(v, 0); err != nil {
		return err
	}
	switch v.Kind {
	case "undefined", "null", "string", "boolean":
		return nil
	case "number":
		x, err := computed.Number(*v.Number)
		if err != nil || math.IsNaN(x) || math.IsInf(x, 0) || math.Abs(x) > 9007199254740991 {
			return fmt.Errorf("radio: finite safe number required")
		}
		return nil
	default:
		return fmt.Errorf("radio: scalar value required")
	}
}

// Store is the single conversion from a logical scalar to the Group item codec.
func Store(item protocol.Codec, val protocol.ComputedValue) (json.RawMessage, error) {
	if err := ValidateItem(item); err != nil {
		return nil, err
	}
	if err := ValidateScalar(val); err != nil {
		return nil, err
	}
	var raw json.RawMessage
	if item.Kind == "value" {
		var err error
		raw, err = json.Marshal(val)
		if err != nil {
			return nil, err
		}
	} else {
		switch val.Kind {
		case "string", "boolean":
			raw = slices.Clone(val.Scalar)
		case "number":
			raw = json.RawMessage(*val.Number)
		default:
			return nil, fmt.Errorf("radio: use value.Value item type for undefined/null choices")
		}
	}
	if err := codec.Validate(item, raw); err != nil {
		return nil, err
	}
	return raw, nil
}
func Validate(value *protocol.RadioContext) error {
	if value == nil {
		return nil
	}
	if value.Owner == "" || value.Prefix == "" {
		return fmt.Errorf("radio: missing Group context owner or prefix")
	}
	if value.OptionType != "" && value.OptionType != "default" && value.OptionType != "button" {
		return fmt.Errorf("radio: invalid Group optionType context")
	}
	if item := value.ItemSemantics; item != nil {
		if item.Key != "static" {
			return fmt.Errorf("radio: invalid Group item semantic state")
		}
		if err := semanticstyles.Validate([]protocol.SemanticState{*item}, "root", "icon", "label"); err != nil {
			return err
		}
	}
	if err := ValidateItem(value.Item); err != nil {
		return err
	}
	if err := ValidateScalar(value.Value); err != nil {
		return err
	}
	if value.Value.Kind == "undefined" || value.Value.Kind == "null" {
		return nil
	}
	_, err := Store(value.Item, value.Value)
	return err
}
