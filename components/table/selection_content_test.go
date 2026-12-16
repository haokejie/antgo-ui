package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"reflect"
	"testing"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

// Source templates contain inert copies of Go content. Only live controls can
// establish whether an Origin was adopted by the returned component.
func selectionContentLiveInputs(doc *htmlnode.Node, kind string, header bool) []*htmlnode.Node {
	var found []*htmlnode.Node
	var visit func(*htmlnode.Node, bool)
	visit = func(node *htmlnode.Node, inHeader bool) {
		if node.Type == htmlnode.ElementNode && node.Data == "template" {
			return
		}
		inHeader = inHeader || node.Type == htmlnode.ElementNode && node.Data == "thead"
		if node.Type == htmlnode.ElementNode && node.Data == "input" && summaryAttr(node, "type") == kind && inHeader == header {
			found = append(found, node)
		}
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			visit(child, inHeader)
		}
	}
	visit(doc, false)
	return found
}

func selectionContentRender[T any](t *testing.T, props Props[T]) (string, error) {
	t.Helper()
	r, err := NewRenderer("/selection-content/"+props.ID, props, RendererConfig[T]{Version: "selection-content-v1"})
	if err != nil {
		return "", err
	}
	body, _, err := renderSummaryTable(t, r.Table())
	return body, err
}

func TestSelectionContentTreeUsesRenderAndFlatIndices(t *testing.T) {
	type call struct {
		Key     string
		Index   int
		Checked bool
	}
	var rendered []call
	flat := map[string]int{}
	owners := map[string]bool{}
	p := Props[advancedTreeRecord]{ID: "selection-content-tree", Pagination: false,
		DataSource: []advancedTreeRecord{{Key: "p", Nodes: []advancedTreeRecord{{Key: "a"}, {Key: "b"}}}, {Key: "q"}},
		Columns:    []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key"}},
		Expandable: Expandable[advancedTreeRecord, string]{ChildrenColumnName: "nodes", DefaultExpandAllRows: true},
		RowSelection: RowSelection[advancedTreeRecord, string]{Selection: Selection[string]{DefaultSelectedRowKeys: option.Some([]string{"a"})},
			RenderCell: func(ctx context.Context, checked bool, row advancedTreeRecord, index int, origin content.Node) (content.Node, error) {
				role := ContentRole(ctx)
				if origin.Kind() != "view" || origin.Component() == nil || role.PhysicalOwner == "" || owners[role.PhysicalOwner] {
					return content.Node{}, fmt.Errorf("invalid or repeated selection Origin/owner: %+v", role)
				}
				owners[role.PhysicalOwner] = true
				rendered = append(rendered, call{row.Key, index, checked})
				return content.View(element.New("span", element.Props{}, origin.Component())), nil
			},
			OnCell: func(_ context.Context, row advancedTreeRecord, index int) (CellProps, error) {
				if previous, ok := flat[row.Key]; ok && previous != index {
					return CellProps{}, fmt.Errorf("flat index changed for %s", row.Key)
				}
				flat[row.Key] = index
				return CellProps{}, nil
			}},
	}
	body, err := selectionContentRender(t, p)
	if err != nil {
		t.Fatal(err)
	}
	want := []call{{"p", 0, false}, {"a", 0, true}, {"b", 1, false}, {"q", 1, false}}
	if !reflect.DeepEqual(rendered, want) || !reflect.DeepEqual(flat, map[string]int{"p": 0, "a": 1, "b": 2, "q": 3}) {
		t.Fatalf("selection indices/checked changed: render=%+v flat=%v", rendered, flat)
	}
	if got := len(selectionContentLiveInputs(cellPropsDocument(t, body), "checkbox", false)); got != 4 {
		t.Fatalf("adopted %d body controls, want 4", got)
	}
}

