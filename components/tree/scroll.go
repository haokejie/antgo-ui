package tree

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
)

func scrollData(input any) (json.RawMessage, error) {
	if options, ok := input.(ScrollOptions); ok {
		raw, err := json.Marshal(options)
		if err != nil {
			return nil, err
		}
		var fields map[string]json.RawMessage
		if err = json.Unmarshal(raw, &fields); err != nil {
			return nil, err
		}
		if options.Key != nil {
			key, err := scalar(options.Key)
			if err != nil {
				return nil, err
			}
			if key.Kind != "number" && key.Kind != "string" {
				return nil, fmt.Errorf("tree: scroll key must be a finite number or string")
			}
			fields["key"], err = computed.Plain(key)
			if err != nil {
				return nil, err
			}
		}
		input = fields
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return nil, err
	}
	raw = bytes.TrimSpace(raw)
	if bytes.Equal(raw, []byte("null")) {
		return raw, nil
	}
	if len(raw) == 0 {
		return nil, fmt.Errorf("tree: empty scroll data")
	}
	if raw[0] != '{' {
		var n float64
		if err = json.Unmarshal(raw, &n); err != nil || math.IsNaN(n) || math.IsInf(n, 0) {
			return nil, fmt.Errorf("tree: scroll requires a number, null or ScrollOptions")
		}
		return raw, nil
	}
	parsed, err := protocol.Decode[protocol.TreeScrollOptions]("TreeScrollOptions", raw)
	if err != nil {
		return nil, err
	}
	key := len(parsed.Key) > 0
	index := parsed.Index != nil
	position := parsed.Top != nil || parsed.Left != nil
	if key && index || position && (key || index) {
		return nil, fmt.Errorf("tree: scroll target and position branches cannot be mixed")
	}
	if (parsed.Align != nil || parsed.Offset != nil) && !key && !index {
		return nil, fmt.Errorf("tree: scroll alignment and offset require a key or index")
	}
	if parsed.AutoExpand != nil && !key {
		return nil, fmt.Errorf("tree: AutoExpand requires a key")
	}
	if key {
		var v any
		if err = json.Unmarshal(parsed.Key, &v); err != nil {
			return nil, err
		}
		switch n := v.(type) {
		case string:
		case float64:
			if math.IsNaN(n) || math.IsInf(n, 0) {
				return nil, fmt.Errorf("tree: scroll key must be finite")
			}
		default:
			return nil, fmt.Errorf("tree: scroll key must be a number or string")
		}
	}
	return raw, nil
}
