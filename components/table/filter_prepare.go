package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

// MarshalJSON 保留原 JS children=[] 的 truthiness；只有 nil 才省略该字段。
func (f Filter) MarshalJSON() ([]byte, error) {
	if err := validateFilters([]Filter{f}); err != nil {
		return nil, err
	}
	wire := map[string]any{"text": f.Text, "value": f.Value}
	if f.Children != nil {
		wire["children"] = f.Children
	}
	return json.Marshal(wire)
}

func cloneFilters(filters []Filter) []Filter {
	if filters == nil {
		return nil
	}
	out := slices.Clone(filters)
	for i := range out {
		out[i].Children = cloneFilters(out[i].Children)
	}
	return out
}

func cloneFilterDropdownConfig(config *FilterDropdownConfig) *FilterDropdownConfig {
	if config == nil {
		return nil
	}
	out := *config
	out.Props.Trigger = slices.Clone(out.Props.Trigger)
	out.Props.TriggerAttrs = maps.Clone(out.Props.TriggerAttrs)
	out.Props.Events = slices.Clone(out.Props.Events)
	out.Props.OverlayStyle = maps.Clone(out.Props.OverlayStyle)
	out.Props.ClassNames = maps.Clone(out.Props.ClassNames)
	out.Props.Styles = semantic.Clone(semantic.Slots{Styles: out.Props.Styles}).Styles
	out.Props.Align.Offset = slices.Clone(out.Props.Align.Offset)
	out.Props.Align.TargetOffset = slices.Clone(out.Props.Align.TargetOffset)
	out.Props.Align.Points = slices.Clone(out.Props.Align.Points)
	if out.Props.Align.Overflow != nil {
		value := *out.Props.Align.Overflow
		out.Props.Align.Overflow = &value
	}
	if out.Props.Overflow != nil {
		value := *out.Props.Overflow
		out.Props.Overflow = &value
	}
	return &out
}

func filterColumnWire[T any](column Column[T], wire map[string]any) error {
	if err := validateFilters(column.Filters); err != nil {
		return err
	}
	if column.FilterMode != "" {
		if column.FilterMode != FilterMenu && column.FilterMode != FilterTree {
			return fmt.Errorf("table: invalid FilterMode")
		}
		wire["filterMode"] = column.FilterMode
	}
	if column.FilterSearch != nil {
		switch search := column.FilterSearch.(type) {
		case bool:
			wire["filterSearch"] = search
		case expr.Expression:
			raw, err := expression(search)
			if err != nil {
				return err
			}
			if raw == nil {
				return fmt.Errorf("table: FilterSearch expression is unset")
			}
			wire["filterSearchExpression"] = raw
		default:
			return fmt.Errorf("table: FilterSearch must be bool or expr.Expression")
		}
	}
	for name, value := range map[string]option.Value[bool]{"filterOnClose": column.FilterOnClose, "filtered": column.Filtered} {
		if value.IsNull() {
			return fmt.Errorf("table: %s cannot be null", name)
		}
		if value, ok := value.Get(); ok {
			wire[name] = value
		}
	}
	for name, node := range map[string]content.Node{"filterDropdown": column.FilterDropdown, "filterIcon": column.FilterIcon} {
		if err := node.Validate(); err != nil {
			return err
		}
		if node.IsSet() {
			if node.Kind() == "view" || node.Kind() == "ref" || node.Kind() == "builtin" {
				kind := "AntgoFilterContent"
				if name == "filterIcon" {
					kind = "AntgoFilterIcon"
				}
				wire[name] = map[string]any{"type": kind, "props": map[string]any{}}
			} else {
				wire[name] = nativeTitleValue(node)
			}
		}
	}
	if column.RenderFilterDropdown != nil {
		if column.FilterDropdown.IsSet() {
			return fmt.Errorf("table: FilterDropdown and RenderFilterDropdown are exclusive")
		}
		wire["renderFilterDropdown"] = true
		wire["filterDropdown"] = map[string]any{"type": "AntgoFilterContent", "props": map[string]any{}}
	}
	if column.RenderFilterIcon != nil {
		if column.FilterIcon.IsSet() {
			return fmt.Errorf("table: FilterIcon and RenderFilterIcon are exclusive")
		}
		wire["renderFilterIcon"] = true
		wire["filterIcon"] = map[string]any{"type": "AntgoFilterIcon", "props": map[string]any{}}
	}
	return nil
}

func validateFilters(filters []Filter) error {
	var visit func([]Filter, int) error
	visit = func(filters []Filter, depth int) error {
		if depth > 128 {
			return fmt.Errorf("table: filter nesting exceeds 128 (cyclic children are not supported)")
		}
		for _, filter := range filters {
			if err := filter.Label.Validate(); err != nil {
				return err
			}
			raw, err := json.Marshal(filter.Value)
			if err != nil {
				return err
			}
			var value any
			if err = json.Unmarshal(raw, &value); err != nil {
				return err
			}
			if _, ok := value.(bool); !ok {
				if _, err := primitiveKey(value); err != nil {
					return fmt.Errorf("table: filter value must be a string, safe number or boolean: %w", err)
				}
			}
			if err := visit(filter.Children, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	return visit(filters, 0)
}

func validateColumnFilters[T any](columns []Column[T]) error {
	for _, column := range columns {
		if err := validateFilters(column.Filters); err != nil {
			return err
		}
		if err := validateColumnFilters(column.Children); err != nil {
			return err
		}
	}
	return nil
}

func filterColumnBindings[T any](ctx context.Context, columns []map[string]any, declarations map[string]Column[T], renderer bool) error {
	for _, column := range columns {
		declaration := declarations[column["key"].(string)]
		if !renderer && (declaration.RenderFilterDropdown != nil || declaration.RenderFilterIcon != nil) {
			return fmt.Errorf("table: filter Go render callbacks require NewRenderer")
		}
		if config := declaration.FilterDropdownProps; config != nil {
			p := config.Props
			if p.ID != "" || p.Ref.ID() != "" || p.TriggerID != "" || p.Key.IsSet() || p.Child.IsSet() || p.RenderTrigger != nil || p.OnOpenChange.IsSet() || p.Menu != nil {
				return fmt.Errorf("table: FilterDropdownProps cannot replace Table-owned identity, trigger, content or OnOpenChange")
			}
			if p.Open.IsNull() {
				return fmt.Errorf("table: FilterDropdownProps.Open cannot be null")
			}
			open, controlled, binding, err := control.Resolve(ctx, p.Open, option.Value[bool]{}, p.Bind, false)
			if err != nil {
				return err
			}
			props := map[string]any{}
			if controlled {
				props["open"] = open
			}
			if binding != nil {
				props["binding"] = binding
			}
			if onOpen, err := control.Event(ctx, config.OnOpenChange); err != nil {
				return err
			} else if onOpen != nil {
				props["onOpenChange"] = onOpen
			}
			column["filterDropdownProps"] = props
		}
		if children, ok := column["children"].([]map[string]any); ok {
			if err := filterColumnBindings(ctx, children, declarations, renderer); err != nil {
				return err
			}
		}
	}
	return nil
}
