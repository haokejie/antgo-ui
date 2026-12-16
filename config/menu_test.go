package config_test

import (
	"context"
	"io"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestMenuProviderInheritanceReplacementAndSnapshot(t *testing.T) {
	registry, err := content.NewRegistry(content.Definition{Name: "go:menu-expand@1", Root: element.HTML("span")})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := registry.Ref("go:menu-expand@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		props := config.Props{Menu: &config.MenuConfig{Config: semantic.Config{Class: "menu-provider", ClassNames: semantic.ClassNames{"subMenu.itemTitle": "group-title"}, Styles: semantic.Styles{"popup.root": {"color": "red"}}}, ExpandIcon: icon}}
		reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Menu == nil || current.Menu.Class != "menu-provider" || current.Menu.ClassNames["subMenu.itemTitle"] != "group-title" || current.Menu.Styles["popup.root"]["color"] != "red" || current.Menu.ExpandIcon != icon {
				t.Fatal("Menu defaults were not inherited")
			}
			current.Menu.ClassNames["subMenu.itemTitle"], current.Menu.Styles["popup.root"]["color"] = "changed", "blue"
			current.Menu.ExpandIcon.Name = "changed"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Menu.ClassNames["subMenu.itemTitle"] != "group-title" || next.Menu.Styles["popup.root"]["color"] != "red" || next.Menu.ExpandIcon != icon {
				t.Fatal("Menu defaults leaked mutable references")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Menu == nil || current.Menu.Class != "" || len(current.Menu.ClassNames) != 0 || len(current.Menu.Styles) != 0 || current.Menu.ExpandIcon != (content.Ref{}) {
				t.Fatal("empty Menu object did not replace inherited defaults")
			}
			return nil
		})
		page := antgo.PageProps{Config: props}
		body := antgo.Group(reader, config.Provider(config.Props{Menu: &config.MenuConfig{}}, empty))
		if local {
			page.Config = config.Props{}
			body = config.Provider(props, body)
			props.Menu.ClassNames["subMenu.itemTitle"] = "changed after construction"
		}
		if _, err = app.Prepare(t.Context(), page, body); err != nil {
			t.Fatal(err)
		}
	}
}

func TestMenuProviderRejectsInvalidCapabilitiesBeforeBusiness(t *testing.T) {
	registry, err := content.NewRegistry(content.Definition{Name: "go:menu-plain@1", Content: antgo.Text("plain")})
	if err != nil {
		t.Fatal(err)
	}
	plain, err := registry.Ref("go:menu-plain@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Contents: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, defaults := range []*config.MenuConfig{
		{Config: semantic.Config{ClassNames: semantic.ClassNames{"unknown": "invalid"}}},
		{Config: semantic.Config{Styles: semantic.Styles{"subMenu.unknown": {"color": "red"}}}},
		{ExpandIcon: plain},
	} {
		calls := 0
		business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Menu: defaults}, Head: business}, business); err == nil || calls != 0 {
			t.Fatal("invalid Menu capability reached business rendering", err, calls)
		}
	}
}