func TestSelectionContentHeaderPreservesOriginAndFalseyResults(t *testing.T) {
	base := func(id string, selection Selection[string]) Props[summaryRecord] {
		return Props[summaryRecord]{ID: id, Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, RowSelection: selection}
	}
	falseys := []content.Node{content.Node{}, content.Null(), content.Bool(false), content.Text(""), content.Number(0)}
	for i, node := range falseys {
		t.Run(fmt.Sprintf("static-%d", i), func(t *testing.T) {
			body, err := selectionContentRender(t, base(fmt.Sprintf("selection-header-static-%d", i), Selection[string]{ColumnTitle: node, Selections: true}))
			if err != nil {
				t.Fatal(err)
			}
			doc := cellPropsDocument(t, body)
			if len(selectionContentLiveInputs(doc, "checkbox", true)) != 1 {
				t.Fatal("falsey static title lost its default header Checkbox")
			}
			for _, header := range virtualSSRNodes(doc, func(n *htmlnode.Node) bool { return n.Data == "thead" }) {
				if summaryHTML(header, "data-antgo-component", "dropdown") == nil {
					t.Fatal("falsey static title lost its default selection Dropdown")
				}
			}
		})
		t.Run(fmt.Sprintf("function-%d", i), func(t *testing.T) {
			calls := 0
			body, err := selectionContentRender(t, base(fmt.Sprintf("selection-header-function-%d", i), Selection[string]{RenderColumnTitle: func(_ context.Context, origin content.Node) (content.Node, error) {
				calls++
				if origin.Kind() != "view" || origin.Component() == nil {
					return content.Node{}, fmt.Errorf("missing original Checkbox")
				}
				return node, nil
			}}))
			if err != nil {
				t.Fatal(err)
			}
			if calls != 1 || len(selectionContentLiveInputs(cellPropsDocument(t, body), "checkbox", true)) != 0 {
				t.Fatal("function result fell back to a default Checkbox", calls)
			}
		})
	}
	t.Run("hidden-all-adopts-raw-checkbox", func(t *testing.T) {
		body, err := selectionContentRender(t, base("selection-header-hidden-all", Selection[string]{HideSelectAll: true, Selections: true, RenderColumnTitle: func(_ context.Context, origin content.Node) (content.Node, error) { return origin, nil }}))
		if err != nil {
			t.Fatal(err)
		}
		doc := cellPropsDocument(t, body)
		if len(selectionContentLiveInputs(doc, "checkbox", true)) != 1 {
			t.Fatal("HideSelectAll suppressed a function's adopted Origin")
		}
		for _, node := range virtualSSRNodes(doc, func(n *htmlnode.Node) bool { return n.Data == "thead" }) {
			if summaryHTML(node, "data-antgo-component", "dropdown") != nil {
				t.Fatal("header Origin included the default selection Dropdown")
			}
		}
	})
	t.Run("radio-origin-is-unset", func(t *testing.T) {
		calls := 0
		body, err := selectionContentRender(t, base("selection-header-radio", Selection[string]{Type: RadioSelection, RenderColumnTitle: func(_ context.Context, origin content.Node) (content.Node, error) {
			calls++
			if origin.IsSet() {
				return content.Node{}, fmt.Errorf("radio received a header control")
			}
			return content.Text("Radio heading"), nil
		}}))
		if err != nil {
			t.Fatal(err)
		}
		if calls != 1 || len(selectionContentLiveInputs(cellPropsDocument(t, body), "radio", false)) != 1 {
			t.Fatal("radio title or body control changed", calls)
		}
	})
	t.Run("hidden-header-does-not-render-returned-component", func(t *testing.T) {
		calls, renders := 0, 0
		p := base("selection-header-hidden", Selection[string]{RenderColumnTitle: func(_ context.Context, _ content.Node) (content.Node, error) {
			calls++
			return content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { renders++; return nil })), nil
		}})
		p.ShowHeader = option.Some(false)
		if _, err := selectionContentRender(t, p); err != nil {
			t.Fatal(err)
		}
		if calls != 1 || renders != 0 {
			t.Fatal("hidden header changed factory/component laziness", calls, renders)
		}
	})
}

