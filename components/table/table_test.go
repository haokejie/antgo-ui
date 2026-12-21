package table

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"regexp"
	"strings"
	"testing"
)

func TestMediumSizeAndUpstreamMiddleAlias(t *testing.T) {
	for _, size := range []config.Size{config.Medium, config.Middle} {
		body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{
			ID: "table-size", Size: size, DataSource: virtualSSRRecords(1),
			Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Record")}},
		}))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, "ant-table-medium") {
			t.Fatalf("missing medium table class for %q", size)
		}
	}
}

func TestRowKeysKeepPrimitiveIdentityAndNeverUseIndex(t *testing.T) {
	for _, v := range []any{1.25, 1e-7, "1", float64(1), "<\u2028"} {
		raw, e := primitiveKey(v)
		if e != nil {
			t.Fatal(e)
		}
		var round any
		if e = json.Unmarshal(raw, &round); e != nil {
			t.Fatal(e)
		}
		if keyToken(raw) == "" {
			t.Fatal("missing identity")
		}
		again, e := primitiveKey(round)
		if e != nil || keyToken(again) != keyToken(raw) {
			t.Fatalf("unstable primitive: %s %s %v", raw, again, e)
		}
	}
	if keyToken(json.RawMessage(`"1"`)) == keyToken(json.RawMessage(`1`)) {
		t.Fatal("string/number keys collided")
	}
	type row struct {
		ID string `json:"id"`
	}
	p := Props[row]{RowKey: ""}
	k, e := rowKey(p, row{ID: "record"}, map[string]json.RawMessage{"id": json.RawMessage(`"record"`)}, "id")
	if e != nil || string(k) != `"record"` {
		t.Fatalf("empty RowKey must inherit Provider field: %s %v", k, e)
	}
	if _, e = rowKey(Props[row]{}, row{}, map[string]json.RawMessage{"id": json.RawMessage(`"record"`)}, ""); e == nil {
		t.Fatal("missing record.key must not turn into its row index")
	}
}
func TestSSRExecutesOnlyCurrentVisibleGoCells(t *testing.T) {
	type row struct {
		Key  string `json:"key"`
		Name string `json:"name"`
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	count := 0
	titleRows := 0
	child := New(Props[row]{ID: "table-current", DataSource: []row{{"a", "Alpha"}, {"b", "Beta"}, {"c", "Hidden"}}, Columns: []Column[row]{{Title: content.Text("Group"), Children: []Column[row]{{Key: "name", DataIndex: "name", Title: content.Text("Name"), Render: func(_ context.Context, v value.Value, record row, index int) (content.Node, error) {
		count++
		var name string
		if e := v.Decode(&name); e != nil {
			return content.Node{}, e
		}
		if name != record.Name || index >= 2 {
			t.Fatalf("incorrect renderer projection: %s/%d", name, index)
		}
		return content.Text("cell:" + name), nil
	}}}}}, Pagination: PaginationConfig{DefaultPageSize: option.Some(float64(2))}, RowSelection: Selection[string]{}, Title: func(_ context.Context, rows []row) (content.Node, error) {
		titleRows = len(rows)
		return content.Text("Visible rows"), nil
	}})
	var b bytes.Buffer
	if e = child.Render(ctx, &b); e != nil {
		t.Fatal(e)
	}
	if count != 2 || titleRows != 2 {
		t.Fatalf("Go Render must run only current page: cells %d title rows %d", count, titleRows)
	}
	live := strings.Split(b.String(), `<template data-antgo-table-sources=`)[0]
	if strings.Count(live, `data-antgo-table-row=`) != 2 || !strings.Contains(live, `data-antgo-component="pagination"`) || strings.Count(live, `data-antgo-component="checkbox"`) != 3 {
		t.Fatal("expected two live rows, real Pagination and three real checkboxes")
	}
	// rc-table omits colSpan when the native cell spans exactly one column.
	group := regexp.MustCompile(`<th\b[^>]*>Group</th>`).FindString(live)
	if group == "" || strings.Contains(group, "colspan=") ||
		!regexp.MustCompile(`</tr><tr\b[^>]*><th\b[^>]*>Name</th>`).MatchString(live) {
		t.Fatal("expected distinct group and leaf header rows with a native one-column span")
	}
	if !strings.Contains(live, "cell:Alpha") || !strings.Contains(live, "cell:Beta") || strings.Contains(live, "cell:Hidden") {
		t.Fatal("visible Go cell content differs")
	}
}
func TestLocalAndProviderSemanticLayersUseTypedProps(t *testing.T) {
	type row struct {
		Key string `json:"key"`
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	child := config.Provider(config.Props{Table: &config.TableConfig{RowKey: "key"}}, New(Props[row]{ID: "table-empty", Pagination: false, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		if _, ok := info.Props.(Props[row]); !ok {
			t.Fatalf("lost typed Table props: %T", info.Props)
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"header": "custom-header"}}
	}}))
	if e = child.Render(ctx, &b); e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(b.String(), "custom-header") || !strings.Contains(b.String(), "ant-table-empty") {
		t.Fatal("semantic alias or empty table missing")
	}
}

func TestFilterMetadataBelongsToTableWrappers(t *testing.T) {
	type row struct{ Key, Name string }
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	err = New(Props[row]{ID: "table-filter-owned", RowKey: "Key", DataSource: []row{{"one", "Alpha"}}, Columns: []Column[row]{{Key: "name", DataIndex: "Name", Title: content.Text("Name"), Filters: []Filter{{Text: "Alpha", Value: "Alpha"}}}}, Pagination: false}).Render(ctx, &body)
	if err != nil {
		t.Fatal(err)
	}
	html := body.String()
	popup := summaryHTML(cellPropsDocument(t, html), "data-antgo-table-filter-popup", "table-filter-owned")
	if popup == nil || popup.Data != "div" || summaryAttr(popup, "data-antgo-table-filter-column") != "name" {
		t.Fatal("Table filter popup must retain its actual owner and column")
	}
	menu := summaryHTML(popup, "data-antgo-component", "menu")
	if menu == nil || menu.Data != "ul" {
		t.Fatal("filter options must use the real Menu")
	}
	choice := summaryHTML(menu, "data-table-filter-choice", "Alpha")
	if choice == nil || choice.Data != "input" || summaryAttr(choice, "type") != "checkbox" || choice.Parent == nil || choice.Parent.Parent == nil || summaryAttr(choice.Parent.Parent, "data-antgo-component") != "checkbox" {
		t.Fatal("original filter key must belong to the real Checkbox input")
	}
	confirm := summaryHTML(popup, "id", "table-filter-owned-filter-"+shortKey([]byte("name"))+"-confirm")
	if confirm == nil || confirm.Data != "button" || summaryAttr(confirm, "data-antgo-component") != "button" {
		t.Fatal("filter confirmation must use the actual Button identity")
	}
	if regexp.MustCompile(`<(?:input|button)\b[^>]*data-antgo-table-filter-`).MatchString(html) {
		t.Fatal("private filter identity must not be passed through public control Attrs")
	}
}
