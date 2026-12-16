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

func TestNotificationProviderSnapshotsAllPartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"list", "listContent", "wrapper", "root", "title", "description", "actions", "icon", "section", "close", "progress"}
	if !reflect.DeepEqual(configuration.NotificationSemanticParts(), parts) {
		t.Fatal("Notification semantic vocabulary changed", configuration.NotificationSemanticParts())
	}
	for _, local := range []bool{false, true} {
		defaults := &config.NotificationConfig{Config: semantic.Config{Class: "provider-notification", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, CloseIcon: content.Text("Close")}
		for _, part := range parts {
			defaults.ClassNames[part] = "part-" + part
			defaults.Styles[part] = semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			value := current.Notification
			if value == nil || value.Class != "provider-notification" || value.Style["width"] != "240px" || value.CloseIcon.TextValue() != "Close" {
				t.Fatal("Notification Provider values changed", value)
			}
			for _, part := range parts {
				if value.ClassNames[part] != "part-"+part || value.Styles[part]["opacity"] != "0.7" {
					t.Fatal("Notification semantic declaration was lost", part)
				}
			}
			value.Class, value.Style["width"], value.ClassNames["listContent"], value.Styles["progress"]["opacity"] = "changed", "1px", "changed", "0"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Notification.Class != "provider-notification" || next.Notification.Style["width"] != "240px" || next.Notification.ClassNames["listContent"] != "part-listContent" || next.Notification.Styles["progress"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed mutable Notification maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			value := current.Notification
			if value == nil || value.Class != "" || len(value.Style) != 0 || len(value.ClassNames) != 0 || len(value.Styles) != 0 || value.Resolve.IsSet() || value.CloseIcon.IsSet() {
				t.Fatal("empty Notification object did not replace inherited values", value)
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
			return config.Provider(config.Props{Notification: &config.NotificationConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Notification: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Notification: defaults})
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
		defaults.Style["width"], defaults.ClassNames["listContent"], defaults.Styles["progress"]["opacity"] = "2px", "after construction", "0"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestNotificationProviderPreservesCloseIconPresence(t *testing.T) {
	for _, node := range []content.Node{{}, content.Null(), content.Bool(false), content.Text(""), content.Number(0)} {
		encoded, err := configuration.EncodeNotification(&config.NotificationConfig{CloseIcon: node})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeNotification(encoded)
		if err != nil {
			t.Fatal(err)
		}
		if decoded.CloseIcon.IsSet() != node.IsSet() || decoded.CloseIcon.Kind() != node.Kind() || decoded.CloseIcon.TextValue() != node.TextValue() || decoded.CloseIcon.NumberValue() != node.NumberValue() || decoded.CloseIcon.BoolValue() != node.BoolValue() {
			t.Fatal("Notification close icon presence changed", node, decoded.CloseIcon)
		}
	}
	if value, err := configuration.EncodeNotification(nil); err != nil || value != nil {
		t.Fatal("absent Notification config became present", value, err)
	}
	if value, err := configuration.DecodeNotification(nil); err != nil || value != nil {
		t.Fatal("absent Notification defaults became present", value, err)
	}
}

func TestNotificationProviderRejectsInvalidReferencesAndPartsBeforeBusiness(t *testing.T) {
	resolverCalls, contentCalls := 0, 0
	semantics, err := semantic.NewRegistry(semantic.Definition{Name: "go:notification-defaults@1", Component: "Notification", Resolve: func(semantic.Info) semantic.Slots { resolverCalls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	resolver, err := semantics.Ref("go:notification-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	registry, err := content.NewRegistry(content.Definition{Name: "go:notification-close@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	closeRef, err := registry.Ref("go:notification-close@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), semantics), registry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.NotificationConfig{Config: semantic.Config{Resolve: resolver}, CloseIcon: content.Use(closeRef)}
	if err := config.Provider(config.Props{Notification: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && (current.Notification.Resolve != resolver || current.Notification.CloseIcon.Reference() != closeRef) {
			t.Fatal("valid Notification references changed")
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongResolver, wrongContent := resolver, resolver, closeRef
	wrongComponent.Component = "Image"
	wrongResolver.Registry, wrongContent.Registry = strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.NotificationConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}},
		"wrong registry":  {Config: semantic.Config{Resolve: wrongResolver}},
		"unknown part":    {Config: semantic.Config{ClassNames: semantic.ClassNames{"content": "invalid"}}},
		"unknown style":   {Config: semantic.Config{Styles: semantic.Styles{"popup.root": {"opacity": "0.7"}}}},
		"invalid style":   {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}},
		"unknown content": {CloseIcon: content.Use(wrongContent)},
		"unregistered Go": {CloseIcon: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { contentCalls++; return nil }))},
	} {
		t.Run(name, func(t *testing.T) {
			businessCalls := 0
			err := config.Provider(config.Props{Notification: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { businessCalls++; return nil })).Render(ctx, io.Discard)
			if err == nil || businessCalls != 0 || resolverCalls != 0 || contentCalls != 0 {
				t.Fatal("invalid Provider reached business or resolved registered content", err, businessCalls, resolverCalls, contentCalls)
			}
		})
	}
}
