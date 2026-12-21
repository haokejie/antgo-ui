package mentions

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
)

var parts = []string{"root", "textarea", "popup", "suffix"}

func cloneProps(p Props) Props {
	if v, ok := p.AllowClear.(*ClearOptions); ok && v != nil {
		p.AllowClear = *v
	}
	if p.Count != nil {
		count := *p.Count
		p.Count = &count
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Events = slices.Clone(p.Events)
	p.Options = slices.Clone(p.Options)
	for i := range p.Options {
		p.Options[i].Style = maps.Clone(p.Options[i].Style)
		if p.Options[i].Data != nil {
			if raw, err := json.Marshal(p.Options[i].Data); err == nil {
				p.Options[i].Data = json.RawMessage(slices.Clone(raw))
			}
		}
	}
	if v, ok := p.Prefix.([]string); ok {
		p.Prefix = slices.Clone(v)
	}
	return p
}
func prefixes(value any) ([]string, error) {
	switch v := value.(type) {
	case nil:
		return []string{"@"}, nil
	case string:
		return []string{v}, nil
	case []string:
		return slices.Clone(v), nil
	default:
		return nil, fmt.Errorf("mentions: Prefix requires string or []string")
	}
}
func GetMentions(text string, configs ...MentionConfig) ([]Mention, error) {
	if len(configs) > 1 {
		return nil, fmt.Errorf("mentions: GetMentions accepts at most one config")
	}
	c := map[string]any{}
	if len(configs) == 1 {
		p := configs[0]
		if p.Prefix != nil {
			v, e := prefixes(p.Prefix)
			if e != nil {
				return nil, e
			}
			c["prefix"] = v
		}
		if p.Split.IsNull() {
			return nil, fmt.Errorf("mentions: null split")
		}
		if v, ok := p.Split.Get(); ok {
			c["split"] = v
		}
	}
	var out []Mention
	err := run(context.Background(), "parseMentions", map[string]any{"text": text, "config": c}, &out)
	return out, err
}
func expression(value any) (*protocol.Expression, bool, error) {
	if value == nil {
		return nil, true, nil
	}
	if v, ok := value.(bool); ok {
		if v {
			return nil, false, fmt.Errorf("mentions: FilterOption accepts false or an expression")
		}
		return nil, false, nil
	}
	v, ok := value.(interface {
		JSON(bool) (json.RawMessage, error)
	})
	if !ok {
		return nil, false, fmt.Errorf("mentions: FilterOption accepts false or an expression")
	}
	raw, err := v.JSON(false)
	if err != nil {
		return nil, false, err
	}
	if raw == nil {
		return nil, true, nil
	}
	var wire protocol.Expression
	err = json.Unmarshal(raw, &wire)
	return &wire, true, err
}
func optionRecords(ctx context.Context, p Props) ([]map[string]any, error) {
	records := make([]map[string]any, 0, len(p.Options))
	for _, item := range p.Options {
		record := map[string]any{}
		if item.Data != nil {
			raw, e := json.Marshal(item.Data)
			if e != nil {
				return nil, e
			}
			if e = json.Unmarshal(raw, &record); e != nil || record == nil {
				return nil, fmt.Errorf("mentions: Option.Data requires an object")
			}
		}
		put := func(name string, v any) error {
			if old, ok := record[name]; ok {
				a, _ := json.Marshal(old)
				b, _ := json.Marshal(v)
				if string(a) != string(b) {
					return fmt.Errorf("mentions: conflicting Option.%s and Data", name)
				}
			} else {
				record[name] = v
			}
			return nil
		}
		if item.Value.IsNull() || item.Key.IsNull() {
			return nil, fmt.Errorf("mentions: option value/key cannot be null")
		}
		if v, ok := item.Value.Get(); ok {
			if e := put("value", v); e != nil {
				return nil, e
			}
		}
		if v, ok := item.Key.Get(); ok {
			if e := put("key", v); e != nil {
				return nil, e
			}
		}
		if item.Disabled {
			if e := put("disabled", true); e != nil {
				return nil, e
			}
		}
		if item.Class != "" {
			if e := put("className", item.Class); e != nil {
				return nil, e
			}
		}
		if item.Style != nil {
			if e := put("style", item.Style); e != nil {
				return nil, e
			}
		}
		switch item.Label.Kind() {
		case "text":
			if e := put("label", item.Label.TextValue()); e != nil {
				return nil, e
			}
		case "number":
			if e := put("label", item.Label.NumberValue()); e != nil {
				return nil, e
			}
		}
		for _, name := range []string{"value", "key"} {
			if v, ok := record[name]; ok {
				if _, ok = v.(string); !ok {
					return nil, fmt.Errorf("mentions: option %s must be string", name)
				}
			}
		}
		records = append(records, record)
	}
	out := make([]map[string]any, len(records))
	if len(records) == 0 {
		return out, nil
	}
	var encoded []protocol.ComputedValue
	if err := run(ctx, "encodeOptions", records, &encoded); err != nil {
		return nil, err
	}
	if len(encoded) != len(records) {
		return nil, fmt.Errorf("mentions: encoded option count mismatch")
	}
	for i, v := range encoded {
		out[i] = map[string]any{"record": v, "source": fmt.Sprintf("option-%d", i)}
	}
	return out, nil
}
func textArea(p Props) (*protocol.InputTextArea, error) {
	out := &protocol.InputTextArea{}
	var opts AutoSizeOptions
	switch v := p.AutoSize.(type) {
	case nil:
	case bool:
		out.AutoSize = v
	case AutoSizeOptions:
		out.AutoSize = true
		opts = v
	case *AutoSizeOptions:
		if v != nil {
			out.AutoSize = true
			opts = *v
		}
	default:
		return nil, fmt.Errorf("mentions: AutoSize requires bool or AutoSizeOptions")
	}
	for _, v := range []option.Value[float64]{opts.MinRows, opts.MaxRows} {
		if v.IsNull() {
			return nil, fmt.Errorf("mentions: null AutoSize rows")
		}
		if n, ok := v.Get(); ok && (math.IsNaN(n) || math.IsInf(n, 0)) {
			return nil, fmt.Errorf("mentions: nonfinite AutoSize rows")
		}
	}
	if n, ok := opts.MinRows.Get(); ok {
		out.MinRows = &n
	}
	if n, ok := opts.MaxRows.Get(); ok {
		out.MaxRows = &n
	}
	return out, nil
}
func resolveClear(local, provider any, label string) (enabled bool, icon templ.Component, clearLabel string, tabIndex *int, err error) {
	clear, e := configuration.MergeInputClear(local, provider)
	if e != nil {
		return false, nil, "", nil, e
	}
	if clear == nil || !clear.Enabled {
		return false, templ.NopComponent, label, nil, nil
	}
	if v, ok := clear.TabIndex.Get(); ok {
		tabIndex = &v
	}
	if !clear.Icon.Renderable() {
		icon = icons.Builtin("close-circle", nil)
	} else {
		icon = contents.Render(clear.Icon, nil)
	}
	return true, icon, clear.Label.Or(label), tabIndex, nil
}

func semanticStates(ctx context.Context, p Props, defaults *config.MentionsConfig) ([]protocol.SemanticState, error) {
	out := []protocol.SemanticState{}
	for _, disabled := range []bool{false, true} {
		for _, variant := range []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined} {
			raw := cloneProps(p)
			raw.Disabled = option.Some(disabled)
			raw.Variant = variant
			base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
			provider, local := semantic.Slots{}, semantic.Slots{}
			if defaults.Resolve.IsSet() {
				v, e := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: raw})
				if e != nil {
					return nil, e
				}
				provider = v
			}
			if p.ResolveSemantic != nil {
				local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
			}
			own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
			for _, s := range []semantic.Slots{base, provider, own, local} {
				if e := semanticstyles.ValidateSlots(s, parts...); e != nil {
					return nil, e
				}
			}
			styles := []protocol.SemanticStyle{}
			for _, part := range parts {
				layers := []semantic.Style{base.Styles[part]}
				if part == "root" {
					layers = append(layers, defaults.Style)
				}
				layers = append(layers, provider.Styles[part], own.Styles[part], local.Styles[part])
				if part == "root" {
					layers = append(layers, p.Style)
				}
				style := semanticstyles.OrderedStyle(part, layers...)
				if part == "textarea" {
					if _, ok := style.Properties["resize"]; !ok {
						for _, root := range styles {
							if root.Part == "root" {
								if v, ok := root.Properties["resize"]; ok {
									style.Properties["resize"] = v
									style.Order = append(style.Order, "resize")
								}
							}
						}
					}
				}
				styles = append(styles, style)
			}
			out = append(out, protocol.SemanticState{Key: fmt.Sprintf("%t:%s", disabled, variant), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
		}
	}
	return out, nil
}
