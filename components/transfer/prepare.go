package transfer

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
	"strconv"
)

func cloneProps[K any](p Props[K]) (Props[K], error) {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.OperationStyle = maps.Clone(p.OperationStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Titles = slices.Clone(p.Titles)
	p.Actions = slices.Clone(p.Actions)
	p.Operations = slices.Clone(p.Operations)
	p.Footer = slices.Clone(p.Footer)
	p.SelectAllLabels = slices.Clone(p.SelectAllLabels)
	p.DataSource = slices.Clone(p.DataSource)
	for i := range p.DataSource {
		if p.DataSource[i].Data != nil {
			raw, err := json.Marshal(p.DataSource[i].Data)
			if err != nil {
				return p, err
			}
			var fields map[string]any
			decoder := json.NewDecoder(bytes.NewReader(raw))
			decoder.UseNumber()
			if err = decoder.Decode(&fields); err != nil || fields == nil {
				return p, fmt.Errorf("transfer: Item.Data requires an object")
			}
			p.DataSource[i].Data = fields
		}
	}
	if v, ok := p.TargetKeys.Get(); ok {
		p.TargetKeys = option.Some(slices.Clone(v))
	}
	if v, ok := p.SelectedKeys.Get(); ok {
		p.SelectedKeys = option.Some(slices.Clone(v))
	}
	if p.Locale != nil {
		v := *p.Locale
		v.Titles = slices.Clone(v.Titles)
		v.NotFoundContent = slices.Clone(v.NotFoundContent)
		p.Locale = &v
	}
	return p, nil
}
func sourceRecords[K any](ctx context.Context, p Props[K]) ([]map[string]any, []Item, []content.Node, error) {
	metadata := make([]map[string]any, 0, len(p.DataSource))
	records := make([]map[string]any, 0, len(p.DataSource))
	items := slices.Clone(p.DataSource)
	labels := []content.Node{}
	seen := map[string]bool{}
	for i, item := range items {
		record := map[string]any{}
		if item.Data != nil {
			record = maps.Clone(item.Data.(map[string]any))
		}
		put := func(name string, value any) error {
			if old, ok := record[name]; ok {
				a, _ := json.Marshal(old)
				b, _ := json.Marshal(value)
				if !bytes.Equal(a, b) {
					return fmt.Errorf("transfer: conflicting Item.%s and Data", name)
				}
			} else {
				record[name] = value
			}
			return nil
		}
		if item.Key != nil {
			if err := put("key", item.Key); err != nil {
				return nil, nil, nil, err
			}
		}
		if item.Title != "" {
			if err := put("title", item.Title); err != nil {
				return nil, nil, nil, err
			}
		}
		if item.Description != "" {
			if err := put("description", item.Description); err != nil {
				return nil, nil, nil, err
			}
		}
		if item.Disabled {
			if err := put("disabled", true); err != nil {
				return nil, nil, nil, err
			}
		}
		item.Data = record
		if p.RowKey != nil {
			record["key"] = p.RowKey(item)
		}
		rawKey, ok := record["key"]
		if !ok {
			return nil, nil, nil, fmt.Errorf("transfer: item %d has no key", i)
		}
		if n, ok := rawKey.(json.Number); ok {
			value, err := n.Float64()
			if err != nil {
				return nil, nil, nil, err
			}
			rawKey = value
			record["key"] = value
		}
		kw, err := actionKey(rawKey)
		if err != nil {
			return nil, nil, nil, err
		}
		if kw.Kind == "string" {
			var value string
			if err = json.Unmarshal(kw.Scalar, &value); err != nil {
				return nil, nil, nil, err
			}
			rawKey = value
		} else {
			value, e := strconv.ParseFloat(*kw.Number, 64)
			if e != nil {
				return nil, nil, nil, e
			}
			rawKey = value
		}
		record["key"] = rawKey
		encoded, _ := json.Marshal(kw)
		if seen[string(encoded)] {
			return nil, nil, nil, fmt.Errorf("transfer: duplicate typed item key")
		}
		seen[string(encoded)] = true
		item.Key = rawKey
		if title, ok := record["title"].(string); ok {
			item.Title = title
		}
		if description, ok := record["description"].(string); ok {
			item.Description = description
		}
		if disabled, ok := record["disabled"].(bool); ok {
			item.Disabled = disabled
		}
		result := RenderResult{Label: item.Label}
		if !item.Label.IsSet() && p.Render != nil {
			result = p.Render(item)
		}
		if err = result.Label.Validate(); err != nil {
			return nil, nil, nil, err
		}
		if result.Value.IsNull() {
			return nil, nil, nil, fmt.Errorf("transfer: render value cannot be null")
		}
		row := map[string]any{"item": record}
		if explicit, ok := result.Value.Get(); ok {
			row["text"] = explicit
		} else {
			var scalar any
			switch result.Label.Kind() {
			case "text":
				scalar = result.Label.TextValue()
			case "number":
				scalar = result.Label.NumberValue()
			case "view", "ref":
				scalar = map[string]any{"element": true}
			}
			row["result"] = scalar
		}
		records = append(records, row)
		metadata = append(metadata, map[string]any{"key": kw, "disabled": item.Disabled, "source": fmt.Sprintf("label-%d", i)})
		items[i] = item
		labels = append(labels, result.Label)
	}
	if len(records) > 0 {
		var encoded []struct {
			Record       protocol.ComputedValue
			RenderedText string
		}
		if err := run(ctx, "encodeRecords", records, &encoded); err != nil {
			return nil, nil, nil, err
		}
		if len(encoded) != len(metadata) {
			return nil, nil, nil, fmt.Errorf("transfer: encoded record count mismatch")
		}
		for i, v := range encoded {
			metadata[i]["record"] = v.Record
			metadata[i]["renderedText"] = v.RenderedText
		}
	}
	return metadata, items, labels, nil
}
func boundKeys[K any](ctx context.Context, p Props[K]) (protocol.Codec, json.RawMessage, json.RawMessage, *protocol.ValueBinding, *protocol.ValueBinding, bool, error) {
	if p.TargetKeys.IsNull() || p.SelectedKeys.IsNull() {
		return protocol.Codec{}, nil, nil, nil, nil, false, fmt.Errorf("transfer: key arrays cannot be null")
	}
	target, _, targetBind, err := control.Resolve(ctx, p.TargetKeys, option.Value[[]K]{}, p.BindTargetKeys, []K{})
	if err != nil {
		return protocol.Codec{}, nil, nil, nil, nil, false, err
	}
	selected, controlled, selectedBind, err := control.Resolve(control.WithoutField(ctx), p.SelectedKeys, option.Value[[]K]{}, p.BindSelectedKeys, []K{})
	if err != nil {
		return protocol.Codec{}, nil, nil, nil, nil, false, err
	}
	if target == nil {
		target = []K{}
	}
	if selected == nil {
		selected = []K{}
	}
	schema, tr, err := codec.Encode(target)
	if err != nil {
		return schema, nil, nil, nil, nil, false, err
	}
	_, sr, err := codec.Encode(selected)
	return schema, tr, sr, targetBind, selectedBind, controlled, err
}
func searchConfig(raw any, placeholder string) (map[string]any, error) {
	enabled := false
	option := SearchConfig{}
	switch v := raw.(type) {
	case nil:
	case bool:
		enabled = v
	case SearchConfig:
		enabled = true
		option = v
	case *SearchConfig:
		if v != nil {
			enabled = true
			option = *v
		}
	default:
		return nil, fmt.Errorf("transfer: ShowSearch requires bool or SearchConfig")
	}
	if option.Placeholder != "" {
		placeholder = option.Placeholder
	}
	return map[string]any{"enabled": enabled, "defaultValue": option.DefaultValue, "placeholder": placeholder}, nil
}
func paginationConfig(raw any, custom bool) (map[string]any, error) {
	enabled := false
	p := PaginationConfig{}
	switch v := raw.(type) {
	case nil:
	case bool:
		enabled = v
	case PaginationConfig:
		enabled = true
		p = v
	case *PaginationConfig:
		if v != nil {
			enabled = true
			p = *v
		}
	default:
		return nil, fmt.Errorf("transfer: Pagination requires bool or PaginationConfig")
	}
	out := map[string]any{"enabled": enabled && !custom, "simple": p.Simple.Or(true), "showSizeChanger": p.ShowSizeChanger.Or(false), "showLessItems": p.ShowLessItems.Or(false)}
	if p.PageSize.IsNull() || p.Simple.IsNull() || p.ShowSizeChanger.IsNull() || p.ShowLessItems.IsNull() {
		return nil, fmt.Errorf("transfer: pagination options cannot be null")
	}
	if n, ok := p.PageSize.Get(); ok {
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return nil, fmt.Errorf("transfer: pageSize must be finite")
		}
		out["pageSize"] = n
	}
	return out, nil
}
