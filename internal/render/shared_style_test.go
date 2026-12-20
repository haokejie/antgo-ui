package render_test

import (
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/render"
)

func TestSharedStylesExpandOnceAndPromoteDeferredUse(t *testing.T) {
	for range 2 {
		scope := render.NewScope()
		calls := 0
		build := func() string { calls++; return ".example{}" }
		end := scope.DeferStyles()
		if err := scope.RequireSharedStyle("sheet", build); err != nil {
			t.Fatal(err)
		}
		end()
		if len(scope.StyleElements("")) != 0 {
			t.Fatal("deferred sheet escaped")
		}
		for range 3 {
			if err := scope.RequireSharedStyle("sheet", build); err != nil {
				t.Fatal(err)
			}
		}
		if calls != 1 || strings.Count(string(scope.StyleElements("")), ".example{}") != 1 {
			t.Fatal("expected one expansion and one visible sheet per render")
		}
		if scope.RegisterSharedStyle("sheet", ".other{}") == nil {
			t.Fatal("conflicting shared style was accepted")
		}
		if scope.RegisterStyle("sheet", "owner", ".example{}") == nil {
			t.Fatal("shared style lost its ID reservation")
		}
	}
}
