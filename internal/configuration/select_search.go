package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"slices"
)

// SelectSearchChange is the payload of a Select search notification.
type SelectSearchChange struct {
	Search string `json:"search"`
}

// SelectSearchConfig enables search even when empty. Set fields override their
// legacy top-level counterparts individually. Expressions execute synchronously:
// filter Value is {inputValue, option}; sort Value is {optionA, optionB, searchValue}.
type SelectSearchConfig struct {
	SearchValue          option.Value[string]
	FilterOption         any
	FilterSort           expr.Expression
	OptionFilterProp     []string
	AutoClearSearchValue option.Value[bool]
	OnSearch             event.Binding[SelectSearchChange]
	SearchIcon           content.Node
}

func CloneSelectSearch(value any) any {
	switch v := value.(type) {
	case SelectSearchConfig:
		v.OptionFilterProp = slices.Clone(v.OptionFilterProp)
		return v
	case *SelectSearchConfig:
		if v == nil {
			return (*SelectSearchConfig)(nil)
		}
		n := CloneSelectSearch(*v).(SelectSearchConfig)
		return &n
	default:
		return value
	}
}
func SelectSearchProvided(value any) bool {
	switch v := value.(type) {
	case nil:
		return false
	case option.Value[bool]:
		return v.IsSet()
	case *SelectSearchConfig:
		return v != nil
	default:
		return true
	}
}
func SelectSearchObject(value any) (SelectSearchConfig, bool) {
	switch v := value.(type) {
	case SelectSearchConfig:
		return v, true
	case *SelectSearchConfig:
		if v != nil {
			return *v, true
		}
	}
	return SelectSearchConfig{}, false
}
func SelectExpression(value expr.Expression) (*protocol.Expression, error) {
	raw, err := value.JSON(false)
	if err != nil || len(raw) == 0 {
		return nil, err
	}
	tree, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &tree, err
}

