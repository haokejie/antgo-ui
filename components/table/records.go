package table

import (
	"encoding/json"
	"fmt"
	"sync"

	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/rendering"
)

// A declaration owns its data. Only immutable browser rows can be shared.
// Go callbacks receive a fresh decode for each render, including Region updates.
type declaration[T any] struct {
	props       Props[T]
	data        json.RawMessage
	count       int
	err         error
	browserRows func() (*protocol.PreparedField, error)
}

func declare[T any](p Props[T]) *declaration[T] {
	data, err := json.Marshal(p.DataSource)
	d := &declaration[T]{count: len(p.DataSource), data: data, err: err}
	p.DataSource = nil
	d.props = clone(p)
	field, named := p.RowKey.(string)
	if p.RowKey == nil || named {
		d.browserRows = sync.OnceValues(func() (*protocol.PreparedField, error) {
			var plain Props[T]
			plain.RowKey = field
			if err := json.Unmarshal(data, &plain.DataSource); err != nil {
				return nil, err
			}
			rows, _, err := collectRows(plain, make(map[string]T, len(plain.DataSource)), "key", "children")
			if err != nil {
				return nil, err
			}
			return protocol.PrepareField("TableConfig", "rows", rows)
		})
	}
	return d
}

// A provider can supply a different key for the same declaration. Only reuse
// rows whose identity and content are independent of this render's scope.
func (d *declaration[T]) prepareData(p *Props[T], mode rendering.Mode, defaults *config.TableConfig) (*protocol.PreparedField, error) {
	field, _ := p.RowKey.(string)
	inheritsKey := field == "" && defaults.RowKey != "" && defaults.RowKey != "key"
	hasCallback := p.ResolveSemantic != nil || defaults.Resolve.IsSet()
	if mode == rendering.Browser && d.browserRows != nil && !inheritsKey && !hasCallback {
		return d.browserRows()
	}
	return nil, json.Unmarshal(d.data, &p.DataSource)
}

func collectRows[T any](p Props[T], records map[string]T, defaultKey, childrenName string) ([]nativeRow, []nativeRow, error) {
	if childrenName == "" {
		childrenName = "children"
	}
	var all []nativeRow
	var collect func([]T) ([]nativeRow, error)
	collect = func(items []T) ([]nativeRow, error) {
		out := make([]nativeRow, 0, len(items))
		for _, record := range items {
			raw, err := json.Marshal(record)
			if err != nil {
				return nil, err
			}
			var fields map[string]json.RawMessage
			if err = json.Unmarshal(raw, &fields); err != nil {
				return nil, fmt.Errorf("table: records must be objects")
			}
			key, err := rowKey(p, record, fields, defaultKey)
			if err != nil {
				return nil, err
			}
			identity := keyToken(key)
			if _, exists := records[identity]; exists {
				return nil, fmt.Errorf("table: duplicate row key %s", key)
			}
			records[identity] = record
			node := nativeRow{Key: key, Record: raw}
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
			if p.RowSelection != nil {
				all = append(all, node)
			}
		}
		return out, nil
	}
	rows, err := collect(p.DataSource)
	return rows, all, err
}