func TestSelectionContentSpanAndOriginAdoption(t *testing.T) {
	base := func(id string, selection RowSelection[summaryRecord, string]) Props[summaryRecord] {
		return Props[summaryRecord]{ID: id, Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Width: 320}}, RowSelection: selection}
	}
	t.Run("ordinary-zero-span-factory-only", func(t *testing.T) {
		calls, renders := 0, 0
		p := base("selection-content-zero", RowSelection[summaryRecord, string]{
			RenderCell: func(_ context.Context, _ bool, _ summaryRecord, _ int, _ content.Node) (content.Node, error) {
				calls++
				return content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { renders++; return nil })), nil
			},
			OnCell: func(context.Context, summaryRecord, int) (CellProps, error) {
				return CellProps{RowSpan: option.Some(0)}, nil
			},
		})
		if _, err := selectionContentRender(t, p); err != nil {
			t.Fatal(err)
		}
		if calls != 1 || renders != 0 {
			t.Fatal("ordinary zero span changed original factory/component order", calls, renders)
		}
	})
	t.Run("virtual-hidden-skips-factory-and-extra-adopts-once", func(t *testing.T) {
		var roles []Role
		p := base("selection-content-virtual-span", RowSelection[summaryRecord, string]{
			RenderCell: func(ctx context.Context, _ bool, _ summaryRecord, index int, origin content.Node) (content.Node, error) {
				if index != 0 {
					return content.Node{}, fmt.Errorf("hidden virtual factory ran for %d", index)
				}
				roles = append(roles, ContentRole(ctx))
				return origin, nil
			},
			OnCell: func(_ context.Context, _ summaryRecord, index int) (CellProps, error) {
				span := 0
				if index == 0 {
					span = 70
				}
				return CellProps{RowSpan: option.Some(span)}, nil
			},
		})
		p.Virtual, p.Scroll, p.DataSource = true, &ScrollConfig{X: 400, Y: 120}, virtualSSRRecords(50)
		body, err := selectionContentRender(t, p)
		if err != nil {
			t.Fatal(err)
		}
		if len(roles) != 1 || roles[0].Part != "selection-extra" || roles[0].PhysicalOwner == "" {
			t.Fatal("virtual spanning selection did not use one extra content owner", roles)
		}
		if got := len(selectionContentLiveInputs(cellPropsDocument(t, body), "checkbox", false)); got != 1 {
			t.Fatal("virtual hidden cells mounted controls", got)
		}
	})
	t.Run("unused-origin-does-not-mount", func(t *testing.T) {
		p := base("selection-content-unused", RowSelection[summaryRecord, string]{RenderCell: func(context.Context, bool, summaryRecord, int, content.Node) (content.Node, error) {
			return content.Text("Business content"), nil
		}})
		body, err := selectionContentRender(t, p)
		if err != nil {
			t.Fatal(err)
		}
		if len(selectionContentLiveInputs(cellPropsDocument(t, body), "checkbox", false)) != 0 {
			t.Fatal("unused body Origin mounted")
		}
	})
	t.Run("origin-can-only-be-adopted-once", func(t *testing.T) {
		p := base("selection-content-twice", RowSelection[summaryRecord, string]{RenderCell: func(_ context.Context, _ bool, _ summaryRecord, _ int, origin content.Node) (content.Node, error) {
			return content.View(element.New("span", element.Props{}, origin.Component(), origin.Component())), nil
		}})
		if _, err := selectionContentRender(t, p); err == nil {
			t.Fatal("one Origin rendered twice")
		}
	})
}

