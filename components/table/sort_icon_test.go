package table

import (
	"context"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
)

func TestSortIconStatesRetainTheirColumnAndInitialOrder(t *testing.T) {
	for _, tip := range []any{false, true, SorterTooltipOptions{Target: "sorter-icon"}} {
		calls := map[SortOrder]int{}
		sort := expr.Call("subtract", expr.Get(expr.Get(expr.Value(), expr.Literal("record1")), expr.Literal("amount")), expr.Get(expr.Get(expr.Value(), expr.Literal("record2")), expr.Literal("amount")))
		props := Props[summaryRecord]{ID: "custom-sort", Pagination: false, DataSource: []summaryRecord{{"b", 2, "one"}, {"a", 5, "two"}}, Columns: []Column[summaryRecord]{{Key: "amount", Title: content.Text("Amount"), DataIndex: "amount", Sorter: sort, DefaultSortOrder: option.Some(Descend), ShowSorterTooltip: tip,
			SortIcon: func(order SortOrder) content.Node {
				return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					role := ContentRole(ctx)
					if role.Owner != "custom-sort" || role.Part != "sort-icon" || role.ColumnKey != "amount" || role.SortOrder != order {
						t.Error(role)
					}
					calls[order]++
					_, err := io.WriteString(w, "icon-"+string(order))
					return err
				}))
			}}}}
		markup, _, err := renderSummaryTable(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		for _, order := range []SortOrder{NoSort, Ascend, Descend} {
			if calls[order] != 1 {
				t.Fatalf("unexpected callback counts %+v", calls)
			}
		}
		root, _, _ := strings.Cut(markup, `<template data-antgo-table-sources`)
		if !strings.Contains(root, `data-antgo-table-sort-order="descend">icon-descend`) || strings.Contains(root, "ant-table-column-sorter-up") || strings.Contains(root, "icon-ascend") {
			t.Error("unexpected initial icon", tip)
		}
	}
}
