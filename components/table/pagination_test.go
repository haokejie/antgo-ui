package table

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"slices"
	"strings"
	"testing"
)

func TestTablePaginationPlacement(t *testing.T) {
	for _, tc := range []struct {
		name      string
		placement []string
		position  []string
		order     []string
	}{
		{"default", nil, nil, []string{"table", "end"}},
		{"top", []string{"topStart"}, nil, []string{"start", "table"}},
		{"bottom", []string{"bottomCenter"}, nil, []string{"table", "center"}},
		{"both", []string{"bottomStart", "topEnd"}, nil, []string{"end", "table", "start"}},
		{"first-per-edge", []string{"none", "topCenter", "topEnd", "bottomEnd", "bottomStart"}, nil, []string{"center", "table", "end"}},
		{"none", []string{"none"}, []string{"bottomRight"}, []string{"table"}},
		{"empty", []string{}, []string{"bottomRight"}, []string{"table"}},
		{"legacy", nil, []string{"bottomLeft"}, []string{"table", "start"}},
		{"legacy-both", nil, []string{"topLeft", "bottomRight"}, []string{"start", "table", "end"}},
		{"legacy-empty", nil, []string{}, []string{"table"}},
		{"prefer-placement", []string{"topEnd"}, []string{"bottomLeft"}, []string{"end", "table"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg := PaginationConfig{Placement: tc.placement, Position: tc.position, DefaultPageSize: option.Some(2.0)}
			node := New(Props[summaryRecord]{
				ID: "placement", DataSource: virtualSSRRecords(4), Pagination: &cfg,
				Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Record")}},
			})
			if len(cfg.Placement) > 0 {
				cfg.Placement[0] = "invalid-after-construction"
			}
			if len(cfg.Position) > 0 {
				cfg.Position[0] = "invalid-after-construction"
			}
			body, _, err := renderSummaryTable(t, node)
			if err != nil {
				t.Fatal(err)
			}
			section := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-section", "")
			if section == nil {
				t.Fatal("missing table section")
			}
			var order []string
			ids := map[string]bool{}
			for n := section.Parent.FirstChild; n != nil; n = n.NextSibling {
				if n == section {
					order = append(order, "table")
				}
				if n.Data != "ul" {
					continue
				}
				id := summaryAttr(n, "data-antgo-pagination-root")
				if id == "" || ids[id] {
					t.Fatalf("invalid pager ID %q", id)
				}
				ids[id] = true
				for _, class := range strings.Fields(summaryAttr(n, "class")) {
					if align, ok := strings.CutPrefix(class, "ant-table-pagination-"); ok {
						order = append(order, align)
					}
				}
			}
			if !slices.Equal(order, tc.order) {
				t.Fatalf("pagination order %v, want %v", order, tc.order)
			}
			if summaryHTML(section, "data-row-key", "r-0001") == nil || summaryHTML(section, "data-row-key", "r-0002") != nil {
				t.Fatal("placement changed the paginated data window")
			}
		})
	}
}

func TestTablePaginationRejectsUnknownPlacement(t *testing.T) {
	if _, err := (PaginationConfig{Placement: []string{"topStart", "bottomMiddle"}}).layout(); err == nil {
		t.Fatal("invalid placement accepted")
	}
}

func TestTableEmptyDataHasNoPaginationControls(t *testing.T) {
	body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{
		ID: "empty-table", DataSource: []summaryRecord{},
		Pagination: PaginationConfig{Placement: []string{"topStart", "bottomEnd"}},
		Columns:    []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Record")}},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, "data-antgo-pagination-root=") {
		t.Fatal("no records should produce no pagination controls")
	}
}
