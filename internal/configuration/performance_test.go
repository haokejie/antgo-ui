package configuration

import (
	"testing"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/theme"
)

func TestCurrentIsolatesAllMutableThemeData(t *testing.T) {
	cfg := theme.Config{
		Algorithm: []theme.Algorithm{theme.DefaultAlgorithm},
		CSSVar:    &theme.CSSVar{Key: "brand"},
		Token:     theme.Token{"colorPrimary": "#1677ff"},
		Components: map[string]theme.Component{
			"Button": {Token: theme.Token{"fontSize": 17}, Algorithms: []theme.Algorithm{theme.CompactAlgorithm}},
		},
	}
	ctx, m, err := Initialize(render.WithScope(t.Context(), render.NewScope()), cfg, protocol.ConfigSpec{}, true)
	if err != nil {
		t.Fatal(err)
	}
	r := m.records[RootScope]
	r.result.TokenWarnings = map[string][]string{"Button": {"warning"}}
	m.records[RootScope] = r
	a, err := Current(ctx)
	if err != nil {
		t.Fatal(err)
	}
	a.Effective.Algorithm[0] = theme.DarkAlgorithm
	a.Effective.CSSVar.Key = "modified"
	a.Effective.Token["colorPrimary"] = "red"
	a.Effective.Components["Button"].Algorithms[0] = theme.DarkAlgorithm
	a.Effective.Components["Button"].Token["fontSize"] = -1
	delete(a.Effective.Components, "Button")
	a.Components["Button"]["fontSize"] = -1
	a.Token["colorPrimary"] = "red"
	a.TokenWarnings["Button"][0] = "gone"
	b, err := Current(ctx)
	if err != nil {
		t.Fatal(err)
	}
	button := b.Effective.Components["Button"]
	if b.Effective.Algorithm[0] != theme.DefaultAlgorithm || b.Effective.CSSVar.Key != "brand" || b.Effective.Token["colorPrimary"] == "red" ||
		len(button.Algorithms) != 1 || button.Algorithms[0] != theme.CompactAlgorithm ||
		button.Token["fontSize"] == -1 || b.Components["Button"]["fontSize"] == -1 || b.Token["colorPrimary"] == "red" || b.TokenWarnings["Button"][0] != "warning" {
		t.Fatal("snapshot modified the authoritative theme")
	}
}

func TestOnlyPageThemesReferenceIdenticalResults(t *testing.T) {
	ctx, m, err := Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"first", "second", "different"} {
		c := theme.Config{}
		if id == "different" {
			c.Token = theme.Token{"borderRadius": 1}
		}
		if _, err = m.Register(ctx, id, c, protocol.ConfigSpec{}, true); err != nil {
			t.Fatal(err)
		}
	}
	page := m.All()
	from := page[2].ResultFrom
	if from == nil || (*from != RootScope && *from != "first") || page[2].Result != nil || page[3].Result == nil || page[3].ResultFrom != nil {
		t.Fatal("incorrect deduplication")
	}
	if m.records["second"].wire.Result == nil || m.records["second"].wire.ResultFrom != nil {
		t.Fatal("reference escaped the initial page")
	}
}
