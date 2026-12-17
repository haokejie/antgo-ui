package table

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"math"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func filterWireForTest(t *testing.T, column Column[summaryRecord]) (map[string]any, error) {
	t.Helper()
	columns, err := columnsWire([]Column[summaryRecord]{column}, "", map[string]Column[summaryRecord]{}, map[string]Column[summaryRecord]{})
	if err != nil {
		return nil, err
	}
	return columns[0], nil
}

func TestFilterWirePreservesEmptyAndCustomPresence(t *testing.T) {
	base := Column[summaryRecord]{Key: "kind"}
	wire, err := filterWireForTest(t, base)
	if err != nil {
		t.Fatal(err)
	}
	if _, exists := wire["filters"]; exists {
		t.Fatal("omitted Filters became a declared empty list")
	}
	base.Filters = []Filter{}
	base.Filtered, base.FilterOnClose = option.Some(false), option.Some(false)
	base.FilterMode, base.FilterSearch = FilterTree, expr.Get(expr.Value(), expr.Literal("input"))
	base.FilterDropdown = content.View(templ.NopComponent)
	base.FilterIcon = content.Bool(true)
	wire, err = filterWireForTest(t, base)
	if err != nil {
		t.Fatal(err)
	}
	if filters, ok := wire["filters"].([]Filter); !ok || filters == nil || len(filters) != 0 {
		t.Fatal("explicit empty Filters lost presence", wire["filters"])
	}
	if wire["filterOnClose"] != false || wire["filtered"] != false || wire["filterMode"] != FilterTree || wire["filterSearchExpression"] == nil {
		t.Fatal("filter options lost presence", wire)
	}
	if !reflect.DeepEqual(wire["filterDropdown"], map[string]any{"type": "AntgoFilterContent", "props": map[string]any{}}) || wire["filterIcon"] != true {
		t.Fatal("Go view marker and scalar icon were conflated", wire)
	}
	clone := cloneColumns([]Column[summaryRecord]{{Key: "nil"}, {Key: "empty", Filters: []Filter{}}, {Key: "nested", Filters: []Filter{{Text: "Parent", Value: "p", Children: []Filter{{Text: "Child", Value: "c"}}}}}})
	if clone[0].Filters != nil || clone[1].Filters == nil {
		t.Fatal("clone changed nil/empty Filters")
	}
	if clone[2].Filters[0].Children[0].Text != "Child" {
		t.Fatal("recursive filter declaration changed")
	}
	raw, err := json.Marshal([]Filter{{Text: "omitted", Value: "a"}, {Text: "empty", Value: "b", Children: []Filter{}}})
	if err != nil {
		t.Fatal(err)
	}
	var declared []map[string]any
	if err = json.Unmarshal(raw, &declared); err != nil {
		t.Fatal(err)
	}
	if _, exists := declared[0]["children"]; exists {
		t.Fatal("nil filter children became a SubMenu")
	}
	if children, ok := declared[1]["children"].([]any); !ok || len(children) != 0 {
		t.Fatal("empty SubMenu declaration was lost", string(raw))
	}
}

func TestFilterCyclicChildrenFailBeforeCloneOrJSON(t *testing.T) {
	filters := []Filter{{Text: "cycle", Value: "a"}}
	filters[0].Children = filters
	if _, err := json.Marshal(filters); err == nil || !strings.Contains(err.Error(), "filter nesting") {
		t.Fatal("cyclic Filter JSON did not fail explicitly", err)
	}
	p := Props[summaryRecord]{ID: "filter-cycle", Pagination: false, Columns: []Column[summaryRecord]{{Key: "kind", Filters: filters}}}
	_, _, err := renderSummaryTable(t, New(p))
	if err == nil || !strings.Contains(err.Error(), "filter nesting") {
		t.Fatal("cyclic Filter clone did not fail explicitly", err)
	}
}

func TestFilterRejectsInvalidDeclarationsBeforeGoCallbacks(t *testing.T) {
	for _, column := range []Column[summaryRecord]{
		{Key: "x", FilterMode: "flat"},
		{Key: "x", FilterOnClose: option.Null[bool]()},
		{Key: "x", Filtered: option.Null[bool]()},
		{Key: "x", FilterSearch: "search"},
		{Key: "x", FilterSearch: expr.Expression{}},
		{Key: "x", FilterSearch: expr.Call("not-an-operation")},
		{Key: "x", FilterDropdown: content.Text("custom"), RenderFilterDropdown: func(context.Context, FilterDropdownProps) (content.Node, error) { return content.Node{}, nil }},
		{Key: "x", FilterIcon: content.Text("icon"), RenderFilterIcon: func(context.Context, bool) (content.Node, error) { return content.Node{}, nil }},
	} {
		if _, err := filterWireForTest(t, column); err == nil {
			t.Fatalf("accepted invalid filter declaration: %+v", column)
		}
	}
	for _, icon := range []bool{false, true} {
		calls := 0
		column := Column[summaryRecord]{Key: "x"}
		if icon {
			column.RenderFilterIcon = func(context.Context, bool) (content.Node, error) { calls++; return content.Node{}, nil }
		} else {
			column.RenderFilterDropdown = func(context.Context, FilterDropdownProps) (content.Node, error) { calls++; return content.Node{}, nil }
		}
		_, _, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: "filter-no-renderer", Columns: []Column[summaryRecord]{column}, Pagination: false}))
		if err == nil || !strings.Contains(err.Error(), "NewRenderer") || calls != 0 {
			t.Fatal("live Go callback ran without Renderer", err, calls)
		}
	}
}

