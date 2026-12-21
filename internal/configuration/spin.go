package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// SpinConfig supplies Provider defaults independently of an App indicator.
// A non-nil empty object clears inherited Spin defaults.
type SpinConfig struct {
	semantic.Config
	// Indicator accepts a registered native root via content.Use or a scalar value.
	Indicator      content.Node
	EmptyIndicator bool
}

func EncodeSpin(v *SpinConfig) (*protocol.SpinDefaults, error) {
	if v == nil {
		return nil, nil
	}
	if err := validateSpinNode(v.Indicator, v.EmptyIndicator); err != nil {
		return nil, err
	}
	node, err := contents.Encode(v.Indicator)
	if err != nil {
		return nil, err
	}
	d := &protocol.SpinDefaults{Semantic: *semanticstyles.Encode(&v.Config), Indicator: node}
	if v.EmptyIndicator {
		value := true
		d.EmptyIndicator = &value
	}
	return d, nil
}

func DecodeSpin(v *protocol.SpinDefaults) (*SpinConfig, error) {
	if v == nil {
		return nil, nil
	}
	node, err := contents.Decode(v.Indicator)
	if err != nil {
		return nil, err
	}
	empty := v.EmptyIndicator != nil && *v.EmptyIndicator
	if err := validateSpinNode(node, empty); err != nil {
		return nil, err
	}
	return &SpinConfig{Config: *semanticstyles.Decode(&v.Semantic), Indicator: node, EmptyIndicator: empty}, nil
}

func validateSpinNode(indicator content.Node, empty bool) error {
	if empty && indicator.IsSet() {
		return fmt.Errorf("spin: empty indicator and indicator node are mutually exclusive")
	}
	if err := indicator.Validate(); err != nil {
		return err
	}
	if indicator.Kind() == "view" || indicator.Kind() == "builtin" {
		return fmt.Errorf("spin: indicator requires a registered native root or scalar fallback")
	}
	return nil
}

// App defaults remain independent of Provider settings and cannot be supplied by
// the client display context. Replacing an entire Provider object does not clear them.
type spinDefaultKey struct{}
type spinDefault struct {
	indicator content.Node
	empty     bool
}

func ValidateSpinDefault(indicator content.Node, empty bool, registry *content.Registry) error {

	if err := validateSpinNode(indicator, empty); err != nil {
		return err
	}
	if indicator.Kind() == "ref" {
		return registry.ValidateRoot(indicator.Reference())
	}
	return nil
}
func WithSpinDefault(ctx context.Context, indicator content.Node, empty bool) context.Context {
	return context.WithValue(ctx, spinDefaultKey{}, spinDefault{indicator, empty})
}
func SpinDefault(ctx context.Context) (content.Node, bool) {
	v, _ := ctx.Value(spinDefaultKey{}).(spinDefault)
	return v.indicator, v.empty
}
