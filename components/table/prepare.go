package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

var parts = []string{"root", "section", "title", "footer", "content", "header.wrapper", "header.row", "header.cell", "body.wrapper", "body.row", "body.cell", "pagination.root", "pagination.item"}

func cloneList[T any](v option.Value[[]T]) option.Value[[]T] {
	if values, ok := v.Get(); ok {
		return option.Some(slices.Clone(values))
	}
	return v
}

func clone[T any](p Props[T]) Props[T] {
	if p.filterError != nil {
		return p
	}
	if err := validateColumnFilters(p.Columns); err != nil {
		p.filterError = err
		return p
	}
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Columns = cloneColumns(p.Columns)
	p.SortDirections = slices.Clone(p.SortDirections)
	if p.Column != nil {
		column := cloneColumns([]Column[T]{*p.Column})[0]
		p.Column = &column
	}
	if p.LoadingConfig != nil {
		loading := *p.LoadingConfig
		loading.Attrs = maps.Clone(loading.Attrs)
		loading.Events = slices.Clone(loading.Events)
		loading.IndicatorAttrs = maps.Clone(loading.IndicatorAttrs)
		loading.IndicatorStyle = maps.Clone(loading.IndicatorStyle)
		loading.Style = maps.Clone(loading.Style)
		loading.ClassNames = maps.Clone(loading.ClassNames)
		loading.Styles = semantic.Clone(semantic.Slots{Styles: loading.Styles}).Styles
		p.LoadingConfig = &loading
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Locale = maps.Clone(p.Locale)
	p.ShowSorterTooltip = cloneSorterTooltip(p.ShowSorterTooltip)
	p.Sticky = cloneSticky(p.Sticky)
	if p.Scroll != nil {
		scroll := *p.Scroll
		p.Scroll = &scroll
	}
	if expansion, ok := p.Expandable.(expandableSource[T]); ok {
		p.Expandable = expansion.tableExpansionClone()
	}
	switch pg := p.Pagination.(type) {
	case PaginationConfig:
		p.Pagination = pg.clone()
	case *PaginationConfig:
		if pg != nil {
			snapshot := pg.clone()
			p.Pagination = &snapshot
		}
	}
	if selection, ok := p.RowSelection.(selectionSource); ok {
		p.RowSelection = selection.tableSelectionClone()
	}
	return p
}
func cloneColumns[T any](columns []Column[T]) []Column[T] {
	out := append([]Column[T]{}, columns...)
	for i := range out {
		switch path := out[i].DataIndex.(type) {
		case []string:
			out[i].DataIndex = slices.Clone(path)
		case []any:
			out[i].DataIndex = slices.Clone(path)
		}
		out[i].FilteredValue = cloneList(out[i].FilteredValue)
		out[i].DefaultFilteredValue = cloneList(out[i].DefaultFilteredValue)
		out[i].Children = cloneColumns(out[i].Children)
		out[i].Filters = cloneFilters(out[i].Filters)
		out[i].FilterDropdownProps = cloneFilterDropdownConfig(out[i].FilterDropdownProps)
		out[i].SortDirections = slices.Clone(out[i].SortDirections)
		out[i].Responsive = slices.Clone(out[i].Responsive)
		out[i].ShowSorterTooltip = cloneSorterTooltip(out[i].ShowSorterTooltip)
	}
	return out
}

// Root directions also apply to NoDefaults columns. Resolve them after
// the Column defaults so an explicit column cycle, including [], wins.
func fillSortDirections[T any](columns []Column[T], directions []SortOrder) {
	for i := range columns {
		c := &columns[i]
		if c.SortDirections == nil {
			c.SortDirections = slices.Clone(directions)
		}
		fillSortDirections(c.Children, directions)
	}
}

func fillColumns[T any](columns []Column[T], defaults Column[T]) {
	defaults.Key = ""
	defaults.Children = nil
	defaults.NoDefaults = false
	source := reflect.ValueOf(defaults)
	for i := range columns {
		col := &columns[i]
		fillColumns(col.Children, defaults)
		if col.NoDefaults {
			continue
		}
		destination := reflect.ValueOf(col).Elem()
		for field := range destination.NumField() {
			value := destination.Field(field)
			if value.IsZero() && !source.Field(field).IsZero() {
				value.Set(source.Field(field))
			}
		}
	}
}
func primitiveKey(v any) (json.RawMessage, error) {
	raw, e := json.Marshal(v)
	if e != nil {
		return nil, e
	}
	return canonicalKey(raw)
}
func canonicalKey(raw json.RawMessage) (json.RawMessage, error) {
	var n any
	if e := json.Unmarshal(raw, &n); e != nil {
		return nil, e
	}
	switch x := n.(type) {
	case string:
		return json.Marshal(x)
	case float64:
		if math.IsNaN(x) || math.IsInf(x, 0) || math.Abs(x) > 9007199254740991 {
			return nil, fmt.Errorf("table: row key must be a string or finite safe number")
		}
		if x == 0 {
			x = 0
		}
		return json.Marshal(x)
	default:
		return nil, fmt.Errorf("table: row key must be a string or number")
	}
}
func keyToken(raw json.RawMessage) string {
	var v any
	if e := json.Unmarshal(raw, &v); e != nil {
		panic(e)
	}
	switch x := v.(type) {
	case string:
		return "string\x00" + x
	case float64:
		if x == 0 {
			x = 0
		}
		n, _ := json.Marshal(x)
		return "number\x00" + string(n)
	}
	panic("table: invalid planned key")
}
func rowHash(raw json.RawMessage) string { return shortKey([]byte(keyToken(raw))) }
func rowKey[T any](p Props[T], record T, obj map[string]json.RawMessage, defaultField string) (json.RawMessage, error) {
	if defaultField == "" {
		defaultField = "key"
	}
	field := defaultField
	switch fn := p.RowKey.(type) {
	case nil:
	case string:
		if fn != "" {
			field = fn
		}
	case func(T) any:
		if fn == nil {
			return nil, fmt.Errorf("table: RowKey callback cannot be nil")
		}
		return primitiveKey(fn(record))
	default:
		return nil, fmt.Errorf("table: RowKey must be a field name or func(T) any")
	}
	part, ok := obj[field]
	if !ok {
		return nil, fmt.Errorf("table: missing row key field %q", field)
	}
	return canonicalKey(part)
}
func expression(v interface {
	JSON(bool) (json.RawMessage, error)
}) (any, error) {
	raw, e := v.JSON(false)
	if e != nil || raw == nil {
		return nil, e
	}
	var out any
	e = json.Unmarshal(raw, &out)
	return out, e
}
func semanticStates[T any](ctx context.Context, p Props[T], d semantic.Config) ([]protocol.SemanticState, error) {
	base, e := semanticstyles.TableSlots(semantic.Slots{ClassNames: d.ClassNames, Styles: d.Styles})
	if e != nil {
		return nil, e
	}
	local, e := semanticstyles.TableSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles})
	if e != nil {
		return nil, e
	}
	provider, own := semantic.Slots{}, semantic.Slots{}
	if d.Resolve.IsSet() {
		provider, e = semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: p})
		if e != nil {
			return nil, e
		}
	}
	if p.ResolveSemantic != nil {
		own = p.ResolveSemantic(semantic.Info{Props: p})
	}
	provider, e = semanticstyles.TableSlots(provider)
	if e != nil {
		return nil, e
	}
	own, e = semanticstyles.TableSlots(own)
	if e != nil {
		return nil, e
	}
	for _, s := range []semantic.Slots{base, provider, local, own} {
		if e = semanticstyles.ValidateSlots(s, parts...); e != nil {
			return nil, e
		}
	}
	st := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, local.ClassNames, own.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, d.Style)
		}
		layers = append(layers, local.Styles[part], own.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		st.Styles = append(st.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return []protocol.SemanticState{st}, semanticstyles.Validate([]protocol.SemanticState{st}, parts...)
}

type selectionSource interface {
	tableSelection(context.Context) (map[string]any, error)
	tableColumnTitle() content.Node
	tableRenderColumnTitle() func(context.Context, content.Node) (content.Node, error)
	tableSelectionClone() any
	tableSelectionItems() ([]selectionMenuItem, error)
}

func (s Selection[K]) tableColumnTitle() content.Node { return s.ColumnTitle }
func (s Selection[K]) tableRenderColumnTitle() func(context.Context, content.Node) (content.Node, error) {
	return s.RenderColumnTitle
}
func (s Selection[K]) tableSelection(ctx context.Context) (map[string]any, error) {
	if s.ColumnTitle.IsSet() && s.RenderColumnTitle != nil {
		return nil, fmt.Errorf("table: ColumnTitle and RenderColumnTitle are mutually exclusive")
	}
	if err := s.ColumnTitle.Validate(); err != nil {
		return nil, err
	}
	keys, controlled, binding, e := control.Resolve(control.WithoutField(ctx), s.SelectedRowKeys, s.DefaultSelectedRowKeys, s.Bind, []K{})
	if e != nil {
		return nil, e
	}
	if keys == nil {
		return nil, fmt.Errorf("table: selected keys cannot be null")
	}
	model, raw, e := codec.Encode(keys)
	if e != nil {
		return nil, e
	}
	var stored any
	if e = json.Unmarshal(raw, &stored); e != nil {
		return nil, e
	}
	if s.Type != "" && s.Type != CheckboxSelection && s.Type != RadioSelection {
		return nil, fmt.Errorf("table: invalid selection Type")
	}
	if s.CheckStrictly.IsNull() {
		return nil, fmt.Errorf("table: CheckStrictly cannot be null")
	}
	if s.Align != "" && s.Align != "left" && s.Align != "center" && s.Align != "right" {
		return nil, fmt.Errorf("table: invalid selection Align")
	}
	out := map[string]any{"keys": stored, "controlled": controlled, "codec": model, "preserveSelectedRowKeys": s.PreserveSelectedRowKeys, "hideSelectAll": s.HideSelectAll}
	if s.RenderColumnTitle != nil {
		out["renderColumnTitle"] = true
	}
	if s.ColumnTitle.IsSet() {
		out["columnTitleValue"] = nativeTitleValue(s.ColumnTitle)
	}
	if s.Type != "" {
		out["type"] = s.Type
	}
	if strict, ok := s.CheckStrictly.Get(); ok {
		out["checkStrictly"] = strict
	}
	if s.Align != "" {
		out["align"] = s.Align
	}
	if s.Disabled.IsSet() && s.GetCheckboxProps.IsSet() {
		return nil, fmt.Errorf("table: Disabled and GetCheckboxProps are exclusive")
	}
	if props, err := expression(s.GetCheckboxProps); err != nil {
		return nil, err
	} else if props != nil {
		out["getCheckboxProps"] = props
	}
	if s.TitleCheckboxProps != nil {
		attrs, err := nativeScalarAttrs("TitleCheckboxProps", s.TitleCheckboxProps, "checked", "defaultChecked", "className", "id", "type", "children", "key", "ref")
		if err != nil {
			return nil, err
		}
		out["titleCheckboxProps"] = attrs
	}
	menu, err := s.tableSelectionItems()
	if err != nil {
		return nil, err
	}
	if menu != nil {
		entries := []any{}
		for _, item := range menu {
			entry := map[string]any{"key": item.key, "action": string(item.action)}
			if item.action == "" {
				entry["source"] = "selection-menu-" + shortKey([]byte(item.key))
				b, err := item.binding(ctx)
				if err != nil {
					return nil, err
				}
				if b != nil {
					entry["onSelect"] = b
				}
			}
			entries = append(entries, entry)
		}
		out["selections"] = entries
	}
	for name, register := range map[string]func() (*protocol.Binding, error){
		"onSelect":         func() (*protocol.Binding, error) { return control.Event(ctx, s.OnSelect) },
		"onSelectAll":      func() (*protocol.Binding, error) { return control.Event(ctx, s.OnSelectAll) },
		"onSelectMultiple": func() (*protocol.Binding, error) { return control.Event(ctx, s.OnSelectMultiple) },
		"onSelectInvert":   func() (*protocol.Binding, error) { return control.Event(ctx, s.OnSelectInvert) },
		"onSelectNone":     func() (*protocol.Binding, error) { return control.Event(ctx, s.OnSelectNone) },
	} {
		binding, err := register()
		if err != nil {
			return nil, err
		}
		if binding != nil {
			out[name] = binding
		}
	}
	if s.ColumnWidth != nil {
		value, err := dimension(s.ColumnWidth, false)
		if err != nil {
			return nil, err
		}
		out["columnWidth"] = value
	}
	if s.Fixed != nil {
		value, err := fixed(s.Fixed)
		if err != nil {
			return nil, err
		}
		out["fixed"] = value
	}
	if binding != nil {
		out["binding"] = binding
	}
	if v, e := expression(s.Disabled); e != nil {
		return nil, e
	} else if v != nil {
		out["disabled"] = v
	}
	if b, e := control.Event(ctx, s.OnChange); e != nil {
		return nil, e
	} else if b != nil {
		out["onChange"] = b
	}
	return out, nil
}
func optional[T any](out map[string]any, name string, v option.Value[T]) {
	if v.IsNull() {
		out[name] = nil
	} else if v.IsSet() {
		out[name], _ = v.Get()
	}
}
func columnsWire[T any](columns []Column[T], parents string, flat map[string]Column[T], titles map[string]Column[T]) ([]map[string]any, error) {
	out := []map[string]any{}
	for i, c := range columns {
		pos := strconv.Itoa(i)
		if parents != "" {
			pos = parents + "-" + pos
		}
		id := c.Key
		if id == "" {
			switch p := c.DataIndex.(type) {
			case string:
				id = p
			case []string:
				id = strings.Join(p, ".")
			case []any:
				var names []string
				for _, part := range p {
					names = append(names, fmt.Sprint(part))
				}
				id = strings.Join(names, ".")
			case int:
				id = strconv.Itoa(p)
			}
			if id == "" {
				id = pos
			}
		}
		if _, ok := titles[id]; ok {
			return nil, fmt.Errorf("table: duplicate column key %q", id)
		}
		titles[id] = c
		v := map[string]any{"key": id, "title": "header-" + pos, "align": c.Align, "class": c.Class, "filterResetToDefaultFilteredValue": c.FilterResetToDefaultFilteredValue, "render": c.Render != nil, "hidden": c.Hidden, "rowScope": c.RowScope, "onCell": c.OnCell != nil, "onHeaderCell": c.OnHeaderCell != nil}
		titleValue := nativeTitleValue(c.Title)
		v["titleValue"] = titleValue
		if c.RowScope != "" && c.RowScope != "row" && c.RowScope != "rowgroup" {
			return nil, fmt.Errorf("table: invalid Column.RowScope")
		}
		for name, span := range map[string]option.Value[int]{"colSpan": c.ColSpan, "rowSpan": c.RowSpan} {
			value, err := declaredSpan("Column", span)
			if err != nil {
				return nil, err
			}
			if value != nil {
				v[name] = *value
			}
		}
		if c.Width != nil {
			value, err := dimension(c.Width, false)
			if err != nil {
				return nil, err
			}
			v["width"] = value
		}
		if c.MinWidth.IsNull() {
			return nil, fmt.Errorf("table: MinWidth cannot be null")
		}
		if width, ok := c.MinWidth.Get(); ok {
			if math.IsNaN(width) || math.IsInf(width, 0) || width < 0 {
				return nil, fmt.Errorf("table: MinWidth requires a nonnegative finite number")
			}
			v["minWidth"] = width
		}
		switch ellipsis := c.Ellipsis.(type) {
		case nil:
		case bool:
			v["ellipsis"] = ellipsis
		case EllipsisOptions:
			if ellipsis.ShowTitle.IsNull() {
				return nil, fmt.Errorf("table: Ellipsis.ShowTitle cannot be null")
			}
			v["ellipsis"] = map[string]bool{"showTitle": ellipsis.ShowTitle.Or(true)}
		default:
			return nil, fmt.Errorf("table: Ellipsis requires bool or EllipsisOptions")
		}
		if c.Responsive != nil {
			seen := map[string]bool{}
			for _, point := range c.Responsive {
				if !validBreakpoint(string(point)) || seen[string(point)] {
					return nil, fmt.Errorf("table: invalid or duplicate breakpoint %q", point)
				}
				seen[string(point)] = true
			}
			v["responsive"] = c.Responsive
		}
		if c.Fixed != nil {
			value, err := fixed(c.Fixed)
			if err != nil {
				return nil, err
			}
			v["fixed"] = value
		}
		if c.DataIndex != nil {
			v["dataIndex"] = c.DataIndex
		}
		if c.FilterMultiple.IsNull() {
			return nil, fmt.Errorf("table: FilterMultiple cannot be null")
		}
		if b, ok := c.FilterMultiple.Get(); ok {
			v["filterMultiple"] = b
		}
		optional(v, "sortOrder", c.SortOrder)
		optional(v, "defaultSortOrder", c.DefaultSortOrder)
		optional(v, "filteredValue", c.FilteredValue)
		optional(v, "defaultFilteredValue", c.DefaultFilteredValue)
		if n, ok := c.SortMultiple.Get(); ok {
			v["sortMultiple"] = n
		}
		if c.SortMultiple.IsNull() {
			return nil, fmt.Errorf("table: SortMultiple cannot be null")
		}
		if c.SortDirections != nil {
			v["sortDirections"] = c.SortDirections
		}
		if s, e := expression(c.Sorter); e != nil {
			return nil, e
		} else if s != nil {
			v["sorter"] = s
		}
		if f, e := expression(c.OnFilter); e != nil {
			return nil, e
		} else if f != nil {
			v["onFilter"] = f
		}
		if f, e := expression(c.ShouldCellUpdate); e != nil {
			return nil, e
		} else if f != nil {
			v["shouldCellUpdate"] = f
		}
		if e := filterColumnWire(c, v); e != nil {
			return nil, e
		}
		if c.Filters != nil {
			v["filters"] = c.Filters
		}
		if len(c.Children) > 0 {
			children, e := columnsWire(c.Children, pos, flat, titles)
			if e != nil {
				return nil, e
			}
			v["children"] = children
		} else {
			flat[id] = c
		}
		out = append(out, v)
	}
	return out, nil
}

func nativeTitleValue(node content.Node) any {
	switch node.Kind() {
	case "text":
		return node.TextValue()
	case "number":
		return node.NumberValue()
	case "bool":
		return node.BoolValue()
	case "", "null":
		return nil
	default:
		return true
	}
}
