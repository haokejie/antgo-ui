package config_test

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"testing"
)

func TestDropdownDefaultsSnapshotReplacementAndValidation(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:dropdown-default@1", Component: "Dropdown", Resolve: func(semantic.Info) semantic.Slots {
		t.Fatal("validation executed a semantic resolver")
		return semantic.Slots{}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:dropdown-default@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	for _, local := range []bool{false, true} {
		original := config.Props{Dropdown: &semantic.Config{Resolve: ref, Class: "dropdown-default", Style: semantic.Style{"padding": "3px"}, ClassNames: semantic.ClassNames{"itemTitle": "title"}, Styles: semantic.Styles{"itemIcon": {"color": "red"}}}}
		reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Dropdown == nil || current.Dropdown.Resolve != ref || current.Dropdown.ClassNames["itemTitle"] != "title" || current.Dropdown.Style["padding"] != "3px" || current.Dropdown.Styles["itemIcon"]["color"] != "red" {
				t.Fatal("Dropdown defaults lost or mutated")
			}
			current.Dropdown.ClassNames["itemTitle"], current.Dropdown.Style["padding"], current.Dropdown.Styles["itemIcon"]["color"] = "changed", "99px", "blue"
			next, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if next.Dropdown.ClassNames["itemTitle"] != "title" || next.Dropdown.Style["padding"] != "3px" || next.Dropdown.Styles["itemIcon"]["color"] != "red" {
				t.Fatal("returned Dropdown config was not detached")
			}
			return nil
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			if current.Dropdown == nil || current.Dropdown.Class != "" || current.Dropdown.Resolve.IsSet() || len(current.Dropdown.Style) != 0 || len(current.Dropdown.ClassNames) != 0 || len(current.Dropdown.Styles) != 0 {
				t.Fatal("empty Dropdown object failed to replace inherited defaults")
			}
			return nil
		})
		body := antgo.Group(reader, config.Provider(config.Props{Dropdown: &semantic.Config{}}, empty))
		page := antgo.PageProps{Config: original}
		if local {
			page.Config = config.Props{}
			body = config.Provider(original, body)
			original.Dropdown.Style["padding"] = "changed after construction"
		}
		if _, err = app.Prepare(t.Context(), page, body); err != nil {
			t.Fatal(err)
		}
	}
	wrong := ref
	wrong.Component = "Radio"
	for _, defaults := range []*semantic.Config{{ClassNames: semantic.ClassNames{"list": "bad"}}, {Resolve: wrong}} {
		calls := 0
		business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
		if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Dropdown: defaults}, Head: business}, business); err == nil || calls != 0 {
			t.Fatal("invalid Dropdown defaults reached business rendering", err, calls)
		}
	}
}
