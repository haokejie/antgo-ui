package table

import (
	"context"
	"strconv"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
)

type snapshotRow struct {
	Key    string            `json:"key"`
	Detail map[string]string `json:"detail"`
}

func TestTableSnapshotDoesNotWriteThroughCallerOrShareCallbacks(t *testing.T) {
	for _, mode := range []rendering.Mode{rendering.Server, rendering.Browser} {
		t.Run(string(mode), func(t *testing.T) {
			rows := []snapshotRow{{Key: "first", Detail: map[string]string{"name": "original"}}}
			calls := 0
			view := New(Props[snapshotRow]{ID: "data", RenderMode: mode, DataSource: rows, Pagination: false,
				Columns: []Column[snapshotRow]{{Key: "key", DataIndex: "key", Title: content.Text("ID")}},
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					data := info.Props.(Props[snapshotRow]).DataSource
					if len(data) != 1 || data[0].Key != "first" || data[0].Detail["name"] != "original" || len(data[0].Detail) != 1 {
						t.Fatalf("callback received stale data: %v", data)
					}
					data[0].Detail["extra"] = "callback"
					calls++
					return semantic.Slots{}
				},
			})
			rows[0].Key = "edited"
			rows[0].Detail["name"] = "edited"
			for range 2 {
				if _, _, err := renderSummaryTable(t, view); err != nil {
					t.Fatal(err)
				}
				if rows[0].Key != "edited" || rows[0].Detail["name"] != "edited" || len(rows[0].Detail) != 1 {
					t.Fatalf("render modified caller: %v", rows)
				}
			}
			if calls != 2 {
				t.Fatalf("callback invoked %d times", calls)
			}
		})
	}
}

func TestTableSnapshotKeepsProviderAndCallbackKeysLocal(t *testing.T) {
	rows := []map[string]string{{"id": "a", "key": "1"}, {"id": "a", "key": "2"}}
	p := Props[map[string]string]{ID: "data", DataSource: rows, Pagination: false, RenderMode: rendering.Browser,
		Columns: []Column[map[string]string]{{Key: "id", DataIndex: "id", Title: content.Text("ID")}}}
	view := New(p)
	for range 2 {
		if _, _, err := renderSummaryTable(t, view); err != nil {
			t.Fatal(err)
		}
		bad := config.Provider(config.Props{Table: &config.TableConfig{RowKey: "id"}}, view)
		if _, _, err := renderSummaryTable(t, bad); err == nil || !strings.Contains(err.Error(), "duplicate row key") {
			t.Fatalf("expected key error, got %v", err)
		}
	}
	n := 0
	p.RowKey = func(row map[string]string) any { n++; return row["key"] }
	view = New(p)
	for range 2 {
		if _, _, err := renderSummaryTable(t, view); err != nil {
			t.Fatal(err)
		}
	}
	if n != 4 {
		t.Fatalf("expected four key callbacks, got %d", n)
	}
}

func TestTableRendererOwnsDeclarationData(t *testing.T) {
	rows := []snapshotRow{{Key: "first", Detail: map[string]string{"name": "original"}}}
	r, err := NewRenderer("/orders", Props[snapshotRow]{ID: "orders", DataSource: rows, Pagination: false, Columns: []Column[snapshotRow]{
		{Key: "key", DataIndex: "key", Title: content.Text("ID")},
	}, Title: func(_ context.Context, page []snapshotRow) (content.Node, error) {
		if len(page) != 1 || page[0].Key != "first" || page[0].Detail["name"] != "original" {
			t.Fatalf("renderer read later mutations: %v", page)
		}
		return content.Text("Orders"), nil
	}}, RendererConfig[snapshotRow]{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	rows[0].Key = "edited"
	rows[0].Detail["name"] = "edited"
	if _, _, err = renderSummaryTable(t, r.Table()); err != nil {
		t.Fatal(err)
	}
}

func TestReusableTableConcurrentRequests(t *testing.T) {
	columns := []Column[snapshotRow]{{Key: "name", DataIndex: []string{"detail", "name"}, Title: content.Text("Name")}}
	input := []snapshotRow{{Key: "a", Detail: map[string]string{"name": "initial"}}}
	node := New(Props[snapshotRow]{ID: "shared", DataSource: input, Pagination: false, Columns: columns})
	input[0].Detail["name"] = "changed"
	columns[0].DataIndex.([]string)[1] = "wrong"
	for i := range 8 {
		t.Run(strconv.Itoa(i), func(t *testing.T) {
			t.Parallel()
			mode := rendering.Browser
			if i%2 == 0 {
				mode = rendering.Server
			}
			body, _, err := renderSummaryTable(t, config.Provider(config.Props{RenderMode: mode}, node))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(body, "changed") || strings.Contains(body, "wrong") || !strings.Contains(body, "initial") {
				t.Fatal("the table lost its declaration snapshot")
			}
			if strings.Contains(body, `data-antgo-table-row=`) != (mode == rendering.Server) {
				t.Fatal("inherited mode leaked across requests")
			}
		})
	}
}

func TestTableClonesRetainExplicitEmptyAndIsolateConfiguration(t *testing.T) {
	expand, selectKeys, filter := []string{"expand"}, []string{"select"}, []any{"filter"}
	p := Props[snapshotRow]{
		Scroll:       &ScrollConfig{Y: 280},
		Expandable:   Expandable[snapshotRow, string]{ExpandedRowKeys: option.Some(expand)},
		RowSelection: Selection[string]{SelectedRowKeys: option.Some(selectKeys)},
		Columns:      []Column[snapshotRow]{{FilteredValue: option.Some(filter), DefaultFilteredValue: option.Some([]any{})}},
	}
	copy := clone(p)
	p.Scroll.Y = 100
	expand[0], selectKeys[0], filter[0] = "changed", "changed", "changed"
	if copy.Scroll.Y != 280 || copy.Expandable.(Expandable[snapshotRow, string]).ExpandedRowKeys.Or(nil)[0] != "expand" ||
		copy.RowSelection.(Selection[string]).SelectedRowKeys.Or(nil)[0] != "select" ||
		copy.Columns[0].FilteredValue.Or(nil)[0] != "filter" || copy.Columns[0].DefaultFilteredValue.Or(nil) == nil {
		t.Fatal("configuration clone lost value or presence")
	}
}
