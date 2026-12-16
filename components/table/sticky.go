package table

import (
	"fmt"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"math"
)

// StickyConfig pins the table header and optional fixed Summary to the nearest
// scrolling ancestor. Container supplies the viewport used by the sticky scrollbar.
type StickyConfig struct {
	OffsetHeader, OffsetSummary, OffsetScroll option.Value[float64]
	Container                                 container.Ref
}

func cloneSticky(v any) any {
	if p, ok := v.(*StickyConfig); ok && p != nil {
		return *p
	}
	return v
}

func encodeSticky(v any) (*protocol.TableSticky, error) {
	if v == nil {
		return nil, nil
	}
	out := &protocol.TableSticky{Enabled: true}
	var p StickyConfig
	switch value := v.(type) {
	case bool:
		out.Enabled = value
		return out, nil
	case StickyConfig:
		p = value
	case *StickyConfig:
		if value == nil {
			return nil, fmt.Errorf("table: Sticky configuration cannot be nil")
		}
		p = *value
	default:
		return nil, fmt.Errorf("table: Sticky requires bool or StickyConfig")
	}
	for _, field := range []struct {
		name   string
		value  option.Value[float64]
		target **float64
	}{{"OffsetHeader", p.OffsetHeader, &out.OffsetHeader}, {"OffsetSummary", p.OffsetSummary, &out.OffsetSummary}, {"OffsetScroll", p.OffsetScroll, &out.OffsetScroll}} {
		if field.value.IsNull() {
			return nil, fmt.Errorf("table: Sticky.%s cannot be null", field.name)
		}
		if n, ok := field.value.Get(); ok {
			if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
				return nil, fmt.Errorf("table: Sticky.%s must be finite and safe", field.name)
			}
			*field.target = &n
		}
	}
	var err error
	out.Container, err = configuration.EncodeContainer(p.Container)
	if err != nil {
		return nil, err
	}
	return out, nil
}
