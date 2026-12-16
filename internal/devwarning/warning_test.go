package devwarning

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/render"
	"reflect"
	"testing"
)

func TestAggregateDedupAndUsageBreakingKeepOwnErrorCache(t *testing.T) {
	var got []Message
	ctx := WithContext(context.Background(), true, func(w Message) { got = append(got, w) })
	Add(ctx, "A", "deprecated", "one", false)
	Add(ctx, "A", "deprecated", "one", false)
	Add(ctx, "A", "deprecated", "two", false)
	Add(ctx, "B", "deprecated", "three", false)
	Add(ctx, "A", "deprecated", "one", true)
	Add(ctx, "A", "deprecated", "one", true)
	Add(ctx, "A", "usage", "usage", false)
	Add(ctx, "A", "breaking", "breaking", false)
	if len(got) != 0 {
		t.Fatal("published before success")
	}
	Publish(ctx)
	if len(got) != 4 || got[0].Level != "warn" || !reflect.DeepEqual(got[0].Deprecated, map[string][]string{"A": {"one", "two"}, "B": {"three"}}) {
		t.Fatalf("bad aggregation: %+v", got)
	}
	for _, w := range got[1:] {
		if w.Level != "error" {
			t.Fatal("strict=false silenced non-deprecated warning")
		}
	}
	Publish(ctx)
	if len(got) != 4 {
		t.Fatal("published twice")
	}
}

func TestPreparedFiniteContentDefersPublicationButRetainsDescriptor(t *testing.T) {
	var got []Message
	scope := render.NewScope()
	ctx := WithContext(render.WithScope(context.Background(), scope), true, func(w Message) { got = append(got, w) })
	restore := scope.DeferStyles()
	descriptors := Add(ctx, "Avatar.Group", "deprecated", "hidden", true)
	restore()
	if len(descriptors) != 1 {
		t.Fatal(descriptors)
	}
	Publish(ctx)
	if len(got) != 0 {
		t.Fatal("prepared content published before activation", got)
	}
	Add(ctx, "Avatar", "breaking", "visible", true)
	Publish(ctx)
	if len(got) != 1 || got[0].Component != "Avatar" {
		t.Fatal(got)
	}
}