func TestSelectionContentTypedCloneRendererAndSelectedKeyReplay(t *testing.T) {
	selection := RowSelection[summaryRecord, string]{Selection: Selection[string]{TitleCheckboxProps: templ.Attributes{"title": "original"}},
		RenderCell: func(context.Context, bool, summaryRecord, int, content.Node) (content.Node, error) {
			return content.Text("typed"), nil
		},
		OnCell: func(context.Context, summaryRecord, int) (CellProps, error) {
			return CellProps{RowSpan: option.Some(2)}, nil
		},
	}
	p := Props[summaryRecord]{ID: "selection-content-contract", Pagination: false, DataSource: []summaryRecord{{Key: "a"}, {Key: "b"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, RowSelection: selection}
	copied, ok := clone(p).RowSelection.(RowSelection[summaryRecord, string])
	if !ok || copied.RenderCell == nil || copied.OnCell == nil {
		t.Fatal("clone erased typed selection callbacks")
	}
	selection.TitleCheckboxProps["title"] = "mutated"
	if copied.TitleCheckboxProps["title"] != "original" {
		t.Fatal("clone shares mutable selection props")
	}
	if _, _, err := renderSummaryTable(t, New(p)); err == nil {
		t.Fatal("Go RenderCell accepted without Renderer")
	}
	title := p
	title.RowSelection = Selection[string]{RenderColumnTitle: func(context.Context, content.Node) (content.Node, error) { return content.Text("title"), nil }}
	if _, _, err := renderSummaryTable(t, New(title)); err == nil {
		t.Fatal("Go title factory accepted without Renderer")
	}
	wrong := p
	wrong.RowSelection = RowSelection[advancedTreeRecord, string]{RenderCell: func(context.Context, bool, advancedTreeRecord, int, content.Node) (content.Node, error) {
		return content.Text("wrong record"), nil
	}}
	if _, err := selectionContentRender(t, wrong); err == nil {
		t.Fatal("wrong record type silently became a base selection")
	}
	conflict := p
	conflict.RowSelection = Selection[string]{ColumnTitle: content.Text("static"), RenderColumnTitle: func(context.Context, content.Node) (content.Node, error) { return content.Text("factory"), nil }}
	if _, err := selectionContentRender(t, conflict); err == nil {
		t.Fatal("conflicting static and function titles accepted")
	}

	var checked map[string]bool
	p.ID = "selection-content-replay"
	p.RowSelection = RowSelection[summaryRecord, string]{Selection: Selection[string]{Bind: state.Bind(state.New("selection-content-replay-keys", []string{"a"}))}, RenderCell: func(_ context.Context, selected bool, row summaryRecord, _ int, origin content.Node) (content.Node, error) {
		checked[row.Key] = selected
		return origin, nil
	}}
	r, err := NewRenderer("/selection-content/replay", p, RendererConfig[summaryRecord]{Version: "selection-content-v1"})
	if err != nil {
		t.Fatal(err)
	}
	checked = map[string]bool{}
	body, _, err := renderSummaryTable(t, r.Table())
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(checked, map[string]bool{"a": true, "b": false}) {
		t.Fatal("initial SSR did not preserve declared selected keys", checked)
	}
	wire, raw := advancedTableConfig(t, body)
	var seed struct{ State json.RawMessage }
	if err = run(t.Context(), "prepare", map[string]any{"config": raw, "prefix": wire.Prefix}, &seed); err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name, frame string
		want        map[string]bool
		invalid     bool
	}{
		{"absent", `{"expandedKeys":[]}`, nil, true},
		{"live-b", `{"expandedKeys":[],"selectedKeys":["b"]}`, map[string]bool{"a": false, "b": true}, false},
		{"empty", `{"expandedKeys":[],"selectedKeys":[]}`, map[string]bool{"a": false, "b": false}, false},
		{"null", `{"expandedKeys":[],"selectedKeys":null}`, map[string]bool{"a": false, "b": false}, false},
		{"wrong-key-codec", `{"expandedKeys":[],"selectedKeys":[17]}`, nil, true},
		{"wrong-shape", `{"expandedKeys":[],"selectedKeys":false}`, nil, true},
	} {
		t.Run(test.name, func(t *testing.T) {
			var request rendererRequest
			request.Version = "selection-content-v1"
			if err := json.Unmarshal(advancedComputedJSON(t, seed.State), &request.State); err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal(advancedComputedJSON(t, json.RawMessage(test.frame)), &request.RenderContext); err != nil {
				t.Fatal(err)
			}
			source := *r.source
			source.request = &request
			current := clone(r.props)
			current.renderer = &source
			checked = map[string]bool{}
			body, _, err := renderSummaryTable(t, New(current))
			if test.invalid {
				if err == nil {
					t.Fatal("invalid selectedKeys replay accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(checked, test.want) {
				t.Fatalf("stale selected content: %v, want %v", checked, test.want)
			}
			_, raw := advancedTableConfig(t, body)
			var config struct {
				RenderContext map[string]json.RawMessage `json:"renderContext"`
			}
			if err := json.Unmarshal(raw, &config); err != nil {
				t.Fatal(err)
			}
			if test.name == "null" && string(config.RenderContext["selectedKeys"]) != "null" {
				t.Fatal("nullable live selectedKeys lost its presence", string(raw))
			}
		})
	}
}
