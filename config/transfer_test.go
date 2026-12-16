package config_test

import (
	"context"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func TestTransferProviderSnapshotsAllPartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "section", "header", "title", "body", "list", "item", "itemIcon", "itemContent", "footer", "actions", "source.section", "source.header", "source.title", "source.body", "source.list", "source.item", "source.itemIcon", "source.itemContent", "source.footer", "target.section", "target.header", "target.title", "target.body", "target.list", "target.item", "target.itemIcon", "target.itemContent", "target.footer"}
	if !reflect.DeepEqual(configuration.TransferSemanticParts(), parts) {
		t.Fatal("Transfer semantic vocabulary changed", configuration.TransferSemanticParts())
	}
	for _, local := range []bool{false, true} {
		defaults := &config.TransferConfig{Config: semantic.Config{Class: "provider-transfer", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, SelectionsIcon: content.Text("Close")}
		for _, part := range parts {
			defaults.ClassNames[part] = "part-" + part
			defaults.Styles[part] = semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			value := current.Transfer
			if value == nil || value.Class != "provider-transfer" || value.Style["width"] != "240px" || value.SelectionsIcon.TextValue() != "Close" {
				t.Fatal("Transfer Provider values changed", value)
			}
			for _, part := range parts {
				if value.ClassNames[part] != "part-"+part || value.Styles[part]["opacity"] != "0.7" {
					t.Fatal("Transfer semantic declaration was lost", part)
				}
			}
			value.Class, value.Style["width"], value.ClassNames["source.itemContent"], value.Styles["target.itemContent"]["opacity"] = "changed", "1px", "changed", "0"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Transfer.Class != "provider-transfer" || next.Transfer.Style["width"] != "240px" || next.Transfer.ClassNames["source.itemContent"] != "part-source.itemContent" || next.Transfer.Styles["target.itemContent"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed mutable Transfer maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			value := current.Transfer
			if value == nil || value.Class != "" || len(value.Style) != 0 || len(value.ClassNames) != 0 || len(value.Styles) != 0 || value.Resolve.IsSet() || value.SelectionsIcon.IsSet() {
				t.Fatal("empty Transfer object did not replace inherited values", value)
			}
			return nil
		})
		var body templ.Component = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if err := read.Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{}, read).Render(ctx, w); err != nil {
				return err
			}
			return config.Provider(config.Props{Transfer: &config.TransferConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Transfer: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Transfer: defaults})
			if err != nil {
				t.Fatal(err)
			}
			raw, err := protocol.Marshal("ConfigSpec", encoded)
			if err != nil {
				t.Fatal(err)
			}
			spec, err = protocol.Decode[protocol.ConfigSpec]("ConfigSpec", raw)
			if err != nil {
				t.Fatal(err)
			}
		}
		defaults.Style["width"], defaults.ClassNames["source.itemContent"], defaults.Styles["target.itemContent"]["opacity"] = "2px", "after construction", "0"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTransferProviderPreservesSelectionsIconPresence(t *testing.T) {
	for _, node := range []content.Node{{}, content.Null(), content.Bool(false), content.Text(""), content.Number(0)} {
		encoded, err := configuration.EncodeTransfer(&config.TransferConfig{SelectionsIcon: node})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeTransfer(encoded)
		if err != nil {
			t.Fatal(err)
		}
		if decoded.SelectionsIcon.IsSet() != node.IsSet() || decoded.SelectionsIcon.Kind() != node.Kind() || decoded.SelectionsIcon.TextValue() != node.TextValue() || decoded.SelectionsIcon.NumberValue() != node.NumberValue() || decoded.SelectionsIcon.BoolValue() != node.BoolValue() {
			t.Fatal("Transfer selections icon presence changed", node, decoded.SelectionsIcon)
		}
	}
	if value, err := configuration.EncodeTransfer(nil); err != nil || value != nil {
		t.Fatal("absent Transfer config became present", value, err)
	}
	if value, err := configuration.DecodeTransfer(nil); err != nil || value != nil {
		t.Fatal("absent Transfer defaults became present", value, err)
	}
}

func TestTransferProviderRejectsInvalidReferencesAndPartsBeforeBusiness(t *testing.T) {
	resolverCalls, contentCalls := 0, 0
	semantics, err := semantic.NewRegistry(semantic.Definition{Name: "go:transfer-defaults@1", Component: "Transfer", Resolve: func(semantic.Info) semantic.Slots { resolverCalls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	resolver, err := semantics.Ref("go:transfer-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	registry, err := content.NewRegistry(content.Definition{Name: "go:transfer-selections@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	closeRef, err := registry.Ref("go:transfer-selections@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), semantics), registry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.TransferConfig{Config: semantic.Config{Resolve: resolver}, SelectionsIcon: content.Use(closeRef)}
	if err := config.Provider(config.Props{Transfer: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && (current.Transfer.Resolve != resolver || current.Transfer.SelectionsIcon.Reference() != closeRef) {
			t.Fatal("valid Transfer references changed")
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongResolver, wrongContent := resolver, resolver, closeRef
	wrongComponent.Component = "Image"
	wrongResolver.Registry, wrongContent.Registry = strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.TransferConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}},
		"wrong registry":  {Config: semantic.Config{Resolve: wrongResolver}},
		"unknown part":    {Config: semantic.Config{ClassNames: semantic.ClassNames{"content": "invalid"}}},
		"unknown style":   {Config: semantic.Config{Styles: semantic.Styles{"popup.root": {"opacity": "0.7"}}}},
		"invalid style":   {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}},
		"unknown content": {SelectionsIcon: content.Use(wrongContent)},
		"unregistered Go": {SelectionsIcon: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil }))},
	} {
		t.Run(name, func(t *testing.T) {
			businessCalls := 0
			err := config.Provider(config.Props{Transfer: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { businessCalls++; return nil })).Render(ctx, io.Discard)
			if err == nil || businessCalls != 0 || resolverCalls != 0 || contentCalls != 0 {
				t.Fatal("invalid Provider reached business or resolved registered content", err, businessCalls, resolverCalls, contentCalls)
			}
		})
	}
}
