package config_test

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"testing"
)

func TestAlertDefaultsRejectInvalidBeforeChildRender(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil })
	cases := []*config.AlertConfig{{Variant: "solid"}, {Closable: option.Null[bool]()}, {Closable: option.Some(false), Close: &config.AlertCloseConfig{}}, {Close: &config.AlertCloseConfig{Attrs: map[string]string{"onclick": "bad"}}}, {Close: &config.AlertCloseConfig{Attrs: map[string]string{"data-antgo-root": "bad"}}}, {InfoIcon: content.View(templ.NopComponent)}}
	for _, v := range cases {
		_, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Alert: v}, child))
		if err == nil {
			t.Fatalf("accepted %#v", v)
		}
	}
	registry, err := content.NewRegistry(content.Definition{Name: "go:alert-icon@1", Content: templ.NopComponent})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:alert-icon@1")
	if err != nil {
		t.Fatal(err)
	}
	_, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Alert: &config.AlertConfig{InfoIcon: content.Use(ref)}}, alert.New(alert.Props{ShowIcon: option.Some(true)}), child))
	if err == nil {
		t.Fatal("unregistered content capability accepted")
	}
	if count != 0 {
		t.Fatal("invalid child ran", count)
	}
}
