package listy

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"strings"
	"testing"
)

func TestSSRSourceRolesPrepareGoContentOnceWithOriginalIndices(t *testing.T) {
	type item struct {
		ID    string `json:"id"`
		Group string `json:"group"`
	}
	for _, virtual := range []bool{false, true} {
		t.Run(fmt.Sprint(virtual), func(t *testing.T) {
			scope := render.NewScope()
			ctx := render.WithScope(t.Context(), scope)
			ctx, manager, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			seen := map[string]int{}
			indices := []int{}
			body := func(ctx context.Context) (content.Node, error) {
				role, ok := ContentRole(ctx)
				if !ok || role.Owner != "ssr-listy" || role.PhysicalOwner == "" {
					return content.Node{}, fmt.Errorf("missing source role")
				}
				seen[role.PhysicalOwner]++
				return content.View(config.Provider(config.Props{ID: role.PhysicalOwner + "-theme", Theme: &theme.Config{Token: theme.Token{"fontSize": 15}}}, input.New(input.Props{ID: role.PhysicalOwner + "-draft", Key: key.String(role.PhysicalOwner), Bind: state.Bind(state.New(role.PhysicalOwner+"-value", "seed"))}))), nil
			}
			p := Props[item]{ID: "ssr-listy", Items: []item{{"a", "first"}, {"b", "second"}, {"c", "first"}}, RowKey: "id", Virtual: option.Some(virtual), Height: option.Some(96.0), Sticky: true, ItemRender: func(ctx context.Context, _ item, index int) (content.Node, error) {
				indices = append(indices, index)
				return body(ctx)
			}, Group: &Group[item]{Key: func(v item) any { return v.Group }, Title: func(ctx context.Context, _ value.Value, _ []item) (content.Node, error) { return body(ctx) }}}
			var output bytes.Buffer
			if err = New(p).Render(ctx, &output); err != nil {
				t.Fatal(err)
			}
			if fmt.Sprint(indices) != "[0 1 2]" {
				t.Fatalf("source indices: %v", indices)
			}
			wantRoles := 5
			if virtual {
				wantRoles = 7
			}
			if len(seen) != wantRoles {
				t.Fatalf("source roles: %d", len(seen))
			}
			for owner, count := range seen {
				if count != 1 {
					t.Fatalf("source %s rendered %d times", owner, count)
				}
			}
			if len(scope.Models()) != wantRoles {
				t.Fatalf("inert source models missing from page scope: %d", len(scope.Models()))
			}
			scopes := manager.All()
			if len(scopes) != wantRoles+1 {
				t.Fatalf("source Provider scopes missing: %d", len(scopes))
			}
			for _, record := range scopes {
				if record.Definition.Id != configuration.RootScope && seen[record.Definition.Owner] != 1 {
					t.Fatalf("source scope owner: %s", record.Definition.Owner)
				}
			}
			if strings.Contains(output.String(), ` style="`) {
				t.Fatal("SSR emitted inline style")
			}
		})
	}
}

func TestIndexedRowKeyAndHorizontalVirtualList(t *testing.T) {
	scope := render.NewScope()
	ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), scope), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var indices []int
	p := Props[string]{ID: "wide", Items: []string{"x", "x"}, Virtual: option.Some(true), Height: option.Some(72.0), ScrollWidth: option.Some(800.0), RowHoverable: option.Some(false),
		RowKey:     func(_ string, index int) any { indices = append(indices, index); return index },
		ItemRender: func(_ context.Context, item string, _ int) (content.Node, error) { return content.Text(item), nil }}
	var body bytes.Buffer
	if err = New(p).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(indices) != "[0 1]" || !strings.Contains(body.String(), "data-antgo-listy-bar-x") || strings.Contains(body.String(), "ant-listy-hoverable") {
		t.Fatal("indexed keys or horizontal viewport did not match", indices)
	}
}
