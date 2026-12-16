package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

func filterLiveNodes(root *htmlnode.Node, test func(*htmlnode.Node) bool) []*htmlnode.Node {
	var out []*htmlnode.Node
	var visit func(*htmlnode.Node)
	visit = func(node *htmlnode.Node) {
		if node.Type == htmlnode.ElementNode && node.Data == "template" {
			return
		}
		if test(node) {
			out = append(out, node)
		}
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			visit(child)
		}
	}
	visit(root)
	return out
}

func TestFilterSSRUsesRealMenuChoicesAndPreparedEmpty(t *testing.T) {
	for _, multiple := range []bool{true, false} {
		t.Run(fmt.Sprint(multiple), func(t *testing.T) {
			id := "filter-menu-" + fmt.Sprint(multiple)
			body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: id, Pagination: false, Columns: []Column[summaryRecord]{{Key: "kind", Title: content.Text("Kind"), FilterSearch: true, FilterMultiple: option.Some(multiple), DefaultFilteredValue: option.Some([]any{"a"}), Filters: []Filter{{Text: "Alpha", Value: "a"}, {Text: "Beta", Value: "b"}}}}}))
			if err != nil {
				t.Fatal(err)
			}
			doc := cellPropsDocument(t, body)
			popup := summaryHTML(doc, "data-antgo-table-filter-popup", id)
			if popup == nil || popup.Data != "div" || summaryAttr(popup, "role") != "presentation" || !strings.Contains(summaryAttr(popup, "class"), "ant-table-filter-dropdown") {
				t.Fatal("original wrapper lost its node/class/role")
			}
			menus := filterLiveNodes(popup, func(node *htmlnode.Node) bool { return summaryAttr(node, "data-antgo-component") == "menu" })
			if len(menus) != 1 || menus[0].Data != "ul" {
				t.Fatal("default filter did not use one real Menu")
			}
			kind := "checkbox"
			if !multiple {
				kind = "radio"
			}
			choices := filterLiveNodes(popup, func(node *htmlnode.Node) bool { return node.Data == "input" && summaryAttr(node, "type") == kind })
			if len(choices) != 2 {
				t.Fatalf("expected 2 real %s choices, got %d", kind, len(choices))
			}
			if summaryAttr(choices[0], "data-table-filter-choice") != "a" || summaryAttr(choices[1], "data-table-filter-choice") != "b" {
				t.Fatal("original Menu key markers missing")
			}
			if _, ok := func() (string, bool) {
				for _, attr := range choices[0].Attr {
					if attr.Key == "checked" {
						return attr.Val, true
					}
				}
				return "", false
			}(); !ok {
				t.Fatal("source checked prop was not passed to real choice")
			}
			for _, name := range []string{"menu", "empty"} {
				if summaryHTML(popup, "data-antgo-table-filter-template", name) == nil {
					t.Fatal("missing prepared filter template", name)
				}
			}
			if source := summaryHTML(popup, "data-antgo-table-filter-template", "empty"); summaryHTML(source, "data-antgo-component", "empty") == nil {
				t.Fatal("Empty template did not use real Empty")
			}
			if len(filterLiveNodes(popup, func(node *htmlnode.Node) bool { return summaryAttr(node, "data-antgo-component") == "input" })) != 1 {
				t.Fatal("search did not use real Input")
			}
			if summaryHTML(doc, "data-antgo-table-header", "kind") == nil || !strings.Contains(body, "ant-table-filter-column") {
				t.Fatal("original filter header wrapper missing")
			}
		})
	}
	for _, filters := range [][]Filter{nil, {}} {
		body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: "filter-empty", Pagination: false, Columns: []Column[summaryRecord]{{Key: "kind", Filters: filters}}}))
		if err != nil {
			t.Fatal(err)
		}
		popup := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-filter-popup", "filter-empty")
		if filters == nil {
			if popup != nil {
				t.Fatal("omitted filters created an empty Dropdown")
			}
		} else {
			if popup == nil || len(filterLiveNodes(popup, func(node *htmlnode.Node) bool { return summaryAttr(node, "data-antgo-component") == "empty" })) != 1 {
				t.Fatal("explicit empty filters did not use real Empty")
			}
		}
	}
}

