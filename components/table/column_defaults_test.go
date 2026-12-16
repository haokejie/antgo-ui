package table

import (
	"reflect"
	"testing"

	"github.com/haokejie/antgo-ui/option"
)

func TestSharedColumnDefaultsPreserveDeclaredValuesAndChildren(t *testing.T) {
	defaults := Column[struct{}]{
		Key: "unused", Width: 180, Align: "end", Hidden: true,
		MinWidth: option.Some(120.0), Children: []Column[struct{}]{{Key: "unused-child"}},
	}
	columns := []Column[struct{}]{{Key: "group", Children: []Column[struct{}]{
		{Key: "inherit", Width: 200, MinWidth: option.Some(0.0)},
		{Key: "local", NoDefaults: true},
	}}}
	fillColumns(columns, defaults)
	group := columns[0]
	if group.Key != "group" || group.Align != "end" || len(group.Children) != 2 {
		t.Fatalf("group = %#v", group)
	}
	inherited, local := group.Children[0], group.Children[1]
	if inherited.Key != "inherit" || !inherited.Hidden || inherited.Width != 200 || inherited.MinWidth.Or(-1) != 0 || inherited.Children != nil {
		t.Fatalf("inherited column = %#v", inherited)
	}
	if local.Key != "local" || local.Hidden || local.Align != "" || local.Width != nil || local.MinWidth.IsSet() {
		t.Fatalf("local column = %#v", local)
	}
}

func TestTableSortDirectionsUseEffectiveColumnDefaults(t *testing.T) {
	source := Props[summaryRecord]{
		SortDirections: []SortOrder{Descend, Ascend, NoSort},
		Column:         &Column[summaryRecord]{SortDirections: []SortOrder{Ascend}},
		Columns: []Column[summaryRecord]{{Key: "group", Children: []Column[summaryRecord]{
			{Key: "shared"},
			{Key: "local", SortDirections: []SortOrder{Descend}},
			{Key: "empty", SortDirections: []SortOrder{}},
			{Key: "table", NoDefaults: true},
		}}},
	}
	frozen := clone(source)
	source.SortDirections[0] = Ascend
	fillColumns(frozen.Columns, *frozen.Column)
	fillSortDirections(frozen.Columns, frozen.SortDirections)
	wire, err := columnsWire(frozen.Columns, "", map[string]Column[summaryRecord]{}, map[string]Column[summaryRecord]{})
	if err != nil {
		t.Fatal(err)
	}
	children := wire[0]["children"].([]map[string]any)
	expected := [][]SortOrder{{Ascend}, {Descend}, {}, {Descend, Ascend, NoSort}}
	for i, child := range children {
		directions, ok := child["sortDirections"].([]SortOrder)
		if !ok || !reflect.DeepEqual(directions, expected[i]) {
			t.Fatalf("column %d cycle: %#v", i, directions)
		}
	}
}
