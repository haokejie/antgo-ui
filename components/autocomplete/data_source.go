package autocomplete

import (
	"fmt"
	"reflect"
)

// DataSourceItem is the legacy value/text form of an AutoComplete option.
type DataSourceItem struct {
	Value string `json:"value"`
	Text  string `json:"text"`
}

// The legacy Select.Option conversion exposes children in callback records.
// Retain that shape while using the usual Select validation and snapshot path.
func legacyOptions(source any) ([]Option, error) {
	items := reflect.ValueOf(source)
	if items.Kind() != reflect.Slice && items.Kind() != reflect.Array {
		return nil, fmt.Errorf("autocomplete: DataSource must be a slice of strings, DataSourceItem or Option")
	}
	options := make([]Option, items.Len())
	for i := range options {
		var entry DataSourceItem
		switch item := items.Index(i).Interface().(type) {
		case string:
			entry = DataSourceItem{Value: item, Text: item}
		case DataSourceItem:
			entry = item
		case Option:
			options[i] = item
			continue
		default:
			return nil, fmt.Errorf("autocomplete: DataSource[%d] requires a string, DataSourceItem or Option", i)
		}
		options[i] = Option{Data: map[string]any{"key": entry.Value, "value": entry.Value, "children": entry.Text}}
	}
	return options, nil
}
