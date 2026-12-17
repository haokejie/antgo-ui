package table

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tablestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"strings"
)

type nativeRow struct {
	Key      json.RawMessage `json:"key"`
	Record   json.RawMessage `json:"record"`
	Children *[]nativeRow    `json:"children,omitempty"`
}
type nativeLeaf struct {
	Key   string
	Kind  string
	Width any
	Align string
}
type nativeHeader struct {
	Scrollbar        bool
	ColumnKey        string
	ColSpan, RowSpan int
	IsLeaf           bool
}
type nativeChoiceControl struct {
	Type      string
	Attrs     templ.Attributes
	ClassName string
	Style     map[string]any
}
type nativeSelectionRender struct {
	Checked bool
	Index   int
	Origin  nativeChoiceControl
}
type nativeChoice struct {
	Control *nativeChoiceControl

	Key                              json.RawMessage
	Checked, Indeterminate, Disabled bool
	AriaLabel                        string
}
type nativeSelection struct {
	RawKeys json.RawMessage
	Keys    []json.RawMessage
	Header  struct {
		Checked, Indeterminate, Disabled, Hidden bool
		Control                                  *nativeChoiceControl
		OriginControl                            *nativeChoiceControl
	}
	Rows []nativeChoice
}
type nativeSortState struct {
	Key       string
	SortOrder *string
}
type expandAllIcon struct {
	nativeIcon
	Expandable bool
}

