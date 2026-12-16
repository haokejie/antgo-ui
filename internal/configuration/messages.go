package configuration

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func Messages(values map[string]any) (*protocol.FormMessages, error) {
	if values == nil {
		return nil, nil
	}
	raw, err := json.Marshal(values)
	if err != nil {
		return nil, err
	}
	result, err := protocol.Decode[protocol.FormMessages]("FormMessages", raw)
	if err != nil {
		return nil, err
	}
	return &result, nil
}

func MessageValues(messages *protocol.FormMessages) map[string]any {
	if messages == nil {
		return nil
	}
	raw, err := json.Marshal(messages)
	if err != nil {
		panic(err)
	}
	var values map[string]any
	if err = json.Unmarshal(raw, &values); err != nil {
		panic(err)
	}
	return values
}

func MergeMessages(left, right *protocol.FormMessages) *protocol.FormMessages {
	if left == nil {
		return right
	}
	if right == nil {
		return left
	}
	values := MessageValues(left)
	var merge func(map[string]any, map[string]any)
	merge = func(base, next map[string]any) {
		for key, value := range next {
			old, oldObject := base[key].(map[string]any)
			new, newObject := value.(map[string]any)
			if oldObject && newObject {
				merge(old, new)
			} else {
				base[key] = value
			}
		}
	}
	merge(values, MessageValues(right))
	result, err := Messages(values)
	if err != nil {
		panic(err)
	}
	return result
}