func TestFilterSSRTreeUsesOriginalSingleAndMultipleProps(t *testing.T) {
	for _, multiple := range []bool{true, false} {
		id := "filter-tree-" + fmt.Sprint(multiple)
		body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: id, Pagination: false, Columns: []Column[summaryRecord]{{Key: "kind", FilterMode: FilterTree, FilterSearch: true, FilterMultiple: option.Some(multiple), Filters: []Filter{{Text: "Parent", Value: "p", Children: []Filter{{Text: "Alpha", Value: "a"}}}}}}}))
		if err != nil {
			t.Fatal(err)
		}
		popup := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-filter-popup", id)
		if popup == nil {
			t.Fatal("tree filter popup missing")
		}
		roots := filterLiveNodes(popup, func(node *htmlnode.Node) bool { return summaryAttr(node, "data-antgo-component") == "tree" })
		if len(roots) != 1 {
			t.Fatal("tree mode did not use one real Tree", len(roots))
		}
		var props protocol.TreeConfig
		if err = json.Unmarshal([]byte(summaryAttr(roots[0], "data-antgo-props")), &props); err != nil {
			t.Fatal(err)
		}
		if !props.Checkable || props.Multiple != multiple || props.CheckStrictly == multiple || props.Selectable {
			t.Fatal("Tree single/multiple branch differs from original", props.Checkable, props.Multiple, props.CheckStrictly, props.Selectable)
		}
		if props.Parent == nil || props.Parent.Kind == nil || *props.Parent.Kind != "table-filter" || props.Parent.Source != nil || len(props.Parent.State) != 0 || props.Parent.SemanticOwner != summaryAttr(roots[0], "id") || props.Parent.SemanticState != "normal" {
			t.Fatal("Tree did not consume its real Table parent frame", props.Parent)
		}
		checkAll := summaryHTML(popup, "id", id+"-filter-"+shortKey([]byte("kind"))+"-check-all")
		if (checkAll != nil) != multiple {
			t.Fatal("original check-all branch differs", multiple)
		}
	}
}

func TestFilterSSRCustomFactoriesAndGoBodiesExecuteOnce(t *testing.T) {
	factories, bodies, icons := 0, 0, 0
	var factoryRole Role
	p := Props[summaryRecord]{ID: "filter-custom", Pagination: false, Columns: []Column[summaryRecord]{{Key: "kind", Filtered: option.Some(true), DefaultFilteredValue: option.Some([]any{1, "a"}), FilterDropdownProps: &FilterDropdownConfig{Props: dropdown.Props{Open: option.Some(true)}}, RenderFilterDropdown: func(ctx context.Context, props FilterDropdownProps) (content.Node, error) {
		factories++
		factoryRole = ContentRole(ctx)
		var keys []any
		if err := props.SelectedKeys.Decode(&keys); err != nil {
			return content.Node{}, err
		}
		if props.PrefixCls != "ant-dropdown-custom" || !props.Visible || len(keys) != 2 || keys[0] != float64(1) || keys[1] != "a" || props.Ref.ID() != "filter-custom" || props.Ref.ColumnKey() != "kind" || factoryRole.Part != "filter-dropdown" || factoryRole.PhysicalOwner == "" {
			return content.Node{}, fmt.Errorf("incorrect native callback props: %+v / %+v", props, factoryRole)
		}
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			bodies++
			if role := ContentRole(ctx); role != factoryRole {
				return fmt.Errorf("filter body role changed: %+v", role)
			}
			return input.New(input.Props{ID: factoryRole.PhysicalOwner + "-input", Bind: state.Bind(state.New(factoryRole.PhysicalOwner+"-draft", "draft"))}).Render(ctx, w)
		})), nil
	}, RenderFilterIcon: func(ctx context.Context, filtered bool) (content.Node, error) {
		icons++
		if !filtered || ContentRole(ctx).Part != "filter-icon" {
			return content.Node{}, fmt.Errorf("wrong filtered icon role/state")
		}
		return content.View(element.New("span", element.Props{}, contentsText("Active"))), nil
	}}}}
	r, err := NewRenderer("/filters/custom", p, RendererConfig[summaryRecord]{Version: "filter-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, scope, err := renderSummaryTable(t, r.Table())
	if err != nil {
		t.Fatal(err)
	}
	if factories != 1 || bodies != 1 || icons != 1 || len(scope.Models()) != 1 {
		t.Fatal("filter callback/body/model executed more than once", factories, bodies, icons, len(scope.Models()))
	}
	popup := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-filter-popup", p.ID)
	if popup == nil || len(filterLiveNodes(popup, func(node *htmlnode.Node) bool { return node.Data == "input" })) != 1 {
		t.Fatal("custom callback did not adopt real Go Input")
	}
	factories, bodies, icons = 0, 0, 0
	p.ShowHeader = option.Some(false)
	hidden, err := NewRenderer("/filters/custom-hidden", p, RendererConfig[summaryRecord]{Version: "filter-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, scope, err = renderSummaryTable(t, hidden.Table())
	if err != nil {
		t.Fatal(err)
	}
	if factories != 0 || bodies != 0 || icons != 0 || len(scope.Models()) != 0 {
		t.Fatal("hidden header prepared filter factories, Go content or models", factories, bodies, icons, len(scope.Models()))
	}
	if summaryHTML(cellPropsDocument(t, body), "data-antgo-table-filter-popup", p.ID) != nil {
		t.Fatal("hidden header created a filter popup source")
	}
}

func contentsText(text string) templ.Component { return templ.Raw(templ.EscapeString(text)) }