func TestFilterRefCommandsUseOneOwnerAndCaptureKeys(t *testing.T) {
	ref := NewRef("filter-actions").Filter("kind")
	keys := []string{"alpha", "beta"}
	set := ref.SetSelectedKeys(keys)
	keys[0] = "mutated"
	for _, item := range []struct {
		action event.Action
		want   string
	}{
		{set, `{"column":"kind","action":"keys","keys":["alpha","beta"]}`},
		{ref.SetSelectedKeys([]float64{1, 2}), `{"column":"kind","action":"keys","keys":[1,2]}`},
		{ref.SetSelectedKeys([]string(nil)), `{"column":"kind","action":"keys","keys":[]}`},
		{ref.Confirm(), `{"column":"kind","action":"confirm"}`},
		{ref.Confirm(FilterConfirmOptions{CloseDropdown: option.Some(false)}), `{"column":"kind","action":"confirm","closeDropdown":false}`},
		{ref.ClearFilters(FilterResetOptions{Confirm: option.Some(true), CloseDropdown: option.Some(false)}), `{"column":"kind","action":"clear","confirm":true,"closeDropdown":false}`},
		{ref.Close(), `{"column":"kind","action":"close"}`},
	} {
		raw, err := item.action.JSON(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		command, err := protocol.Decode[protocol.Command]("Command", raw)
		if err != nil {
			t.Fatal(err)
		}
		var got, want any
		if err = json.Unmarshal(command.Data, &got); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal([]byte(item.want), &want); err != nil {
			t.Fatal(err)
		}
		if command.Type != "table.filter" || command.Target != ref.ID() || !reflect.DeepEqual(got, want) {
			t.Fatal("filter command differs", string(raw), item.want)
		}
		if _, err = protocol.Decode[protocol.TableFilterControl]("TableFilterControl", command.Data); err != nil {
			t.Fatal(err)
		}
	}
	for _, action := range []event.Action{FilterRef{}.Close(), NewRef("owner").Filter("").Close(), ref.SetSelectedKeys([]any{true}), ref.SetSelectedKeys("x"), ref.SetSelectedKeys([]any{math.Inf(1)}), ref.SetSelectedKeys([]any{map[string]any{"x": 1}}), ref.Confirm(FilterConfirmOptions{}, FilterConfirmOptions{}), ref.Confirm(FilterConfirmOptions{CloseDropdown: option.Null[bool]()}), ref.ClearFilters(FilterResetOptions{Confirm: option.Null[bool]()})} {
		if _, err := action.JSON(t.Context()); err == nil {
			t.Fatal("invalid filter action accepted")
		}
	}
}

func TestFilterDropdownOpenUsesBoolBindingAndRejectsOwnedSlots(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	model := state.New("filter-open", true)
	for _, config := range []FilterDropdownConfig{{Props: dropdown.Props{ID: "not-table"}}, {Props: dropdown.Props{Ref: dropdown.NewRef("not-table")}}, {Props: dropdown.Props{Child: content.Text("not-table")}}, {Props: dropdown.Props{Open: option.Null[bool]()}}, {Props: dropdown.Props{Open: option.Some(true), Bind: state.Bind(model)}}} {
		columns := []map[string]any{{"key": "x"}}
		if err := filterColumnBindings(ctx, columns, map[string]Column[summaryRecord]{"x": {FilterDropdownProps: &config}}, true); err == nil {
			t.Fatal("Table-owned dropdown declaration was replaced", config)
		}
	}
	config := FilterDropdownConfig{Props: dropdown.Props{Bind: state.Bind(model)}, OnOpenChange: event.Do[bool](state.Set(state.New("filter-open-callback", false), true))}
	columns := []map[string]any{{"key": "x"}}
	if err := filterColumnBindings(ctx, columns, map[string]Column[summaryRecord]{"x": {FilterDropdownProps: &config}}, true); err != nil {
		t.Fatal(err)
	}
	props := columns[0]["filterDropdownProps"].(map[string]any)
	if props["open"] != true || props["binding"] == nil || props["onOpenChange"] == nil {
		t.Fatal("open/binding/single-bool callback was lost", props)
	}
}

func TestLocalFilterSearchText(t *testing.T) {
	ref := NewRef("search-grid").Filter("name")
	ctx := render.WithScope(t.Context(), render.NewScope())
	raw, err := ref.SetSearchText(state.Bind(state.New("search-term", "Jim"))).JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	data, err := protocol.Decode[protocol.TableFilterControl]("TableFilterControl", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	if data.Column != "name" || data.Action != "keys" || data.Keys != nil || data.TextBinding == nil || data.TextBinding.Model != "search-term" {
		t.Fatal("invalid text filter command", string(raw))
	}
	if _, err := ref.SetSearchText(state.Binding[string]{}).JSON(ctx); err == nil {
		t.Fatal("empty text binding accepted")
	}
}