type nativePlan struct {
	FlatRows  []nativeFlatRow
	Expansion struct {
		All              *expandAllIcon
		Type             any
		Keys             []json.RawMessage
		IndentSize       float64
		ExpandRowByClick bool
	}
	SortStates  []nativeSortState
	PageRows    []nativeRow
	LeafColumns []nativeLeaf
	HeaderRows  [][]nativeHeader
	Pagination  struct {
		Enabled                  bool
		Current, PageSize, Total float64
	}
	Selection       *nativeSelection
	FilterDropdowns []nativeFilterDropdown
}
type plannedCell struct {
	Row    json.RawMessage
	Column string
	Value  value.Value
	Text   string
}
type initialView struct {
	VirtualBody      bool
	Virtual          *nativeVirtual
	Presentation     nativePresentation
	State            json.RawMessage
	Plan             nativePlan
	Classes          []string
	StateKey         string
	Cells            []plannedCell
	SerializedLayout nativeLayout
	SorterTips       map[string]sorterTip
}
type sourceView struct {
	Name    string
	Content templ.Component
}
type headerView struct {
	PresentationPosition string
	Native               nativePresentedCell
	SortIconKey          string
	SortIcon             templ.Component
	Key, SortOrder       string
	Content, Filter      templ.Component
	Sortable             bool
	ShowUp, ShowDown     bool
	Sorter               templ.Component
	Position             string
}
type cellView struct {
	Native                  nativePresentedCell
	Column, Text            string
	Content                 templ.Component
	Selection, Expand, Nest bool
	Index                   int
	PaddingLeft             string
	Icon                    *nativeIcon
}
type rowView struct {
	Native                     nativePresentedRow
	Indent, Index, RenderIndex int
	Expanded, ExpandedMounted  bool
	Icon                       *nativeIcon
	Detail                     templ.Component
	IconContent                templ.Component
	DetailClass                string
	Key, Canonical             string
	Cells                      []cellView
}
type view struct {
	Components                                                               Components
	Virtual                                                                  *virtualView
	VirtualEnabled                                                           bool
	Spin                                                                     spin.Props
	ExpandRowByClick                                                         bool
	Presentation                                                             nativePresentation
	Summary                                                                  summaryView
	Layout                                                                   nativeLayout
	MeasureTitles                                                            []templ.Component
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, Caller, Classes, Size string
	Consumer, Bordered, RTL, ShowHeader, HasTitle, HasFooter                 bool
	State                                                                    protocol.SemanticState
	Attrs                                                                    templ.Attributes
	Headers                                                                  [][]headerView
	Rows                                                                     []rowView
	Leaves                                                                   []nativeLeaf
	Title, Footer, Empty, TopPagination, Pagination                          templ.Component
	Sources                                                                  []sourceView
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("table-static")
		}
		return e
	})
}
func shortKey(raw []byte) string { h := sha256.Sum256(raw); return hex.EncodeToString(h[:8]) }
func New[T any](props Props[T]) templ.Component {
	frozen := clone(props)
	rawData, freezeErr := json.Marshal(props.DataSource)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if freezeErr != nil {
			return freezeErr
		}
		ctx = templ.ClearChildren(ctx)
		p := clone(frozen)
		if p.filterError != nil {
			return p.filterError
		}
		if p.Column != nil {
			fillColumns(p.Columns, *p.Column)
			if err := validateColumnFilters(p.Columns); err != nil {
				return err
			}
		}
		if p.SortDirections != nil {
			fillSortDirections(p.Columns, p.SortDirections)
		}
		if e := json.Unmarshal(rawData, &p.DataSource); e != nil {
			return e
		}
		if e := render.Attributes(p.Attrs, "id", "class", "style", "lang"); e != nil {
			return e
		}
		if p.Size == "" {
			size, e := configuration.DeclaredSize(ctx)
			if e != nil {
				return e
			}
			p.Size = size
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("table: invalid Size")
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("table: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		theme, e := config.ScopeID(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "table", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "table", p.PrefixCls)
		if e != nil {
			return e
		}
		defaults := settings.Table
		if defaults == nil {
			defaults = &config.TableConfig{}
		}
		states, e := semanticStates(ctx, p, defaults.Config)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		consumer, e := configuration.TokenConsumer(ctx, "Table")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(tablestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), tablestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		flat, titles := map[string]Column[T]{}, map[string]Column[T]{}
		columns, e := columnsWire(p.Columns, "", flat, titles)
		if e != nil {
			return e
		}
		var expansion expandableSource[T]
		var expandable map[string]any
		childrenName := "children"
		if p.Expandable != nil {
			var ok bool
			expansion, ok = p.Expandable.(expandableSource[T])
			if !ok {
				return fmt.Errorf("table: Expandable must be Expandable[T,K] with the same record type")
			}
			if expansion.tableCustomExpansion() && p.renderer == nil {
				return fmt.Errorf("table: custom expanded class and icon require NewRenderer")
			}
			expandable, e = expansion.tableExpandable(control.WithoutField(ctx))
			if e != nil {
				return e
			}
			if name, ok := expandable["childrenColumnName"].(string); ok && name != "" {
				childrenName = name
			}
		}
		records := map[string]T{}
		rows, allRows, e := collectRows(p, records, defaults.RowKey, childrenName)
		if e != nil {
			return e
		}
		language := settings.Locale.Data()
		global, _ := language["global"].(map[string]any)
		sortable, _ := global["sortable"].(string)
		tableLocale, ok := language["Table"].(map[string]any)
		if !ok {
			return fmt.Errorf("table: missing Table locale")
		}
		tableLocale = maps.Clone(tableLocale)
		for key, text := range p.Locale {
			tableLocale[key] = text
		}
		if p.RowHoverable.IsNull() {
			return fmt.Errorf("table: RowHoverable cannot be null")
		}
		if p.Components.custom() && p.renderer == nil {
			return fmt.Errorf("table: Components requires NewRenderer")
		}
		for _, column := range p.Columns {
			if column.Responsive != nil && p.renderer == nil {
				return fmt.Errorf("table: responsive columns require NewRenderer")
			}
		}
		if e = filterColumnBindings(ctx, columns, titles, p.renderer != nil); e != nil {
			return e
		}
		wire := map[string]any{"rows": rows, "prefix": prefix, "columns": columns, "cells": []any{}, "callerClass": strings.TrimSpace(templ.Classes(defaults.Class, p.Class).String()), "rootClass": p.RootClass, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "rtl": settings.Direction == config.RTL, "bordered": p.Bordered, "size": p.Size, "showHeader": p.ShowHeader.Or(true), "loading": p.Loading, "virtual": p.Virtual, "semantics": states, "locale": tableLocale}
		wire["elementProps"] = protocol.TableElementProps{Body: []protocol.TableBodyProps{}, Header: []protocol.TableHeaderProps{}}
		if p.Components.custom() {
			wire["customStructure"] = true
		}
		if enabled, ok := p.RowHoverable.Get(); ok {
			wire["rowHoverable"] = enabled
		}
		if p.Virtual {
			token := map[string]any{}
			for _, name := range []string{"fontSize", "lineHeight", "lineWidth", "padding", "paddingXS", "paddingSM"} {
				value, ok := resolved.Token[name]
				if !ok {
					return fmt.Errorf("table: missing virtual token %s", name)
				}
				token[name] = value
			}
			wire["virtualToken"] = token
		}
		if expandable != nil {
			wire["expandable"] = expandable
		}
		customExpansion := (expansion != nil && expansion.tableCustomExpansion()) || p.Components.ExpandIcon != nil
		if customExpansion {
			wire["customExpansion"] = true
		}
		scroll := p.Scroll
		if scroll == nil {
			scroll = defaults.Scroll
		}
		if scroll != nil {
			value, e := configuration.EncodeTableScroll(scroll)
			if e != nil {
				return e
			}
			wire["scroll"] = value
		}
		sticky, err := encodeSticky(p.Sticky)
		if err != nil {
			return err
		}
		if sticky != nil {
			wire["sticky"] = sticky
		}
		if p.TableLayout.IsNull() {
			return fmt.Errorf("table: TableLayout cannot be null")
		}
		if layout, ok := p.TableLayout.Get(); ok {
			if layout != LayoutAuto && layout != LayoutFixed {
				return fmt.Errorf("table: invalid TableLayout")
			}
			wire["tableLayout"] = layout
		}
		var pg PaginationConfig
		var paging paginationLayout
		paginationEnabled := true
		switch v := p.Pagination.(type) {
		case nil:
		case bool:
			if v {
				return fmt.Errorf("table: Pagination true is not a configuration")
			}
			paginationEnabled = false
		case PaginationConfig:
			pg = v
		case *PaginationConfig:
			if v == nil {
				return fmt.Errorf("table: nil PaginationConfig")
			}
			pg = *v
		default:
			return fmt.Errorf("table: invalid Pagination configuration")
		}
		if paginationEnabled {
			current, controlled, binding, e := control.Resolve(control.WithoutField(ctx), pg.Current, pg.DefaultCurrent, pg.Bind, float64(1))
			if e != nil {
				return e
			}
			size, sizeControlled, sizeBinding, e := control.Resolve(control.WithoutField(ctx), pg.PageSize, pg.DefaultPageSize, pg.PageSizeBind, float64(10))
			if e != nil {
				return e
			}
			paging, e = pg.layout()
			if e != nil {
				return e
			}
			v := map[string]any{"current": current, "pageSize": size, "currentControlled": controlled, "pageSizeControlled": sizeControlled, "position": paging.position()}
			if binding != nil {
				v["currentBinding"] = binding
			}
			if sizeBinding != nil {
				v["pageSizeBinding"] = sizeBinding
			}
			if n, ok := pg.DefaultCurrent.Get(); ok {
				v["defaultCurrent"] = n
			}
			if n, ok := pg.DefaultPageSize.Get(); ok {
				v["defaultPageSize"] = n
			}
			if show, ok := pg.ShowSizeChanger.(bool); ok {
				v["showSizeChanger"] = show
			}
			if n, ok := pg.Total.Get(); ok {
				v["total"] = n
			}
			if pg.Total.IsNull() {
				return fmt.Errorf("table: Pagination.Total cannot be null")
			}
			if b, e := control.Event(ctx, pg.OnChange); e != nil {
				return e
			} else if b != nil {
				v["onChange"] = b
			}
			if b, e := control.Event(ctx, pg.OnShowSizeChange); e != nil {
				return e
			} else if b != nil {
				v["onShowSizeChange"] = b
			}
			wire["pagination"] = v
		}
		if p.RowSelection != nil {
			s, ok := p.RowSelection.(selectionSource)
			if !ok {
				return fmt.Errorf("table: RowSelection must be Selection[K] or RowSelection[T,K]")
			}
			typed, err := selectionContents[T](p.RowSelection)
			if err != nil {
				return err
			}
			if (s.tableRenderColumnTitle() != nil || typed != nil && typed.tableSelectionCell() != nil) && p.renderer == nil {
				return fmt.Errorf("table: selection Go render callbacks require NewRenderer")
			}
			v, e := s.tableSelection(ctx)
			if e != nil {
				return e
			}
			wire["selection"] = v
		}
		if b, e := control.Event(ctx, p.OnScroll); e != nil {
			return e
		} else if b != nil {
			wire["onScroll"] = b
		}
		if b, e := control.Event(ctx, p.OnChange); e != nil {
			return e
		} else if b != nil {
			wire["onChange"] = b
		}
		if p.renderer != nil {
			v, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = v
			if p.renderer.request != nil {
				raw, e := p.renderer.request.State.JSON()
				if e != nil {
					return e
				}
				var state any
				if e = json.Unmarshal(raw, &state); e != nil {
					return e
				}
				wire["renderState"] = state
				rawContext, e := p.renderer.request.RenderContext.JSON()
				if e != nil {
					return e
				}
				viewContext, e := protocol.Decode[protocol.TableRenderContext]("TableRenderContext", rawContext)
				if e != nil {
					return e
				}
				selection, hasSelection := wire["selection"].(map[string]any)
				custom := hasSelection && (selection["renderCell"] == true || selection["renderColumnTitle"] == true)
				if (len(viewContext.SelectedKeys) != 0) != custom {
					return fmt.Errorf("table: renderer selectedKeys presence differs from selection content declaration")
				}
				if len(viewContext.SelectedKeys) != 0 {
					descriptor, ok := selection["codec"].(protocol.Codec)
					if !ok {
						return fmt.Errorf("table: missing selection codec for renderer context")
					}
					if err := codec.Validate(descriptor, viewContext.SelectedKeys); err != nil {
						return fmt.Errorf("table: renderer selectedKeys: %w", err)
					}
				}
				wire["renderContext"] = viewContext
			}
		}
		var initial initialView
		if e = run(ctx, "prepare", map[string]any{"config": wire, "prefix": prefix}, &initial); e != nil {
			return e
		}
		if selection, ok := wire["selection"].(map[string]any); ok {
			for _, leaf := range initial.Plan.LeafColumns {
				if leaf.Kind == "selection" {
					selection["columnKey"] = leaf.Key
				}
			}
		}
		selectionTitle, customSelectionTitle, err := prepareSelectionTitle(ctx, p, id, wire, &initial)
		if err != nil {
			return err
		}
		sem := states[0]
		sources := []sourceView{}
		capture := func(name string, role Role, component templ.Component) (templ.Component, error) {
			var b bytes.Buffer
			if component != nil {
				contentCtx := context.WithValue(control.WithoutField(ctx), roleKey{}, role)
				if role.PhysicalOwner != "" {
					contentCtx = render.WithIDNamespace(contentCtx, role.PhysicalOwner)
				}
				if e := component.Render(contentCtx, &b); e != nil {
					return nil, e
				}
			}
			body := templ.Raw(b.String())
			sources = append(sources, sourceView{name, body})
			return body, nil
		}
		titleNodes := map[string]templ.Component{}
		var captureHeaders func([]map[string]any) error
		captureHeaders = func(cols []map[string]any) error {
			for _, column := range cols {
				k := column["key"].(string)
				visible := false
				for _, row := range initial.Presentation.Header {
					for _, cell := range row.Cells {
						if cell.ColumnKey == k && cell.Visible {
							visible = true
						}
					}
				}
				if visible {
					role := Role{Owner: id, ColumnKey: k, Part: "header"}
					for _, row := range initial.Presentation.Header {
						for _, cell := range row.Cells {
							if cell.ColumnKey == k && cell.Visible {
								role.RowIndex, role.CellIndex, role.PhysicalOwner = row.Index, cell.ColumnIndex, fmt.Sprintf("%s-header-%d-cell-%s", id, row.Index, shortKey([]byte(k)))
							}
						}
					}
					node, e := capture(column["title"].(string), role, contents.Render(titles[k].Title, nil))
					if e != nil {
						return e
					}
					titleNodes[k] = node
				}
				if sub, ok := column["children"].([]map[string]any); ok {
					if e = captureHeaders(sub); e != nil {
						return e
					}
				}
			}
			return nil
		}
		isVirtual := initial.VirtualBody
		checkboxNodes := map[string]templ.Component{}
		var prepareChoices func() error
		if initial.Plan.Selection != nil {
			selection := initial.Plan.Selection
			if p.ShowHeader.Or(true) {
				role, err := selectionHeaderRole(id, initial.Plan)
				if err != nil {
					return err
				}
				if customSelectionTitle {
					body, err := capture("selection-title", role, contents.Render(selectionTitle, nil))
					if err != nil {
						return err
					}
					checkboxNodes["header"] = body
				} else if !selection.Header.Hidden {
					var headerChoice templ.Component
					if selection.Header.Control != nil {
						headerChoice = choiceNode(id+"-select-all", nativeChoice{Checked: selection.Header.Checked, Disabled: selection.Header.Disabled, Indeterminate: selection.Header.Indeterminate, Control: selection.Header.Control}, "checkbox")
					}
					headerChoice, err = selectionHeader(id, prefix, p.RootClass, p.PopupContainer, tableLocale, headerChoice, p.RowSelection.(selectionSource), true)
					if err != nil {
						return err
					}
					body, err := capture("selection-header", role, headerChoice)
					if err != nil {
						return err
					}
					checkboxNodes["header"] = body
				}
			}
			prepareChoices = func() error {
				choiceRows := allRows
				customSelectionCell := false
				if declaration, ok := wire["selection"].(map[string]any); ok {
					customSelectionCell = declaration["renderCell"] == true
				}
				typ := "checkbox"
				if selectionConfig, ok := wire["selection"].(map[string]any); ok && selectionConfig["type"] == RadioSelection {
					typ = "radio"
				}
				if isVirtual {
					visible := map[string]bool{}
					for _, row := range append(append([]nativeVirtualRow{}, initial.Virtual.Rows...), initial.Virtual.ExtraRows...) {
						for _, cell := range row.Cells {
							if cell.Kind == "selection" && cell.ContentRequired {
								visible[keyToken(row.Key)] = true
							}
						}
					}
					choiceRows = []nativeRow{}
					for _, row := range allRows {
						if visible[keyToken(row.Key)] {
							choiceRows = append(choiceRows, row)
						}
					}
					if !customSelectionCell {
						if _, err := capture("selection-origin", Role{Owner: id, Part: "selection-origin"}, choiceNode(id+"-selection-origin", nativeChoice{}, typ)); err != nil {
							return err
						}
					}
				}
				if customSelectionCell {
					choiceRows = []nativeRow{}
				}
				choices := map[string]nativeChoice{}
				for _, choice := range selection.Rows {
					choices[keyToken(choice.Key)] = choice
				}
				for _, row := range choiceRows {
					choice, available := choices[keyToken(row.Key)]
					if isVirtual && !available {
						return fmt.Errorf("table: missing current virtual selection control")
					}
					name := "selection-" + rowHash(row.Key)
					body, err := capture(name, Role{Owner: id, RowKey: string(row.Key), Part: "selection"}, choiceNode(id+"-"+name, choice, typ))
					if err != nil {
						return err
					}
					checkboxNodes[keyToken(row.Key)] = body
				}
				return nil
			}
		}
		var declarations *preparedElementProps
		if isVirtual {
			properties, err := prepareVirtualProperties(ctx, p, id, initial, flat, records, checkboxNodes)
			if err != nil {
				return err
			}
			declarations = properties.prepared
			wire["elementProps"] = &declarations.wire
			var projected struct {
				Virtual nativeVirtual
				Cells   []plannedCell
				Choices []nativeChoice
			}
			if err = runResolved(ctx, "prepareVirtual", map[string]any{"config": wire, "prefix": prefix, "state": initial.State}, properties.resolve, &projected); err != nil {
				return err
			}
			initial.Virtual, initial.Cells = &projected.Virtual, projected.Cells
			if initial.Plan.Selection != nil {
				initial.Plan.Selection.Rows = projected.Choices
			}
			if err = properties.bind(ctx, projected.Virtual); err != nil {
				return err
			}
			wire["virtualFrame"] = projected.Virtual.RenderContext
		} else {
			declarations, e = prepareElementProps(ctx, p, id, initial, flat, records, checkboxNodes)
			if e != nil {
				return e
			}
			wire["elementProps"] = &declarations.wire
		}
		if e = run(ctx, "preparePresentation", map[string]any{"config": wire, "prefix": prefix, "state": initial.State}, &initial.Presentation); e != nil {
			return e
		}
		if e = declarations.bindVisible(ctx, initial.Presentation); e != nil {
			return e
		}
		if prepareChoices != nil {
			if err := prepareChoices(); err != nil {
				return err
			}
		}
		if e = captureHeaders(columns); e != nil {
			return e
		}
		var bodyRows []rowView
		var cellSources, expandedSources []map[string]any
		var virtualBody *virtualView
		if isVirtual {
			body, cells, expanded, err := prepareVirtualRows(ctx, p, id, *initial.Virtual, initial, flat, records, checkboxNodes, capture, expansion)
			if err != nil {
				return err
			}
			virtualBody, cellSources, expandedSources = &body, cells, expanded
		} else {
			bodyRows, cellSources, expandedSources, e = prepareRows(ctx, p, id, initial, flat, records, checkboxNodes, capture, expansion)
			if e != nil {
				return e
			}
		}
		if len(expandedSources) > 0 {
			wire["expanded"] = expandedSources
		}
		headers := [][]headerView{}
		for headerIndex, line := range initial.Presentation.Header {
			r := []headerView{}
			for headerCellIndex, native := range line.Cells {
				v := headerView{PresentationPosition: fmt.Sprintf("header-%d-cell-%d", headerIndex, native.ColumnIndex), Native: native, Key: native.ColumnKey, Content: titleNodes[native.ColumnKey], Position: fmt.Sprintf("%d-%d", headerIndex, headerCellIndex)}
				if col, ok := titles[native.ColumnKey]; ok {
					v.Sortable = col.Sorter.IsSet()
					tip := initial.SorterTips[native.ColumnKey]
					v.ShowUp, v.ShowDown = tip.Up, tip.Down
					for _, sort := range initial.Plan.SortStates {
						if sort.Key == native.ColumnKey && sort.SortOrder != nil {
							v.SortOrder = *sort.SortOrder
						}
					}
					if v.Sortable && p.ShowHeader.Or(true) && native.Visible {
						if sortable != "" {
							if v.Native.Attrs == nil {
								v.Native.Attrs = templ.Attributes{}
							}
							v.Native.Attrs["aria-description"] = sortable
						}
						if col.SortIcon != nil {
							v.SortIconKey = "sort-icon-" + shortKey([]byte(v.Key))
							for _, order := range []SortOrder{NoSort, Ascend, Descend} {
								name := v.SortIconKey + "-" + string(order)
								role := Role{Owner: id, ColumnKey: v.Key, Part: "sort-icon", SortOrder: order, PhysicalOwner: id + "-" + name, CellIndex: native.ColumnIndex, RowIndex: headerIndex}
								node := col.SortIcon(order)
								icon := sortIconState(string(order), contents.Render(node, nil))
								var finish func()
								if string(order) != v.SortOrder {
									finish = scope.DeferStyles()
								}
								content, err := capture(name, role, icon)
								if finish != nil {
									finish()
								}
								if err != nil {
									return err
								}
								if string(order) == v.SortOrder {
									v.SortIcon = content
								}
							}
						}
						declared := col.ShowSorterTooltip
						if declared == nil {
							declared = p.ShowSorterTooltip
						}
						v.Sorter, e = prepareSorter(id, prefix, p.PopupContainer, v, tip, declared)
						if e != nil {
							return e
						}
					}
					if p.ShowHeader.Or(true) && native.Visible {
						filter, e := columnFilter(ctx, id, prefix, native.ColumnKey, p.RootClass, p.PopupContainer, col, initial.Plan.FilterDropdowns)
						if e != nil {
							return e
						}
						if filter != nil {
							filter, e = capture("filter-"+shortKey([]byte(native.ColumnKey)), Role{Owner: id, ColumnKey: native.ColumnKey, Part: "filter"}, filter)
							if e != nil {
								return e
							}
							v.Filter = filter
						}
					}
				}
				for _, leaf := range initial.Plan.LeafColumns {
					if leaf.Key == native.ColumnKey && leaf.Kind == "expand" {
						if expansion != nil {
							titleBody, e := prepareExpandTitle(ctx, id, p.Components, expansion, initial.Plan.Expansion.All)
							if e != nil {
								return e
							}
							title, e := capture("expand-title", Role{Owner: id, Part: "expand-title"}, titleBody)
							if e != nil {
								return e
							}
							v.Content = title
						}
					}
					if leaf.Key == native.ColumnKey && leaf.Kind == "selection" {
						v.Content = checkboxNodes["header"]
						if initial.Plan.Selection != nil && initial.Plan.Selection.Header.Hidden && !customSelectionTitle {
							v.Content = templ.NopComponent
						}
					}
				}
				r = append(r, v)
			}
			headers = append(headers, r)
		}
		prepared := []T{}
		for _, row := range initial.Plan.PageRows {
			var record T
			if e = json.Unmarshal(row.Record, &record); e != nil {
				return e
			}
			prepared = append(prepared, record)
		}
		var summary summaryView
		if p.Summary != nil {
			role := Role{Owner: id, Part: "summary"}
			declared, err := p.Summary(context.WithValue(control.WithoutField(ctx), roleKey{}, role), append([]T{}, prepared...))
			if err != nil {
				return err
			}
			var metadata *protocol.TableSummary
			summary, metadata, err = prepareSummary(ctx, id, prefix, declared, wire, initial.State, initial.Plan.LeafColumns, capture)
			if err != nil {
				return err
			}
			wire["summary"] = metadata
		}
		var title, footer templ.Component = templ.NopComponent, templ.NopComponent
		if p.Title != nil {
			node, e := p.Title(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Part: "title"}), prepared)
			if e != nil {
				return e
			}
			title, e = capture("title", Role{Owner: id, Part: "title"}, contents.Render(node, nil))
			if e != nil {
				return e
			}
		}
		if p.Footer != nil {
			node, e := p.Footer(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Part: "footer"}), prepared)
			if e != nil {
				return e
			}
			footer, e = capture("footer", Role{Owner: id, Part: "footer"}, contents.Render(node, nil))
			if e != nil {
				return e
			}
		}
		emptyNode := p.EmptyText
		if text, explicit := p.Locale["emptyText"]; !emptyNode.IsSet() && explicit {
			emptyNode = content.Text(text)
		}
		emptyNode, e = configuration.EmptyContent(ctx, "Table", emptyNode)
		if e != nil {
			return e
		}
		if !emptyNode.IsSet() {
			emptyNode = content.View(empty.New(empty.Props{Image: empty.PresentedImageSimple()}))
		}
		emptyBody, e := capture("empty", Role{Owner: id, Part: "empty"}, contents.Render(emptyNode, nil))
		if e != nil {
			return e
		}
		var topPager, bottomPager templ.Component = templ.NopComponent, templ.NopComponent
		if q := initial.Plan.Pagination; q.Enabled && (q.Total > 0 || len(p.DataSource) > 0) {
			renderPager := func(name, align string) (templ.Component, error) {
				if align == "" {
					return templ.NopComponent, nil
				}
				return capture(name, Role{Owner: id, Part: "pagination"}, pagination.New(pagination.Props{
					ID: id + "-" + name, Current: option.Some(q.Current), PageSize: option.Some(q.PageSize), Total: q.Total,
					Class:           prefix + "-pagination " + prefix + "-pagination-" + align,
					ShowSizeChanger: pg.ShowSizeChanger, Components: pg.Components, PageSizeOptions: pg.PageSizeOptions, HideOnSinglePage: pg.HideOnSinglePage,
				}))
			}
			topPager, e = renderPager("pagination-top", paging.top)
			if e != nil {
				return e
			}
			bottomPager, e = renderPager("pagination", paging.bottom)
			if e != nil {
				return e
			}
		}
		wire["cells"] = cellSources
		raw, e := protocol.Marshal("TableConfig", wire)
		if e != nil {
			return e
		}
		semanticCSS, e := semanticstyles.OwnedCSSPriority(id, states, 8)
		if e != nil {
			return e
		}
		if p.Attrs == nil {
			p.Attrs = templ.Attributes{}
		}
		if consumer {
			p.Attrs["data-antgo-token-consumer"] = "Table"
		}
		nativeCSS := geometryCSS(id, initial.SerializedLayout) + summaryGeometryCSS(id, summary.Native) + presentationCSS(id, initial.Presentation)
		if customExpansion {
			anchor := "[id=\"" + semanticstyles.Quote(id) + "\"] [data-antgo-table-custom-expand]"
			if e = scope.RegisterStyle(semanticstyles.ID(id+"-expansion"), id, anchor+"::before,"+anchor+"::after{display:none}"); e != nil {
				return e
			}
		}
		if isVirtual {
			nativeCSS += virtualCSS(id, *initial.Virtual)
		}
		for _, row := range initial.Plan.FlatRows {
			if isVirtual {
				break
			}
			if row.PaddingLeft != "" {
				nativeCSS += "[id=\"" + semanticstyles.Quote(id) + "\"] [data-antgo-table-indent-row=\"" + rowHash(row.Key) + "\"]{padding-left:" + row.PaddingLeft + ";}"
			}
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id+"-layout"), id, nativeCSS); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, semanticCSS); e != nil {
			return e
		}
		scope.Require("table")
		measureTitles := []templ.Component{}
		if initial.SerializedLayout.MeasureColumnWidth && !isVirtual {
			for _, column := range initial.Plan.LeafColumns {
				var node content.Node
				if col, ok := flat[column.Key]; ok {
					node = col.Title
				} else if column.Kind == "expand" && expansion != nil {
					node = expansion.tableExpandTitle()
				}
				if !node.IsSet() {
					measureTitles = append(measureTitles, templ.Raw("\u00a0"))
					continue
				}
				body, e := capture("measure-"+shortKey([]byte(column.Key)), Role{Owner: id, ColumnKey: column.Key, Part: "measure"}, contents.Render(node, nil))
				if e != nil {
					return e
				}
				measureTitles = append(measureTitles, body)
			}
		}
		v := view{Virtual: virtualBody, VirtualEnabled: p.Virtual, ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(raw), Caller: templ.Classes(defaults.Class, p.Class, p.RootClass, sem.ClassNames["root"]).String(), Classes: strings.Join(initial.Classes, " "), State: sem, Attrs: p.Attrs, Headers: headers, Rows: bodyRows, Leaves: initial.Plan.LeafColumns, Title: title, Footer: footer, Empty: emptyBody, TopPagination: topPager, Pagination: bottomPager, Sources: sources, MeasureTitles: measureTitles, Layout: initial.SerializedLayout, Consumer: consumer, Size: string(p.Size), Bordered: p.Bordered, RTL: settings.Direction == config.RTL, ShowHeader: p.ShowHeader.Or(true), HasTitle: p.Title != nil, HasFooter: p.Footer != nil, Summary: summary, Presentation: initial.Presentation}
		v.Components = p.Components
		v.Spin = spin.Props{Spinning: option.Some(p.Loading)}
		if p.LoadingConfig != nil {
			v.Spin = *p.LoadingConfig
		}
		v.Spin.HasChildren = option.Some(true)
		v.ExpandRowByClick = initial.Plan.Expansion.ExpandRowByClick
		return template(v).Render(ctx, w)
	})
}
