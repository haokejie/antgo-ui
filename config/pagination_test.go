package config_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"testing"

	"github.com/a-h/templ"
)

func TestPaginationProviderKeepsFalseZeroAndWholeObjectReplacement(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	props := config.Props{Pagination: &config.PaginationConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"item": "original"}}, ShowSizeChanger: option.Some(false), TotalBoundaryShowSizeChanger: option.Some(0.0)}}
	reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Pagination
		if p == nil || p.ShowSizeChanger.Or(true) || p.TotalBoundaryShowSizeChanger.Or(50) != 0 || p.ClassNames["item"] != "original" {
			t.Fatal("pagination defaults lost explicit values")
		}
		p.ClassNames["item"] = "mutated"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Pagination.ClassNames["item"] != "original" {
			t.Fatal("returned pagination defaults share mutable state")
		}
		return nil
	})
	empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Pagination
		if p == nil || p.ShowSizeChanger.IsSet() || p.TotalBoundaryShowSizeChanger.IsSet() || len(p.ClassNames) != 0 {
			t.Fatal("empty pagination object did not replace inherited defaults")
		}
		return nil
	})
	body := config.Provider(props, antgo.Group(reader, config.Provider(config.Props{Pagination: &config.PaginationConfig{}}, empty)))
	props.Pagination.ClassNames["item"] = "changed after construction"
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, body); err != nil {
		t.Fatal(err)
	}
}
