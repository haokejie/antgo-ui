package treeselect

import (
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestRenderMaxTagPlaceholderPreservesNumericValuesAndTagRole(t *testing.T) {
	var calls, rest int
	p := Props[[]int]{ID: "numeric", Multiple: true, MaxTagCount: 1, DefaultValue: option.Some([]int{1, 2, 3}),
		TreeData: []Node{{Value: 1, Title: content.Text("One")}, {Value: 2, Title: content.Text("Two"), Disabled: true}, {Value: 3, Title: content.Text("Three")}},
		RenderMaxTagPlaceholder: func(ctx context.Context, items []OmittedTag) (content.Node, error) {
			calls++
			if role, ok := ContentRole(ctx); !ok || role.Part != "rest" || role.Owner == "" {
				t.Fatalf("missing role %#v", role)
			}
			if len(items) != 2 || !items[0].Disabled || items[1].Disabled || items[0].Label.TextValue() != "Two" {
				t.Fatalf("wrong omitted values %#v", items)
			}
			for i, item := range items {
				var number int
				if err := item.Value.Decode(&number); err != nil || number != i+2 {
					t.Fatalf("value %d: %v", number, err)
				}
			}
			return content.Text("Two more"), nil
		},
		TagRender: func(_ context.Context, info TagRenderInfo) (content.Node, error) {
			if !info.IsMaxTag {
				return info.Label, nil
			}
			rest++
			if info.Closable || info.Disabled || info.OnClose != nil || !info.Value.IsUndefined() || info.Label.TextValue() != "Two more" {
				t.Fatalf("invalid rest tag %+v", info)
			}
			return content.Text("Collapsed tags"), nil
		}}
	renderer, err := NewRenderer("/queries/tree-rest", p, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := testRender(t, renderer.TreeSelect())
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || rest != 1 || !strings.Contains(body, ">Collapsed tags</span>") {
		t.Fatalf("rest rendering calls=%d,tag=%d", calls, rest)
	}
}
func TestRenderMaxTagPlaceholderRequiresRendererAndExclusiveDeclaration(t *testing.T) {
	p := Props[[]string]{ID: "tags", Multiple: true, MaxTagCount: 1, TreeData: testNodes(), RenderMaxTagPlaceholder: func(context.Context, []OmittedTag) (content.Node, error) { return content.Text("omitted"), nil }}
	if _, _, err := testRender(t, New(p)); err == nil || !strings.Contains(err.Error(), "NewRenderer") {
		t.Fatalf("missing renderer accepted: %v", err)
	}
	p.MaxTagPlaceholder = content.Text("duplicate")
	if _, _, err := testRender(t, New(p)); err == nil || !strings.Contains(err.Error(), "replaces") {
		t.Fatalf("conflicting placeholders accepted: %v", err)
	}
}
