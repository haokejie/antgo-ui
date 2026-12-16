package table

import (
	"encoding/json"
	"fmt"
)

func collectRows[T any](p Props[T], records map[string]T, defaultKey, childrenName string) ([]nativeRow, []nativeRow, error) {
	if childrenName == "" {
		childrenName = "children"
	}
	all := []nativeRow{}
	var collect func([]T) ([]nativeRow, error)
	collect = func(items []T) ([]nativeRow, error) {
		out := []nativeRow{}
		for _, record := range items {
			raw, err := json.Marshal(record)
			if err != nil {
				return nil, err
			}
			key, err := rowKey(p, record, raw, defaultKey)
			if err != nil {
				return nil, err
			}
			identity := keyToken(key)
			if _, exists := records[identity]; exists {
				return nil, fmt.Errorf("table: duplicate row key %s", key)
			}
			records[identity] = record
			node := nativeRow{Key: key, Record: raw}
			var fields map[string]json.RawMessage
			if err = json.Unmarshal(raw, &fields); err != nil {
				return nil, fmt.Errorf("table: records must be objects")
			}
			if child, exists := fields[childrenName]; exists && string(child) != "null" {
				var typed []T
				if err = json.Unmarshal(child, &typed); err != nil {
					return nil, fmt.Errorf("table: %s must be a children array: %w", childrenName, err)
				}
				children, err := collect(typed)
				if err != nil {
					return nil, err
				}
				node.Children = &children
			}
			out = append(out, node)
			all = append(all, node)
		}
		return out, nil
	}
	rows, err := collect(p.DataSource)
	return rows, all, err
}
