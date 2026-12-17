package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type FilterMode string

const (
	FilterMenu FilterMode = "menu"
	FilterTree FilterMode = "tree"
)

// FilterDropdownConfig 复用实际 Dropdown 的配置；Table 拥有触发节点与浮层内容。
// OnOpenChange 保留 Table 原回调的单个 bool 参数。
type FilterDropdownConfig struct {
	Props        dropdown.Props
	OnOpenChange event.Binding[bool]
}

type FilterDropdownProps struct {
	PrefixCls    string
	SelectedKeys value.Value
	Filters      []Filter
	Visible      bool
	Ref          FilterRef
}

type FilterConfirmOptions struct{ CloseDropdown option.Value[bool] }
type FilterResetOptions struct{ Confirm, CloseDropdown option.Value[bool] }

// FilterRef 操作同一个 Table 中指定列的原筛选状态，不保存另一份选中键。
type FilterRef struct{ owner, column string }

func (r Ref) Filter(column string) FilterRef { return FilterRef{r.id, column} }
func (r FilterRef) ID() string               { return r.owner }
func (r FilterRef) ColumnKey() string        { return r.column }

func (r FilterRef) SetSelectedKeys(keys any) event.Action {
	if keys == nil {
		keys = []any{}
	}
	raw, err := json.Marshal(keys)
	if err == nil {
		var values []any
		err = json.Unmarshal(raw, &values)
		for _, key := range values {
			if _, keyErr := primitiveKey(key); keyErr != nil {
				err = keyErr
				break
			}
		}
		if err == nil && values == nil {
			raw = json.RawMessage(`[]`)
		}
	}
	return filterAction{ref: r, data: map[string]any{"action": "keys", "keys": json.RawMessage(raw)}, err: err}
}

// SetSearchText reads the current search term when the action runs. An
// empty term clears the draft. Combine it with Confirm to apply the filter.
func (r FilterRef) SetSearchText(text state.Binding[string]) event.Action {
	return filterAction{ref: r, data: map[string]any{"action": "keys"}, text: text}
}

func (r FilterRef) Confirm(options ...FilterConfirmOptions) event.Action {
	data := map[string]any{"action": "confirm"}
	var err error
	if len(options) > 1 {
		err = fmt.Errorf("table: Filter.Confirm accepts at most one options value")
	} else if len(options) == 1 {
		err = filterActionBool(data, "closeDropdown", options[0].CloseDropdown)
	}
	return filterAction{ref: r, data: data, err: err}
}

func (r FilterRef) ClearFilters(options ...FilterResetOptions) event.Action {
	data := map[string]any{"action": "clear"}
	var err error
	if len(options) > 1 {
		err = fmt.Errorf("table: Filter.ClearFilters accepts at most one options value")
	} else if len(options) == 1 {
		err = filterActionBool(data, "closeDropdown", options[0].CloseDropdown)
		if err == nil {
			err = filterActionBool(data, "confirm", options[0].Confirm)
		}
	}
	return filterAction{ref: r, data: data, err: err}
}

func (r FilterRef) Close() event.Action {
	return filterAction{ref: r, data: map[string]any{"action": "close"}}
}

func filterActionBool(data map[string]any, name string, value option.Value[bool]) error {
	if value.IsNull() {
		return fmt.Errorf("table: Filter.%s cannot be null", name)
	}
	if value, ok := value.Get(); ok {
		data[name] = value
	}
	return nil
}

type filterAction struct {
	ref  FilterRef
	text state.Binding[string]
	data map[string]any
	err  error
}

func (a filterAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if err := validateRef(Ref{a.ref.owner}); err != nil {
		return nil, err
	}
	if a.ref.column == "" {
		return nil, fmt.Errorf("table: Filter requires a column key")
	}
	data := make(map[string]any, len(a.data)+1)
	for key, value := range a.data {
		data[key] = value
	}
	if a.text.IsSet() {
		raw, _, err := a.text.Source(ctx)
		if err != nil {
			return nil, err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return nil, err
		}
		if err = control.ValidateStringBinding(ctx, &b, "table: filter text"); err != nil {
			return nil, err
		}
		data["textBinding"] = b
	} else if data["action"] == "keys" && data["keys"] == nil {
		return nil, fmt.Errorf("table: filter text binding required")
	}
	data["column"] = a.ref.column
	return event.NewCommand("table.filter", a.ref.owner, data).JSON(ctx)
}
