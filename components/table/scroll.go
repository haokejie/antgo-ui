package table

import (
	"encoding/json"
	"fmt"
	"math"
)

func dimension(value any, allowTrue bool) (any, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	var v any
	if err = json.Unmarshal(raw, &v); err != nil {
		return nil, err
	}
	switch n := v.(type) {
	case string:
		return n, nil
	case float64:
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return nil, fmt.Errorf("table: finite dimension required")
		}
		return n, nil
	case bool:
		if allowTrue && n {
			return n, nil
		}
	}
	return nil, fmt.Errorf("table: dimension must be number or string")
}
func fixed(value any) (any, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	var v any
	if err = json.Unmarshal(raw, &v); err != nil {
		return nil, err
	}
	switch x := v.(type) {
	case bool:
		return x, nil
	case string:
		if x == "start" || x == "end" || x == "left" || x == "right" {
			return x, nil
		}
	}
	return nil, fmt.Errorf("table: Fixed must be boolean or start/end/left/right")
}
