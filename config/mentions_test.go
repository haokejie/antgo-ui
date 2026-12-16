package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestMentionsProviderSnapshotsFourPartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "textarea", "popup", "suffix"}
	if !reflect.DeepEqual(configuration.MentionsSemanticParts(), parts) {
		t.Fatal(configuration.MentionsSemanticParts())
	}
	for _, local := range []bool{false, true} {
		defaults := &config.MentionsConfig{Config: semantic.Config{Class: "provider-mentions", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, Variant: config.Filled, AllowClear: config.InputClearOptions{ClearIcon: content.Text("Close"), Disabled: option.Some(false)}}
		for _, part := range parts {
			defaults.ClassNames[part], defaults.Styles[part] = "part-"+part, semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.Mentions
			if v == nil || v.Class != "provider-mentions" || v.Style["width"] != "240px" || v.Variant != config.Filled {
				t.Fatal(v)
			}
			clear, ok := v.AllowClear.(config.InputClearOptions)
			if !ok || clear.ClearIcon.TextValue() != "Close" || !clear.Disabled.IsSet() || clear.Disabled.Or(true) {
				t.Fatal("clear object presence", v.AllowClear)
			}
			for _, part := range parts {
				if v.ClassNames[part] != "part-"+part || v.Styles[part]["opacity"] != "0.7" {
					t.Fatal(part, v)
				}
			}
			v.Style["width"], v.ClassNames["textarea"], v.Styles["popup"]["opacity"] = "1px", "mutated", "0"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Mentions.Style["width"] != "240px" || next.Mentions.ClassNames["textarea"] != "part-textarea" || next.Mentions.Styles["popup"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed mutable Mentions maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.Mentions
			if v == nil || v.Class != "" || len(v.Style) != 0 || len(v.ClassNames) != 0 || len(v.Styles) != 0 || v.Resolve.IsSet() || v.Variant != "" || v.AllowClear != nil {
				t.Fatal("empty object inherited prior Mentions fields", v)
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
			return config.Provider(config.Props{Mentions: &config.MentionsConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Mentions: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Mentions: defaults})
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
		defaults.Style["width"], defaults.ClassNames["textarea"], defaults.Styles["popup"]["opacity"] = "2px", "after construction", "0"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestMentionsProviderPreservesClearUnionPresence(t *testing.T) {
	for _, clear := range []any{nil, false, true, config.InputClearOptions{}, config.InputClearOptions{Disabled: option.Some(false)}, config.InputClearOptions{ClearIcon: content.Null(), Disabled: option.Some(true)}} {
		encoded, err := configuration.EncodeMentions(&config.MentionsConfig{AllowClear: clear})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeMentions(encoded)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(decoded.AllowClear, clear) {
			t.Fatal("clear union presence changed", clear, decoded.AllowClear)
		}
	}
	if v, err := configuration.EncodeMentions(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
	if v, err := configuration.DecodeMentions(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
}

func TestMentionsProviderRejectsInvalidReferencesBeforeBusiness(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:mentions-defaults@1", Component: "Mentions", Resolve: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:mentions-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	contentRegistry, err := content.NewRegistry(content.Definition{Name: "go:mentions-clear@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := contentRegistry.Ref("go:mentions-clear@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), contentRegistry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.MentionsConfig{Config: semantic.Config{Resolve: ref}, AllowClear: config.InputClearOptions{ClearIcon: content.Use(icon)}}
	if err := config.Provider(config.Props{Mentions: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil {
			clear, ok := current.Mentions.AllowClear.(config.InputClearOptions)
			if current.Mentions.Resolve != ref || !ok || clear.ClearIcon.Reference() != icon {
				t.Fatal("valid Mentions references changed")
			}
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongRegistry, wrongIcon := ref, ref, icon
	wrongComponent.Component, wrongRegistry.Registry, wrongIcon.Registry = "Input", strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.MentionsConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}}, "wrong registry": {Config: semantic.Config{Resolve: wrongRegistry}},
		"unknown part": {Config: semantic.Config{ClassNames: semantic.ClassNames{"input": "invalid"}}}, "unknown popup part": {Config: semantic.Config{Styles: semantic.Styles{"popup.root": {"opacity": "0.7"}}}},
		"invalid style": {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}}, "invalid variant": {Variant: "invalid"},
		"unknown icon": {AllowClear: config.InputClearOptions{ClearIcon: content.Use(wrongIcon)}}, "null disabled": {AllowClear: config.InputClearOptions{Disabled: option.Null[bool]()}},
	} {
		t.Run(name, func(t *testing.T) {
			business := 0
			err := config.Provider(config.Props{Mentions: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { business++; return nil })).Render(ctx, io.Discard)
			if err == nil || business != 0 || calls != 0 {
				t.Fatal(err, business, calls)
			}
		})
	}
}
