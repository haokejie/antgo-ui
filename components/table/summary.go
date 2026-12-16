package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strconv"
)

type SummaryPosition string

const (
	SummaryTop    SummaryPosition = "top"
	SummaryBottom SummaryPosition = "bottom"
)

// Summary describes real tfoot content. Fixed accepts nil, bool, SummaryTop or
// SummaryBottom. Without a fixed header or Sticky, fixed content remains in the body table.
type Summary struct {
	Fixed any
	Rows  []SummaryRow
}

type nativeSummaryCell struct {
	ClassName, Style, Align string
	ColSpan                 int
	RowSpan                 *int
	Visible                 bool
}
type nativeSummaryRow struct{ Cells []nativeSummaryCell }
type nativeSummary struct {
	Placement, TfootClass, HolderClass, HolderStyle, TableStyle string
	ColGroup                                                    []nativeColPlan
	Rows                                                        []nativeSummaryRow
}
type summaryCellView struct {
	Native   nativeSummaryCell
	Content  templ.Component
	Position string
}
type summaryRowView struct {
	ID, Class string
	Attrs     templ.Attributes
	Cells     []summaryCellView
}
type summaryView struct {
	Native nativeSummary
	Rows   []summaryRowView
}

func (c summaryCellView) attrs() templ.Attributes {
	a := templ.Attributes{}
	if c.Native.ColSpan != 1 {
		a["colspan"] = strconv.Itoa(c.Native.ColSpan)
	}
	if c.Native.RowSpan != nil && *c.Native.RowSpan != 1 {
		a["rowspan"] = strconv.Itoa(*c.Native.RowSpan)
	}
	return a
}

func cloneSummary(s Summary) Summary {
	s.Rows = slices.Clone(s.Rows)
	for i := range s.Rows {
		s.Rows[i].Style = maps.Clone(s.Rows[i].Style)
		s.Rows[i].Attrs = maps.Clone(s.Rows[i].Attrs)
		s.Rows[i].Cells = slices.Clone(s.Rows[i].Cells)
	}
	return s
}

func declaredSpan(name string, v option.Value[int]) (*float64, error) {
	if v.IsNull() {
		return nil, fmt.Errorf("table: %s span cannot be null", name)
	}
	if n, ok := v.Get(); ok {
		if n < 0 || uint64(n) > 9007199254740991 {
			return nil, fmt.Errorf("table: %s span requires a nonnegative safe integer", name)
		}
		f := float64(n)
		return &f, nil
	}
	return nil, nil
}

