// Package variantcontext owns the shared native variant precedence and raw Form context.
package variantcontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
)

type Variant string

const (
	Outlined   Variant = "outlined"
	Borderless Variant = "borderless"
	Filled     Variant = "filled"
	Underlined Variant = "underlined"
)

func Valid(v Variant) bool {
	return v == Outlined || v == Borderless || v == Filled || v == Underlined
}

type marker struct{}

// With replaces the nearest Form declaration, including an undefined value or nil.
func With(ctx context.Context, value *protocol.FormVariantContext) context.Context {
	return context.WithValue(ctx, marker{}, Clone(value))
}

func Clone(value *protocol.FormVariantContext) *protocol.FormVariantContext {
	if value != nil {
		copy := *value
		value = &copy
	}
	return value
}

func Current(ctx context.Context) *protocol.FormVariantContext {
	value, _ := ctx.Value(marker{}).(*protocol.FormVariantContext)
	return Clone(value)
}

func Validate(value *protocol.FormVariantContext) error {
	if value != nil && (value.Owner == "" || value.Variant != "" && !Valid(Variant(value.Variant))) {
		return fmt.Errorf("form: invalid variant context")
	}
	return nil
}

// Resolve follows the pinned useVariant hook. Callers validate their typed inputs.
func Resolve(ctx context.Context, explicit Variant, bordered option.Value[bool], component, global Variant) Variant {
	if explicit != "" {
		return explicit
	}
	if v, ok := bordered.Get(); ok && !v {
		return Borderless
	}
	if form := Current(ctx); form != nil && form.Variant != "" {
		return Variant(form.Variant)
	}
	if component != "" {
		return component
	}
	if global != "" {
		return global
	}
	return Outlined
}

// Source keeps raw ownership so local configuration changes retain the component DOM.
func Source(ctx context.Context, explicit Variant, bordered option.Value[bool]) protocol.VariantSource {
	s := protocol.VariantSource{Explicit: string(explicit)}
	if value, ok := bordered.Get(); ok {
		s.Borderless = !value
	}
	if form := Current(ctx); form != nil {
		owner := form.Owner
		s.FormOwner = &owner
	}
	return s
}

// Supported uses the ConfigProvider precedence for components with a restricted
// variant set. An unsupported inherited value selects the component default.
func Supported(ctx context.Context, component string, global Variant, defaultValue string, other ...string) (string, bool) {
	value := component
	if form := Current(ctx); form != nil && form.Variant != "" {
		value = form.Variant
	}
	if value == "" {
		value = string(global)
	}
	if value == defaultValue {
		return value, true
	}
	for _, candidate := range other {
		if value == candidate {
			return value, true
		}
	}
	return defaultValue, value != ""
}
