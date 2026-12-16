package cascader

import (
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestCascaderRenderMaxTagPlaceholderFeedsCustomTag(t *testing.T) {
	calls := 0
	rendered, err := NewRenderer[string]("/queries/cascader-rest", MultipleProps[string]{ID: "paths", Options: testOptions(), MaxTagCount: 1, ShowCheckedStrategy: ShowChild, DefaultValue: option.Some([][]string{{"root", "a"}, {"root", "b"}}),
		RenderMaxTagPlaceholder: func(ctx context.Context, items []OmittedTag) (content.Node, error) {
			calls++
			if len(items) != 1 {
				t.Fatalf("omitted paths %+v", items)
			}
			var path []string
			if err := items[0].Path.Decode(&path); err != nil || len(path) != 2 || path[1] != "b" {
				t.Fatalf("path %+v: %v", path, err)
			}
			return content.Text("One omitted"), nil
		},
		TagRender: func(ctx context.Context, info TagRenderInfo) (content.Node, error) {
			if !info.IsMaxTag {
				return info.Label, nil
			}
			if role, ok := ContentRole(ctx); !ok || role.Part != "rest" || info.Closable || info.Disabled || info.OnClose != nil || !info.Path.IsUndefined() || info.Label.TextValue() != "One omitted" {
				t.Fatalf("rest tag %+v", info)
			}
			return content.Text("Collapsed paths"), nil
		},
	}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := testRender(t, rendered.Cascader())
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || !strings.Contains(body, ">Collapsed paths</span>") {
		t.Fatalf("rest rendering calls=%d", calls)
	}
}
