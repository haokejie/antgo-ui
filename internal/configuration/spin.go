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
	// Indicator retains the original registered-Ref spelling; exclusive with IndicatorNode/EmptyIndicator.
	Indicator content.Ref
	// IndicatorNode preserves finite scalar/null or registered-root presence.
	IndicatorNode  content.Node
	EmptyIndicator bool
}

func EncodeSpin(v *SpinConfig) (*protocol.SpinDefaults, error) {
	if v == nil {
		return nil, nil
	}

	if err := validateSpinSettings(v); err != nil {
		return nil, err
	}
	d := &protocol.SpinDefaults{Semantic: *semanticstyles.Encode(&v.Config)}
	if v.Indicator != (content.Ref{}) {
		d.Indicator = &protocol.ContentRef{Name: v.Indicator.Name, Registry: v.Indicator.Registry}
	}
	var err error
	d.IndicatorNode, err = contents.Encode(v.IndicatorNode)
	if err != nil {
		return nil, err
	}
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
	owners := 0
	if v.Indicator != nil {
		owners++
	}
	if v.IndicatorNode != nil {
		owners++
	}
	if v.EmptyIndicator != nil && *v.EmptyIndicator {
		owners++
	}
	if owners > 1 {
		return nil, fmt.Errorf("config: Spin indicator owners are mutually exclusive")
	}
	d := &SpinConfig{Config: *semanticstyles.Decode(&v.Semantic)}
	if v.Indicator != nil {
		d.Indicator = content.Ref{Name: v.Indicator.Name, Registry: v.Indicator.Registry}
	}
	var err error
	d.IndicatorNode, err = contents.Decode(v.IndicatorNode)
	if err != nil {
		return nil, err
	}
	if v.EmptyIndicator != nil {
		d.EmptyIndicator = *v.EmptyIndicator
	}
	if err = validateSpinSettings(d); err != nil {
		return nil, err
	}
	return d, nil
}
func SpinChoice(v *SpinConfig) (content.Node, bool) {
	if v == nil {
		return content.Node{}, false
	}
	if v.Indicator != (content.Ref{}) {
		return content.Use(v.Indicator), false
	}
	return v.IndicatorNode, v.EmptyIndicator
}
func validateSpinSettings(v *SpinConfig) error {
	if v.Indicator != (content.Ref{}) && (v.IndicatorNode.IsSet() || v.EmptyIndicator) {
		return fmt.Errorf("config: Spin indicator owners are mutually exclusive")
	}
	n, empty := SpinChoice(v)
	return validateSpinNode(n, empty)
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
