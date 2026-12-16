package table

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

func selectionRefInputs(node *htmlnode.Node) []*htmlnode.Node {
	var out []*htmlnode.Node
	if node == nil {
		return out
	}
	if node.Type == htmlnode.ElementNode && node.Data == "input" {
		out = append(out, node)
	}
	for child := node.FirstChild; child != nil; child = child.NextSibling {
		out = append(out, selectionRefInputs(child)...)
	}
	return out
}

func selectionRefHasAttr(node *htmlnode.Node, name string) bool {
	for _, attr := range node.Attr {
		if attr.Key == name {
			return true
		}
	}
	return false
}

func selectionRefContext(t *testing.T) (context.Context, *render.Scope) {
	t.Helper()
	scope := render.NewScope()
	ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), scope), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	return ctx, scope
}

func TestSelectionRefRadioAndTreeUseOriginalSelectionState(t *testing.T) {
	recordKey := expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("key"))
	props := Props[summaryRecord]{ID: "selection-ref-radio", Pagination: false, DataSource: []summaryRecord{{Key: "a"}, {Key: "b"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, RowSelection: Selection[string]{Type: RadioSelection, Align: "right", DefaultSelectedRowKeys: option.Some([]string{"a", "b"}), GetCheckboxProps: expr.Object(map[string]expr.Expression{
		"disabled": expr.Call("equal", recordKey, expr.Literal("b")), "name": expr.Literal("reports"), "aria-label": recordKey,
	})}}
	body, _, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	doc := cellPropsDocument(t, body)
	for _, key := range []string{"a", "b"} {
		row := summaryHTML(doc, "data-antgo-table-row", `"`+key+`"`)
		inputs := selectionRefInputs(row)
		if len(inputs) != 1 || summaryAttr(inputs[0], "type") != "radio" || summaryAttr(inputs[0], "name") != "reports" || summaryAttr(inputs[0], "aria-label") != key {
			t.Fatal("radio selection did not render the real independent control", key)
		}
		if selectionRefHasAttr(inputs[0], "checked") != (key == "a") || selectionRefHasAttr(inputs[0], "disabled") != (key == "b") {
			t.Fatal("radio state did not use native first-key/disabled rules", key)
		}
	}
	if strings.Contains(body, `data-antgo-component="radio-group"`) || strings.Contains(body, "data-antgo-radio-group") {
		t.Fatal("radio selection introduced a second Group authority")
	}
	wire, _ := advancedTableConfig(t, body)
	if wire.Selection == nil || wire.Selection.Type == nil || *wire.Selection.Type != "radio" || wire.Selection.Align == nil || *wire.Selection.Align != "right" || wire.Selection.CheckStrictly != nil || wire.Selection.GetCheckboxProps == nil {
		t.Fatal("selection options lost omission or native props", wire.Selection)
	}

	for _, sample := range []struct {
		name          string
		strict        option.Value[bool]
		parentChecked bool
	}{{"omitted", option.Value[bool]{}, false}, {"false", option.Some(false), true}, {"true", option.Some(true), false}} {
		t.Run(sample.name, func(t *testing.T) {
			p := Props[advancedTreeRecord]{ID: "selection-ref-tree", Pagination: false, DataSource: []advancedTreeRecord{{Key: "p", Nodes: []advancedTreeRecord{{Key: "a"}, {Key: "b"}}}}, Columns: []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key"}}, Expandable: Expandable[advancedTreeRecord, string]{ChildrenColumnName: "nodes", DefaultExpandAllRows: true}, RowSelection: Selection[string]{CheckStrictly: sample.strict, DefaultSelectedRowKeys: option.Some([]string{"a"}), Disabled: expr.Call("equal", recordKey, expr.Literal("b"))}}
			body, _, err := renderSummaryTable(t, New(p))
			if err != nil {
				t.Fatal(err)
			}
			doc := cellPropsDocument(t, body)
			for _, key := range []string{"p", "a", "b"} {
				inputs := selectionRefInputs(summaryHTML(doc, "data-antgo-table-row", `"`+key+`"`))
				if len(inputs) != 1 {
					t.Fatal("tree selection lost a real checkbox", key)
				}
				want := key == "a" || key == "p" && sample.parentChecked
				if selectionRefHasAttr(inputs[0], "checked") != want || selectionRefHasAttr(inputs[0], "disabled") != (key == "b") {
					t.Fatal("non-strict selection did not respect disabled conduction", key, want)
				}
			}
			wire, _ := advancedTableConfig(t, body)
			v, present := sample.strict.Get()
			if (wire.Selection.CheckStrictly != nil) != present || present && *wire.Selection.CheckStrictly != v {
				t.Fatal("CheckStrictly false or omission changed", wire.Selection.CheckStrictly)
			}
		})
	}
}

func TestSelectionRefMenuCallbacksAndNativeEventsKeepFiniteRecords(t *testing.T) {
	flag := state.New("selection-ref-callbacks", false)
	items := []SelectionItem[string]{{Action: SelectionAll}, {Action: SelectionInvert}, {Action: SelectionNone}, {Key: "first", Text: content.Text("First available"), OnSelect: event.Do[SelectionMenuSelect[string]](state.Set(flag, true))}}
	selection := Selection[string]{Selections: items, TitleCheckboxProps: templ.Attributes{"aria-label": "Select available", "disabled": false},
		OnSelect: event.Do[SelectionSelect](state.Set(flag, true)), OnSelectAll: event.Do[SelectionRows](state.Set(flag, true)), OnSelectMultiple: event.Do[SelectionRows](state.Set(flag, true)), OnSelectInvert: event.Do[SelectionKeys[string]](state.Set(flag, true)), OnSelectNone: event.Do[struct{}](state.Set(flag, true)),
	}
	body, scope, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: "selection-ref-menu", Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, RowSelection: selection}))
	if err != nil {
		t.Fatal(err)
	}
	wire, _ := advancedTableConfig(t, body)
	s := wire.Selection
	if s == nil || len(s.Selections) != 4 || s.OnSelect == nil || s.OnSelectAll == nil || s.OnSelectMultiple == nil || s.OnSelectInvert == nil || s.OnSelectNone == nil || s.Selections[3].OnSelect == nil || s.Selections[3].Source == nil {
		t.Fatal("menu or selection callbacks missing", s)
	}
	if *s.Selections[3].Source == "" || !strings.Contains(body, "First available") || len(scope.Models()) != 1 {
		t.Fatal("custom menu content or its real callback was not prepared once")
	}
	for i, action := range []string{"all", "invert", "none", ""} {
		if s.Selections[i].Action != action {
			t.Fatal("builtin selection order changed", s.Selections)
		}
	}

	var record, rows value.Value
	if err := json.Unmarshal(advancedComputedJSON(t, json.RawMessage(`{"key":"p","nodes":[{"key":"child","nodes":[]}]}`)), &record); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(advancedComputedJSON(t, json.RawMessage(`[{"key":"p","nodes":[{"key":"child","nodes":[]}]}]`)), &rows); err != nil {
		t.Fatal(err)
	}
	payload := SelectionSelect{Record: record, Selected: false, SelectedRows: rows, NativeEvent: event.DOMEvent{Type: "click", TargetID: "input-a", CurrentTargetID: "row-a", Properties: map[string]value.Value{"absent": {}}}}
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	shape, err := codec.For[SelectionSelect]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(shape, raw); err != nil {
		t.Fatal("finite recursive record required a recursive event codec", err)
	}
	var restored SelectionSelect
	if err = json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	var typed advancedTreeRecord
	if err = restored.Record.Decode(&typed); err != nil || len(typed.Nodes) != 1 || typed.Nodes[0].Nodes == nil || restored.Selected || restored.NativeEvent.CurrentTargetID != "row-a" || !restored.NativeEvent.Properties["absent"].IsUndefined() {
		t.Fatal("selection event lost false, empty children or native snapshot", typed, restored, err)
	}
}

