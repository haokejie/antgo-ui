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

func TestPopconfirmDefaultsKeepFalseEmptyAndReplaceWholeObject(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	defaults := config.Props{Popconfirm: &config.PopconfirmConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"icon": "original"}}, Arrow: option.Some(false), PointAtCenter: option.Some(true), Trigger: []string{}, MouseEnterDelay: option.Some(0.0)}}
	reader := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Popconfirm
		if p == nil || p.Arrow.Or(true) || !p.PointAtCenter.Or(false) || p.Trigger == nil || len(p.Trigger) != 0 || p.MouseEnterDelay.Or(1) != 0 || p.ClassNames["icon"] != "original" {
			t.Fatal("Popconfirm defaults lost explicit values")
		}
		p.ClassNames["icon"] = "mutation"
		next, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if next.Popconfirm.ClassNames["icon"] != "original" {
			t.Fatal("returned defaults share mutable state")
		}
		return nil
	})
	empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		p := current.Popconfirm
		if p == nil || p.Arrow.IsSet() || p.Trigger != nil || len(p.ClassNames) != 0 {
			t.Fatal("empty Popconfirm object failed to replace parent defaults")
		}
		return nil
	})
	body := config.Provider(defaults, antgo.Group(reader, config.Provider(config.Props{Popconfirm: &config.PopconfirmConfig{}}, empty)))
	defaults.Popconfirm.ClassNames["icon"] = "changed after construction"
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, body); err != nil {
		t.Fatal(err)
	}
}