// SelectFilter preserves unspecified versus explicit boolean/expressions.
func SelectFilter(value any) (*bool, *protocol.Expression, error) {
	switch v := value.(type) {
	case nil:
		return nil, nil, nil
	case bool:
		return &v, nil, nil
	case option.Value[bool]:
		if v.IsNull() {
			return nil, nil, fmt.Errorf("selectbox: filterOption cannot be null")
		}
		if b, ok := v.Get(); ok {
			return &b, nil, nil
		}
		return nil, nil, nil
	case expr.Expression:
		tree, err := SelectExpression(v)
		return nil, tree, err
	default:
		return nil, nil, fmt.Errorf("selectbox: filterOption requires bool or expr.Expression")
	}
}
func EncodeSelectSearch(value any) (*protocol.SelectSearchSpec, error) {
	if !SelectSearchProvided(value) {
		return nil, nil
	}
	out := &protocol.SelectSearchSpec{}
	if v, ok := value.(option.Value[bool]); ok {
		if v.IsNull() {
			return nil, fmt.Errorf("config: Select showSearch cannot be null")
		}
		out.Enabled = v.Or(false)
		return out, nil
	}
	if v, ok := value.(bool); ok {
		out.Enabled = v
		return out, nil
	}
	v, ok := SelectSearchObject(value)
	if !ok {
		return nil, fmt.Errorf("selectbox: showSearch requires bool or SearchConfig")
	}
	out.Object, out.Enabled = true, true
	if v.SearchValue.IsNull() || v.AutoClearSearchValue.IsNull() {
		return nil, fmt.Errorf("selectbox: invalid null search option")
	}
	if n, ok := v.SearchValue.Get(); ok {
		out.SearchValue = &n
	}
	if n, ok := v.AutoClearSearchValue.Get(); ok {
		out.AutoClearSearchValue = &n
	}
	var err error
	out.FilterOption, out.FilterExpr, err = SelectFilter(v.FilterOption)
	if err != nil {
		return nil, err
	}
	out.FilterSort, err = SelectExpression(v.FilterSort)
	if err != nil {
		return nil, err
	}
	if v.OptionFilterProp != nil {
		out.OptionFilterProp = &protocol.SelectSearchProperties{Names: append([]string{}, v.OptionFilterProp...)}
	}
	out.SearchIcon, err = contents.Encode(v.SearchIcon)
	if err != nil {
		return nil, err
	}
	return out, nil
}
func DecodeSelectSearch(value *protocol.SelectSearchSpec) (any, error) {
	if value == nil {
		return nil, nil
	}
	if !value.Object {
		if value.SearchValue != nil || value.FilterOption != nil || value.FilterExpr != nil || value.FilterSort != nil || value.OptionFilterProp != nil || value.AutoClearSearchValue != nil || value.OnSearch != nil || value.SearchIcon != nil {
			return nil, fmt.Errorf("config: boolean search has object fields")
		}
		return option.Some(value.Enabled), nil
	}
	if !value.Enabled || value.FilterOption != nil && value.FilterExpr != nil {
		return nil, fmt.Errorf("config: invalid search object")
	}
	out := SelectSearchConfig{}
	if value.OnSearch != nil {
		raw, err := protocol.Marshal("Binding", value.OnSearch)
		if err != nil {
			return nil, err
		}
		out.OnSearch, err = event.ParseBinding[SelectSearchChange](raw)
		if err != nil {
			return nil, err
		}
	}
	if value.OptionFilterProp != nil {
		out.OptionFilterProp = append([]string{}, value.OptionFilterProp.Names...)
	}
	if value.SearchValue != nil {
		out.SearchValue = option.Some(*value.SearchValue)
	}
	if value.AutoClearSearchValue != nil {
		out.AutoClearSearchValue = option.Some(*value.AutoClearSearchValue)
	}
	if value.FilterOption != nil {
		out.FilterOption = *value.FilterOption
	}
	for _, p := range []struct {
		wire *protocol.Expression
		dest *expr.Expression
	}{{value.FilterExpr, nil}, {value.FilterSort, &out.FilterSort}} {
		if p.wire == nil {
			continue
		}
		raw, err := protocol.Marshal("Expression", p.wire)
		if err != nil {
			return nil, err
		}
		e, err := expr.Parse(raw, false)
		if err != nil {
			return nil, err
		}
		if p.dest == nil {
			out.FilterOption = e
		} else {
			*p.dest = e
		}
	}
	var err error
	out.SearchIcon, err = contents.Decode(value.SearchIcon)
	return out, err
}

// SelectSearchEvent resolves actions in the current render context. Provider
// construction snapshots the binding, while rendering supplies the real scope.
func SelectSearchEvent(ctx context.Context, value any) (*protocol.Binding, error) {
	v, ok := SelectSearchObject(value)
	if !ok {
		return nil, nil
	}
	if !v.OnSearch.IsSet() {
		return nil, nil
	}
	raw, err := v.OnSearch.JSON(ctx)
	if err != nil {
		return nil, err
	}
	b, err := protocol.Decode[protocol.Binding]("Binding", raw)
	return &b, err
}

// AttachSelectSearchEvent publishes only the binding into the newly established
// scope. Both declaration and resolved settings retain the same validated data.
func AttachSelectSearchEvent(ctx context.Context, value any) error {
	manager, err := From(ctx)
	if err != nil {
		return err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return err
	}
	record, ok := manager.records[id]
	if !ok {
		return fmt.Errorf("config: unknown search scope %s", id)
	}
	local := record.wire.Definition.Config.Select
	if local == nil || local.ShowSearch == nil {
		return nil
	}
	b, err := SelectSearchEvent(ctx, value)
	if err != nil {
		return err
	}
	search := *local.ShowSearch
	search.OnSearch = b
	declaration := *local
	declaration.ShowSearch = &search
	resolved := *record.settings.Select
	resolved.ShowSearch = &search
	record.wire.Definition.Config.Select = &declaration
	record.settings.Select = &resolved
	manager.records[id] = record
	return nil
}