func TestSelectionRefScrollAndCaptureFreezeExactPresence(t *testing.T) {
	ref := NewRef("live-table")
	if ref.NativeElementID() != ref.ID() || (Ref{}).NativeElementID() != "" {
		t.Fatal("native element ID is not the real wrapper address")
	}
	key := 0
	options := ScrollToOptions{Top: option.Some(0.0), Index: option.Some(0), Key: &key, Offset: option.Some(-12.5), Align: ScrollEnd}
	action := ref.ScrollToRow(options)
	key = 9
	options.Top = option.Some(9.0)
	options.Align = ScrollStart
	raw, err := action.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	var config map[string]any
	if err = json.Unmarshal(command.Data, &config); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{"action": "scroll", "top": float64(0), "index": float64(0), "key": float64(0), "offset": -12.5, "align": "end"}
	if command.Type != "table.control" || command.Target != ref.ID() || !reflect.DeepEqual(config, want) {
		t.Fatal("scroll arguments changed or lost explicit zero/negative presence", command, config)
	}
	short, err := ref.ScrollTo(0).JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	row, err := ref.ScrollToRow(ScrollToOptions{Top: option.Some(0.0)}).JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if string(short) != string(row) {
		t.Fatal("pixel shorthand no longer uses the same command")
	}
	for _, bad := range []event.Action{(Ref{}).ScrollTo(0), NewRef("bad table").ScrollTo(0), ref.ScrollTo(math.NaN()), ref.ScrollTo(math.Inf(1)), ref.ScrollToRow(ScrollToOptions{}), ref.ScrollToRow(ScrollToOptions{Top: option.Null[float64]()}), ref.ScrollToRow(ScrollToOptions{Index: option.Null[int]()}), ref.ScrollToRow(ScrollToOptions{Index: option.Some(-1)}), ref.ScrollToRow(ScrollToOptions{Key: true}), ref.ScrollToRow(ScrollToOptions{Key: 0, Align: "outside"}), ref.ScrollToRow(ScrollToOptions{Key: "a", Offset: option.Some(math.Inf(-1))})} {
		if _, err := bad.JSON(t.Context()); err == nil {
			t.Fatal("invalid scroll selector produced a command")
		}
	}
	ctx, scope := selectionRefContext(t)
	destination := state.New("table-native-result", NativeElementDescriptor{})
	read := Capture(ref.GetNativeElement(), destination)
	raw, err = read.JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	command, err = protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	descriptor, err := protocol.Decode[protocol.TableRead]("TableRead", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	if command.Type != "table.read" || command.Target != ref.ID() || descriptor.Destination != "table-native-result" || descriptor.Result.Kind != "object" || len(descriptor.Result.Properties) != 3 || len(scope.Models()) != 1 {
		t.Fatal("native element query lost its typed live projection", command, descriptor)
	}
	if _, err = Capture((Ref{}).GetNativeElement(), destination).JSON(ctx); err == nil {
		t.Fatal("empty native query owner accepted")
	}
}

func TestSelectionRefDeclarationsSnapshotAndRejectInvalidMenus(t *testing.T) {
	items := []SelectionItem[string]{{Action: SelectionAll}, {Key: "custom", Text: content.Text("Original menu")}}
	attrs := templ.Attributes{"aria-label": "Original title", "disabled": false}
	props := Props[summaryRecord]{ID: "selection-ref-snapshot", Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, RowSelection: Selection[string]{Selections: items, TitleCheckboxProps: attrs}}
	component := New(props)
	items[0].Action = SelectionNone
	items[1].Text = content.Text("Changed menu")
	attrs["aria-label"] = "Changed title"
	attrs["disabled"] = true
	body, _, err := renderSummaryTable(t, component)
	if err != nil {
		t.Fatal(err)
	}
	wire, _ := advancedTableConfig(t, body)
	if len(wire.Selection.Selections) != 2 || wire.Selection.Selections[0].Action != "all" || !strings.Contains(body, "Original menu") || strings.Contains(body, "Changed menu") || string(wire.Selection.TitleCheckboxProps["aria-label"]) != `"Original title"` || string(wire.Selection.TitleCheckboxProps["disabled"]) != "false" {
		t.Fatal("selection reread mutated menu or title props", wire.Selection)
	}
	for _, selection := range []Selection[string]{
		{Type: "other"}, {CheckStrictly: option.Null[bool]()}, {Align: "start"}, {Disabled: expr.Literal(false), GetCheckboxProps: expr.Object(map[string]expr.Expression{})},
		{Selections: []SelectionItem[string]{{Key: "same"}, {Key: "same"}}}, {Selections: []SelectionItem[string]{{}}}, {Selections: []SelectionItem[string]{{Action: SelectionAll, Key: "alias"}}}, {Selections: []SelectionAction{"other"}}, {TitleCheckboxProps: templ.Attributes{"onclick": "bad()"}},
	} {
		p := props
		p.RowSelection = selection
		_, _, err := renderSummaryTable(t, New(p))
		if err == nil {
			t.Fatal("invalid selection declaration accepted", selection)
		}
	}
}
