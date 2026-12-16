package table

import (
	"context"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"strings"
	"testing"

	htmlnode "golang.org/x/net/html"
)

func TestStickyDeclarationPreservesPresenceOffsetsAndContainer(t *testing.T) {
	for _, v := range []any{false, true, StickyConfig{}, &StickyConfig{OffsetHeader: option.Some(-1.5), OffsetSummary: option.Some(0.0), OffsetScroll: option.Some(12.25), Container: container.Element("scroll-parent")}} {
		wire, err := encodeSticky(v)
		if err != nil || wire == nil {
			t.Fatal("valid Sticky declaration rejected", v, err)
		}
		if b, ok := v.(bool); ok {
			if wire.Enabled != b || wire.OffsetHeader != nil || wire.Container != nil {
				t.Fatal("boolean Sticky declaration changed", wire)
			}
		}
		if _, ok := v.(*StickyConfig); ok {
			if !wire.Enabled || wire.OffsetHeader == nil || *wire.OffsetHeader != -1.5 || wire.OffsetSummary == nil || *wire.OffsetSummary != 0 || wire.OffsetScroll == nil || *wire.OffsetScroll != 12.25 || wire.Container == nil || wire.Container.Kind != "element" || wire.Container.Id == nil || *wire.Container.Id != "scroll-parent" {
				t.Fatal("Sticky declaration lost an explicit value", wire)
			}
		}
	}
	if wire, err := encodeSticky(nil); err != nil || wire != nil {
		t.Fatal("omitted Sticky gained a declaration", wire, err)
	}
}

func TestStickySSRSeparatesHeaderWithoutScrollYAndFixesSummary(t *testing.T) {
	for _, position := range []SummaryPosition{SummaryTop, SummaryBottom} {
		props := Props[summaryRecord]{ID: "sticky-ssr", DataSource: []summaryRecord{{Key: "a", Amount: 1}}, Columns: []Column[summaryRecord]{{Key: "amount", DataIndex: "amount", Width: 240, Fixed: FixStart}}, Pagination: false, Scroll: &ScrollConfig{X: 700}, Sticky: StickyConfig{OffsetHeader: option.Some(-2.5), OffsetSummary: option.Some(16.0)}, Summary: func(context.Context, []summaryRecord) (Summary, error) {
			return Summary{Fixed: position, Rows: []SummaryRow{{Cells: []SummaryCell{{Index: 0, Content: content.Text("Total")}}}}}, nil
		}}
		body, _, err := renderSummaryTable(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		wire, _ := advancedTableConfig(t, body)
		if wire.Sticky == nil || !wire.Sticky.Enabled || wire.Sticky.OffsetHeader == nil || *wire.Sticky.OffsetHeader != -2.5 {
			t.Fatal("Sticky configuration missing from SSR", wire.Sticky)
		}
		doc, err := htmlnode.Parse(strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		header := summaryHTML(doc, "data-antgo-table-header-holder", "")
		section := summaryHTML(doc, "data-antgo-table-section", "")
		if header == nil || !strings.Contains(summaryAttr(header, "class"), "ant-table-sticky-holder") || strings.Contains(summaryAttr(section, "class"), "ant-table-fixed-header") {
			t.Fatal("Sticky must split the original holder without claiming fixed scroll.y")
		}
		footer := summaryHTML(doc, "data-antgo-table-summary", "")
		if footer == nil || footer.Parent == nil {
			t.Fatal("fixed Sticky Summary missing")
		}
		attribute := "data-antgo-table-header-table"
		if position == SummaryBottom {
			attribute = "data-antgo-table-summary-table"
		}
		if footer.Parent != summaryHTML(doc, attribute, "") {
			t.Fatal("Sticky Summary escaped its original fixed holder", position)
		}
	}
}

func TestStickyRejectsInvalidDeclarationsAndSnapshotsPointer(t *testing.T) {
	var nilConfig *StickyConfig
	for _, v := range []any{0, "top", nilConfig, StickyConfig{OffsetHeader: option.Null[float64]()}, StickyConfig{OffsetScroll: option.Some(math.NaN())}, StickyConfig{OffsetSummary: option.Some(math.Inf(1))}, StickyConfig{OffsetHeader: option.Some(9007199254740992.0)}, StickyConfig{Container: container.Element("")}} {
		if _, err := encodeSticky(v); err == nil {
			t.Fatal("invalid Sticky declaration accepted", v)
		}
	}
	p := &StickyConfig{OffsetHeader: option.Some(24.0), Container: container.Element("original")}
	saved := clone(Props[summaryRecord]{Sticky: p})
	p.OffsetHeader, p.Container = option.Some(36.0), container.Window()
	wire, err := encodeSticky(saved.Sticky)
	if err != nil || wire.OffsetHeader == nil || *wire.OffsetHeader != 24 || wire.Container == nil || wire.Container.Id == nil || *wire.Container.Id != "original" {
		t.Fatal("Sticky declaration reread its mutable pointer", wire, err)
	}
}
