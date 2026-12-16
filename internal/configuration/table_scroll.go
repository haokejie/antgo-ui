package configuration

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"math"
)

// TableScrollConfig preserves the presence of both scroll axes.
type TableScrollConfig struct {
	X, Y                     any
	ScrollToFirstRowOnChange option.Value[bool]
}

func tableScrollAxis(raw json.RawMessage, name string, allowTrue bool) (any, error) {
	if raw == nil {
		return nil, nil
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil, err
	}
	switch v := value.(type) {
	case string:
		return v, nil
	case float64:
		if !math.IsNaN(v) && !math.IsInf(v, 0) {
			return v, nil
		}
	case bool:
		if allowTrue && v {
			return v, nil
		}
	}
	expected := "a finite number or string"
	if allowTrue {
		expected += " or true"
	}
	return nil, fmt.Errorf("config: Table scroll.%s requires %s", name, expected)
}

func EncodeTableScroll(value *TableScrollConfig) (*protocol.TableScroll, error) {
	if value == nil {
		return nil, nil
	}
	out := &protocol.TableScroll{}
	for _, field := range []struct {
		value  any
		target *json.RawMessage
	}{{value.X, &out.X}, {value.Y, &out.Y}} {
		if field.value == nil {
			continue
		}
		raw, err := json.Marshal(field.value)
		if err != nil {
			return nil, err
		}
		*field.target = raw
	}
	if value.ScrollToFirstRowOnChange.IsNull() {
		return nil, fmt.Errorf("config: Table scrollToFirstRowOnChange cannot be null")
	}
	if first, ok := value.ScrollToFirstRowOnChange.Get(); ok {
		out.ScrollToFirstRowOnChange = &first
	}
	_, err := DecodeTableScroll(out)
	return out, err
}

func DecodeTableScroll(value *protocol.TableScroll) (*TableScrollConfig, error) {
	if value == nil {
		return nil, nil
	}
	x, err := tableScrollAxis(value.X, "x", true)
	if err != nil {
		return nil, err
	}
	y, err := tableScrollAxis(value.Y, "y", false)
	if err != nil {
		return nil, err
	}
	out := &TableScrollConfig{X: x, Y: y}
	if value.ScrollToFirstRowOnChange != nil {
		out.ScrollToFirstRowOnChange = option.Some(*value.ScrollToFirstRowOnChange)
	}
	return out, nil
}
