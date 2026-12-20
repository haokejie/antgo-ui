package config_test

import (
	"bytes"
	"context"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func TestTokenBindingsShareInitialValuesWithRootAndProvider(t *testing.T) {
	type Design struct {
		Radius float64
		Motion bool
	}
	primary := state.New("brand", "#ce3ece")
	settings := state.New("settings", Design{Radius: 0, Motion: false})
	bindings := config.TokenBindings{
		"borderRadius": state.Field[float64](settings, state.Path("Radius")),
		"motion":       state.Field[bool](settings, state.Path("Motion")),
	}
	body := config.Provider(config.Props{ID: "preview", TokenBindings: bindings}, antgo.Text("preview"))
	delete(bindings, "motion")
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: config.Props{
		TokenBindings: config.TokenBindings{"colorPrimary": state.Bind(primary)},
	}}, body)
	if err != nil {
		t.Fatal(err)
	}
	var head, scripts bytes.Buffer
	if err = page.Head().Render(context.Background(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Scripts().Render(context.Background(), &scripts); err != nil {
		t.Fatal(err)
	}
	if strings.Count(head.String(), "--ant-color-primary:#ce3ece;") != 2 || !strings.Contains(head.String(), "--ant-border-radius:0px;") {
		t.Fatal("missing SSR values")
	}
	for _, key := range []string{`"colorPrimary":{"model":"brand","path":[]}`, `"borderRadius":{"model":"settings","path":["Radius"]}`, `"motion":{"model":"settings","path":["Motion"]}`} {
		if !strings.Contains(scripts.String(), key) {
			t.Errorf("missing binding %s", key)
		}
	}
}

func TestInvalidTokenBindingsFailBeforeRendering(t *testing.T) {
	color := state.Bind(state.New("brand", "#1677ff"))
	for _, props := range []config.Props{
		{TokenBindings: config.TokenBindings{"borderRadius": color}},
		{TokenBindings: config.TokenBindings{"unknown": color}},
		{TokenBindings: config.TokenBindings{"colorPrimary": nil}},
		{TokenBindings: config.TokenBindings{"colorPrimary": state.Field[string](state.New("map", map[string]string{}), state.Path("missing"))}},
		{TokenBindings: config.TokenBindings{"colorPrimary": color}, Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#123456"}}},
	} {
		if _, err := variantBody(t, config.Props{}, config.Provider(props)); err == nil {
			t.Fatal("invalid binding accepted")
		}
	}
}

func TestLiveThemeCannotRequestGoForInheritedEdits(t *testing.T) {
	brand := theme.Algorithm("go:brand@1")
	registry, err := theme.NewRegistry(theme.Definition{Name: brand, Derive: func(seed, prev theme.Token) (theme.Token, error) {
		return theme.Builtin(theme.DefaultAlgorithm, seed, prev)
	}})
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Algorithms: registry, ThemeEndpoint: "/theme"})
	if err != nil {
		t.Fatal(err)
	}
	root := antgo.PageProps{Config: config.Props{TokenBindings: config.TokenBindings{"colorPrimary": state.Bind(state.New("color", "#1677ff"))}}}
	for _, custom := range []theme.Config{
		{Algorithm: []theme.Algorithm{brand}},
		{Components: map[string]theme.Component{"Button": {Algorithms: []theme.Algorithm{brand}}}},
	} {
		child := func() error {
			_, err := app.Prepare(context.Background(), root, config.Provider(config.Props{Theme: &custom}, antgo.Text("child")))
			return err
		}
		if err := child(); err == nil || !strings.Contains(err.Error(), "live token bindings") {
			t.Fatalf("server algorithm in live scope: %v", err)
		}
		custom.Inherit = option.Some(false)
		if err := child(); err != nil {
			t.Fatalf("independent Go algorithm: %v", err)
		}
	}
}
