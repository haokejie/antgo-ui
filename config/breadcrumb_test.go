package config_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"testing"

	"github.com/a-h/templ"
)

func TestBreadcrumbDefaultsSnapshotReplacementAndAdmission(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	defaults := config.Props{Breadcrumb: &config.BreadcrumbConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"item": "original"}}, Separator: content.Text(">"), DropdownIcon: content.Null()}}
	reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if current.Breadcrumb == nil || current.Breadcrumb.ClassNames["item"] != "original" || current.Breadcrumb.Separator.TextValue() != ">" || !current.Breadcrumb.DropdownIcon.IsSet() || !current.Breadcrumb.DropdownIcon.IsNullish() {
			t.Fatal("Breadcrumb defaults lost presence or snapshot isolation")
		}
		current.Breadcrumb.ClassNames["item"] = "mutation"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Breadcrumb.ClassNames["item"] != "original" {
			t.Fatal("returned defaults share mutable state")
		}
		return nil
	})
	empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if current.Breadcrumb == nil || len(current.Breadcrumb.ClassNames) != 0 || current.Breadcrumb.Separator.IsSet() || current.Breadcrumb.DropdownIcon.IsSet() {
			t.Fatal("empty defaults failed to replace parent object")
		}
		return nil
	})
	body := config.Provider(defaults, antgo.Group(reader, config.Provider(config.Props{Breadcrumb: &config.BreadcrumbConfig{}}, empty)))
	defaults.Breadcrumb.ClassNames["item"] = "changed after declaration"
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, body); err != nil {
		t.Fatal(err)
	}
	calls := 0
	business := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	bad := config.Props{Breadcrumb: &config.BreadcrumbConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"invalid": "bad"}}}}
	if _, err = app.Prepare(t.Context(), antgo.PageProps{Config: bad, Head: business}, business); err == nil || calls != 0 {
		t.Fatal("invalid Breadcrumb config reached business rendering", err, calls)
	}
}
