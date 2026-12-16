package form

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"slices"
)

func applyListOperation(c protocol.Codec, raw json.RawMessage, lists []protocol.FormList, op protocol.FormListOperation) (json.RawMessage, []protocol.FormList, error) {
	root, err := codec.Data(c, raw)
	if err != nil {
		return nil, nil, err
	}
	if err := protocol.Validate("FormListOperation", mustListJSON(op)); err != nil {
		return nil, nil, err
	}
	ids, names := map[string]bool{}, map[string]bool{}
	target := -1
	for i, list := range lists {
		if list.Id == "" || ids[list.Id] || names[string(mustListJSON(list.Name))] {
			return nil, nil, fmt.Errorf("form: duplicate List identity or name")
		}
		ids[list.Id] = true
		names[string(mustListJSON(list.Name))] = true
		var path NamePath
		if err = json.Unmarshal(mustListJSON(list.Name), &path); err != nil {
			return nil, nil, err
		}
		arrayCodec, value, _, err := codec.At(c, root, listParts(list.Name))
		if err != nil {
			return nil, nil, err
		}
		if arrayCodec.Kind != "array" || codec.IsSparse(arrayCodec) {
			return nil, nil, fmt.Errorf("form: List requires a continuous array")
		}
		array, _ := value.([]any)
		if len(array) != len(list.Keys) || list.Next < 0 || float64(list.Next) > 9_007_199_254_740_990 {
			return nil, nil, fmt.Errorf("form: invalid List key snapshot")
		}
		keys := map[int]bool{}
		for _, key := range list.Keys {
			if key < 0 || key >= list.Next || keys[key] {
				return nil, nil, fmt.Errorf("form: invalid List key")
			}
			keys[key] = true
		}
		if sameListPath(list.Name, op.Name) {
			target = i
		}
	}
	if op.ResetNames != nil || op.ResetLists != nil {
		if op.Kind != "reset" || op.ResetNames == nil || op.ResetLists == nil || len(op.Indexes) != 0 {
			return nil, nil, fmt.Errorf("form: invalid scoped reset")
		}
		for _, name := range op.ResetNames.Paths {
			var path NamePath
			if err = json.Unmarshal(mustListJSON(name), &path); err != nil {
				return nil, nil, err
			}
			if _, _, _, err = codec.At(c, root, listParts(name)); err != nil {
				return nil, nil, err
			}
		}
		nextRoot, err := codec.Data(c, op.Value)
		if err != nil {
			return nil, nil, err
		}
		scope := map[string]bool{}
		for _, name := range op.ResetLists.Paths {
			key := string(mustListJSON(name))
			if !names[key] || scope[key] {
				return nil, nil, fmt.Errorf("form: invalid reset List scope")
			}
			scope[key] = true
		}
		next := make([]protocol.FormList, 0, len(lists))
		for _, list := range lists {
			ancestor := false
			for _, parent := range op.ResetLists.Paths {
				if len(parent) < len(list.Name) && listPathPrefix(list.Name, parent) {
					ancestor = true
					break
				}
			}
			if ancestor {
				continue
			}
			_, value, _, err := codec.At(c, nextRoot, listParts(list.Name))
			if err != nil {
				return nil, nil, err
			}
			array, _ := value.([]any)
			direct := false
			for _, name := range op.ResetNames.Paths {
				if sameListPath(name, list.Name) {
					direct = true
					break
				}
			}
			if scope[string(mustListJSON(list.Name))] && !direct {
				list.Keys = []int{}
				list.Next = 0
			}
			list.Keys = slices.Clone(list.Keys[:min(len(list.Keys), len(array))])
			for len(list.Keys) < len(array) {
				if float64(list.Next) > 9_007_199_254_740_990 {
					return nil, nil, fmt.Errorf("form: exhausted List keys")
				}
				list.Keys = append(list.Keys, list.Next)
				list.Next++
			}
			if list.Keys == nil {
				list.Keys = []int{}
			}
			next = append(next, list)
		}
		return slices.Clone(op.Value), next, nil
	}

	if op.Kind == "reset" || op.Kind == "refresh" {
		if len(op.Indexes) != 0 || string(op.Value) != "null" {
			return nil, nil, fmt.Errorf("form: invalid List reset or refresh")
		}
		if op.Kind == "refresh" {
			return slices.Clone(raw), slices.Clone(lists), nil
		}
		return nil, nil, nil
	}
	if target < 0 {
		return nil, nil, fmt.Errorf("form: operation targets an unregistered List")
	}
	list := lists[target]
	arrayCodec, value, _, err := codec.At(c, root, listParts(op.Name))
	if err != nil {
		return nil, nil, err
	}
	values, _ := value.([]any)
	values = slices.Clone(values)
	keys := slices.Clone(list.Keys)
	order := make([]int, len(values))
	for i := range order {
		order[i] = i
	}
	switch op.Kind {
	case "add":
		if len(op.Indexes) > 1 {
			return nil, nil, fmt.Errorf("form: add accepts at most one index")
		}
		index := len(values)
		if len(op.Indexes) == 1 && op.Indexes[0] >= 0 && op.Indexes[0] <= len(values) {
			index = op.Indexes[0]
		}
		if err = codec.Validate(*arrayCodec.Items, op.Value); err != nil {
			return nil, nil, err
		}
		var added any
		if err = json.Unmarshal(op.Value, &added); err != nil {
			return nil, nil, err
		}
		values = slices.Insert(values, index, added)
		keys = slices.Insert(keys, index, list.Next)
		order = slices.Insert(order, index, -1)
		list.Next++
	case "remove":
		if string(op.Value) != "null" {
			return nil, nil, fmt.Errorf("form: remove has no value")
		}
		if len(op.Indexes) == 0 {
			return slices.Clone(raw), slices.Clone(lists), nil
		}
		remove := map[int]bool{}
		for _, index := range op.Indexes {
			remove[index] = true
		}
		for i := len(values) - 1; i >= 0; i-- {
			if remove[i] {
				values = slices.Delete(values, i, i+1)
				keys = slices.Delete(keys, i, i+1)
				order = slices.Delete(order, i, i+1)
			}
		}
	case "move":
		if len(op.Indexes) != 2 || string(op.Value) != "null" {
			return nil, nil, fmt.Errorf("form: move requires from and to indexes")
		}
		from, to := op.Indexes[0], op.Indexes[1]
		if from < 0 || to < 0 || from >= len(values) || to >= len(values) || from == to {
			return slices.Clone(raw), slices.Clone(lists), nil
		}
		v, k, o := values[from], keys[from], order[from]
		values = slices.Insert(slices.Delete(values, from, from+1), to, v)
		keys = slices.Insert(slices.Delete(keys, from, from+1), to, k)
		order = slices.Insert(slices.Delete(order, from, from+1), to, o)
	default:
		return nil, nil, fmt.Errorf("form: invalid List operation")
	}
	if values == nil {
		values = []any{}
	}
	if keys == nil {
		keys = []int{}
	}
	root, err = replaceListValue(c, root, listParts(op.Name), values)
	if err != nil {
		return nil, nil, err
	}
	remap := map[int]int{}
	for index, old := range order {
		if old >= 0 {
			remap[old] = index
		}
	}
	next := make([]protocol.FormList, 0, len(lists))
	for i, child := range lists {
		if i == target {
			child.Keys = keys
			child.Next = list.Next
			next = append(next, child)
			continue
		}
		if listPathPrefix(child.Name, op.Name) && len(child.Name) > len(op.Name) {
			parts := listParts(child.Name)
			old, ok := parts[len(op.Name)].(float64)
			if !ok || math.Trunc(old) != old {
				return nil, nil, fmt.Errorf("form: invalid nested List index")
			}
			index, present := remap[int(old)]
			if !present {
				continue
			}
			parts[len(op.Name)] = index
			child.Name = wireListPath(parts)
		}
		next = append(next, child)
	}
	encoded, err := json.Marshal(root)
	if err == nil {
		err = codec.Validate(c, encoded)
	}
	return encoded, next, err
}
func listPathPrefix(path, prefix []json.RawMessage) bool {
	return len(path) >= len(prefix) && sameListPath(path[:len(prefix)], prefix)
}
func mustListJSON(value any) json.RawMessage { raw, _ := json.Marshal(value); return raw }

func replaceListValue(c protocol.Codec, value any, path []any, replacement any) (any, error) {
	if len(path) == 0 {
		return replacement, nil
	}
	switch key := path[0].(type) {
	case string:
		if c.Kind != "object" {
			return nil, fmt.Errorf("form: List path requires object")
		}
		next, ok := c.Properties[key]
		if !ok && c.Additional != nil {
			next = *c.Additional
			ok = true
		}
		if !ok {
			return nil, fmt.Errorf("form: unknown List path")
		}
		object, _ := value.(map[string]any)
		if object == nil {
			object = map[string]any{}
		}
		child, err := replaceListValue(next, object[key], path[1:], replacement)
		if err != nil {
			return nil, err
		}
		object[key] = child
		return object, nil
	case float64:
		array, ok := value.([]any)
		if !ok || c.Kind != "array" || c.Items == nil || key < 0 || key >= float64(len(array)) {
			return nil, fmt.Errorf("form: List parent array index is absent")
		}
		child, err := replaceListValue(*c.Items, array[int(key)], path[1:], replacement)
		if err != nil {
			return nil, err
		}
		array[int(key)] = child
		return array, nil
	default:
		return nil, fmt.Errorf("form: invalid List path")
	}
}