func prepareSummary(ctx context.Context, id, prefix string, s Summary, config map[string]any, state json.RawMessage, leaves []nativeLeaf, capture captureContent) (summaryView, *protocol.TableSummary, error) {
	s = cloneSummary(s)
	wire := &protocol.TableSummary{Rows: make([]protocol.TableSummaryRow, len(s.Rows))}
	if s.Fixed != nil {
		var fixed any
		switch v := s.Fixed.(type) {
		case bool:
			fixed = v
		case SummaryPosition:
			fixed = string(v)
		case string:
			fixed = v
		default:
			return summaryView{}, nil, fmt.Errorf("table: Summary.Fixed requires bool, top or bottom")
		}
		if v, ok := fixed.(string); ok && v != "top" && v != "bottom" {
			return summaryView{}, nil, fmt.Errorf("table: invalid Summary.Fixed")
		}
		raw, err := json.Marshal(fixed)
		if err != nil {
			return summaryView{}, nil, err
		}
		wire.Fixed = raw
	}
	seen := map[string]bool{}
	for rowIndex, row := range s.Rows {
		attrs, err := nativeScalarAttrs("Summary.Row", row.Attrs, "id")
		if err != nil {
			return summaryView{}, nil, err
		}
		s.Rows[rowIndex].Attrs = attrs
		identity := "index:" + strconv.Itoa(rowIndex)
		if row.Key.IsSet() {
			identity = "key:" + row.Key.Canonical()
		}
		if seen[identity] {
			return summaryView{}, nil, fmt.Errorf("table: duplicate Summary row key")
		}
		seen[identity] = true
		rowID := id + "-summary-row-" + shortKey([]byte(identity))
		raw, err := json.Marshal(attrs)
		if err != nil {
			return summaryView{}, nil, err
		}
		fields := map[string]json.RawMessage{}
		if err = json.Unmarshal(raw, &fields); err != nil {
			return summaryView{}, nil, err
		}
		out := protocol.TableSummaryRow{Id: rowID, ClassName: row.Class, Attrs: fields, Cells: make([]protocol.TableSummaryCell, len(row.Cells))}
		if row.Style != nil {
			if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": row.Style}}, "root"); err != nil {
				return summaryView{}, nil, err
			}
			style := semanticstyles.OrderedStyle("root", row.Style)
			out.Style = &style
		}
		for cellIndex, cell := range row.Cells {
			if cell.Index < 0 || uint64(cell.Index) > 9007199254740991 {
				return summaryView{}, nil, fmt.Errorf("table: Summary.Cell Index requires a nonnegative safe integer")
			}
			if cell.Align != "" && cell.Align != "left" && cell.Align != "right" && cell.Align != "center" {
				return summaryView{}, nil, fmt.Errorf("table: invalid Summary.Cell Align")
			}
			span, err := declaredSpan("Summary", cell.ColSpan)
			if err != nil {
				return summaryView{}, nil, err
			}
			rowSpan, err := declaredSpan("Summary", cell.RowSpan)
			if err != nil {
				return summaryView{}, nil, err
			}
			if err = cell.Content.Validate(); err != nil {
				return summaryView{}, nil, err
			}
			source := "summary-" + shortKey([]byte(identity)) + "-" + strconv.Itoa(cellIndex)
			out.Cells[cellIndex] = protocol.TableSummaryCell{Index: float64(cell.Index), ColSpan: span, RowSpan: rowSpan, ClassName: cell.Class, Source: source}
			if cell.Align != "" {
				align := cell.Align
				out.Cells[cellIndex].Align = &align
			}
		}
		wire.Rows[rowIndex] = out
	}
	var plan nativeSummary
	if err := run(ctx, "prepareSummary", map[string]any{"config": config, "prefix": prefix, "state": state, "summary": wire}, &plan); err != nil {
		return summaryView{}, nil, err
	}
	view := summaryView{Native: plan, Rows: []summaryRowView{}}
	if plan.Placement == "none" {
		return view, wire, nil
	}
	if plan.Placement != "body" && plan.Placement != "top" && plan.Placement != "bottom" {
		return summaryView{}, nil, fmt.Errorf("table: invalid native Summary placement")
	}
	if len(plan.Rows) != len(s.Rows) {
		return summaryView{}, nil, fmt.Errorf("table: native Summary row count differs")
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return summaryView{}, nil, err
	}
	for rowIndex, row := range s.Rows {
		out := &wire.Rows[rowIndex]
		if err = scope.ClaimID(out.Id); err != nil {
			return summaryView{}, nil, err
		}
		role := Role{Owner: id, PhysicalOwner: out.Id, Part: "summary-row", RowIndex: rowIndex}
		out.OnClick, err = control.Event(context.WithValue(control.WithoutField(ctx), roleKey{}, role), row.OnClick)
		if err != nil {
			return summaryView{}, nil, err
		}
		if out.Style != nil {
			css, err := semanticstyles.CSS(out.Id, []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{*out.Style}}})
			if err != nil {
				return summaryView{}, nil, err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(out.Id), out.Id, css); err != nil {
				return summaryView{}, nil, err
			}
		}
		rv := summaryRowView{ID: out.Id, Class: out.ClassName, Attrs: row.Attrs, Cells: []summaryCellView{}}
		if len(plan.Rows[rowIndex].Cells) != len(row.Cells) {
			return summaryView{}, nil, fmt.Errorf("table: native Summary cell count differs")
		}
		for cellIndex, cell := range row.Cells {
			native := plan.Rows[rowIndex].Cells[cellIndex]
			if !native.Visible {
				continue
			}
			owner := out.Id + "-cell-" + strconv.Itoa(cellIndex)
			columnKey := ""
			if cell.Index < len(leaves) {
				columnKey = leaves[cell.Index].Key
			}
			role := Role{Owner: id, PhysicalOwner: owner, Part: "summary-cell", RowIndex: rowIndex, CellIndex: cellIndex, ColumnKey: columnKey}
			body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				return contents.Render(cell.Content, nil).Render(render.WithIDNamespace(ctx, owner), w)
			})
			node, err := capture(out.Cells[cellIndex].Source, role, body)
			if err != nil {
				return summaryView{}, nil, err
			}
			rv.Cells = append(rv.Cells, summaryCellView{Native: native, Content: node, Position: fmt.Sprintf("%d-%d", rowIndex, cellIndex)})
		}
		view.Rows = append(view.Rows, rv)
	}
	return view, wire, nil
}

type SummaryRow struct {
	Key     key.Value
	Class   string
	Style   semantic.Style
	Attrs   templ.Attributes
	OnClick event.Binding[event.DOMEvent]
	Cells   []SummaryCell
}

// Index addresses the final flattened columns, including selection and expand
// columns. Span zero is present and follows the native Cell omission rule.
type SummaryCell struct {
	Index            int
	ColSpan, RowSpan option.Value[int]
	Align, Class     string
	Content          content.Node
}
