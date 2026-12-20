package render_test

import (
	"testing"

	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/rendering"
)

func TestCollectionPolicyAndRequiredModes(t *testing.T) {
	for _, tc := range []struct {
		local, inherited rendering.Mode
		policy           render.ModePolicy
		want             rendering.Mode
	}{
		{"", "", render.CollectionMode(99, false), rendering.Server},
		{"", "", render.CollectionMode(100, false), rendering.Browser},
		{"", "", render.CollectionMode(1, true), rendering.Browser},
		{rendering.Auto, rendering.Browser, render.PreferServer, rendering.Server},
		{"", rendering.Server, render.BrowserOnly, rendering.Browser},
		{"", rendering.Browser, render.ServerOnly, rendering.Server},
		{rendering.Browser, "", render.ServerOnly, ""},
		{rendering.Server, "", render.BrowserOnly, ""},
		{"", "", 0, ""},
		{"", "typo", render.BrowserOnly, ""},
	} {
		got, err := render.ResolveMode(tc.local, tc.inherited, tc.policy)
		if got != tc.want || (err != nil) != (tc.want == "") {
			t.Errorf("%+v: got %q, %v", tc, got, err)
		}
	}
}
