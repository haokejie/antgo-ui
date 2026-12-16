package table

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"strings"
	"testing"
)

func TestShouldCellUpdatePreservesNestedAndDefaultColumnExpressions(t *testing.T) {
	field := func(name string) expr.Expression {
		return expr.Get(expr.Get(expr.Value(), expr.Literal(name)), expr.Literal("amount"))
	}
	props := Props[summaryRecord]{
		ID: "memo-table", DataSource: []summaryRecord{{Key: "a", Amount: 42}}, Pagination: false,
		Column: &Column[summaryRecord]{ShouldCellUpdate: expr.Literal(false)},
		Columns: []Column[summaryRecord]{{Key: "group", Title: content.Text("Group"), Children: []Column[summaryRecord]{
			{Key: "amount", DataIndex: "amount", ShouldCellUpdate: expr.Call("not", expr.Call("equal", field("record"), field("prevRecord")))},
			{Key: "key", DataIndex: "key"}, {Key: "plain", DataIndex: "kind", NoDefaults: true},
		}}},
	}
	body, _, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	cfg, _ := advancedTableConfig(t, body)
	children := cfg.Columns[0].Children
	if len(children) != 3 || children[0].ShouldCellUpdate == nil || children[0].ShouldCellUpdate.Op != "not" || children[1].ShouldCellUpdate == nil || children[1].ShouldCellUpdate.Op != "literal" || children[2].ShouldCellUpdate != nil {
		t.Fatalf("column expressions were lost: %+v", children)
	}
	props.Column.ShouldCellUpdate = expr.Values()
	if _, _, err = renderSummaryTable(t, New(props)); err == nil || !strings.Contains(err.Error(), "values") {
		t.Fatalf("invalid expression scope accepted: %v", err)
	}
}
