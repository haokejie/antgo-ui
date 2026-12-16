package config_test

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	tagcomponent "github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"io"
	"testing"
)

func TestTagDefaultsRejectUnsafeCloseAttributesAndOpaqueRootReferences(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	for _, attrs := range []map[string]string{{"onclick": "alert(1)"}, {"data-antgo-theme": "wrong"}, {"aria-label\" x": "bad"}} {
		if _, err := configuration.DecodeTag(&protocol.TagDefaults{CloseAttrs: attrs}); err == nil {
			t.Fatal("wire accepted unsafe attributes", attrs)
		}
		app, err := antgo.New(antgo.Options{})
		if err != nil {
			t.Fatal(err)
		}
		if _, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Tag: &config.TagConfig{CloseAttrs: attrs}}, child)); err == nil {
			t.Fatal("Go accepted unsafe attributes", attrs)
		}
	}
	if calls != 0 {
		t.Fatal("invalid defaults invoked child", calls)
	}
	registry, err := content.NewRegistry(content.Definition{Name: "go:plain@1", Content: child})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := registry.Ref("go:plain@1")
	app, err := antgo.New(antgo.Options{Contents: registry})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = app.Prepare(context.Background(), antgo.PageProps{}, config.Provider(config.Props{Tag: &config.TagConfig{CloseRenderer: ref}}, tagcomponent.New(tagcomponent.Props{}, child))); err == nil {
		t.Fatal("opaque ref acquired native root capability")
	}
	if calls != 0 {
		t.Fatal("invalid root capability invoked content", calls)
	}
}
