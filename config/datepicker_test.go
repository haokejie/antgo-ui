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

func TestDatePickerProviderSnapshotsElevenPartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "prefix", "input", "suffix", "popup.root", "popup.header", "popup.body", "popup.content", "popup.item", "popup.footer", "popup.container"}
	if !reflect.DeepEqual(configuration.DatePickerSemanticParts(), parts) {
		t.Fatal(configuration.DatePickerSemanticParts())
	}
	for _, local := range []bool{false, true} {
		defaults := &config.DatePickerConfig{Config: semantic.Config{Class: "provider-datepicker", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, Variant: config.Filled, SuffixIcon: content.Bool(false), ClearIcon: content.Text("Legacy clear"), AllowClear: config.InputClearOptions{ClearIcon: content.Text("Close"), Disabled: option.Some(false)}}
		for _, part := range parts {
			defaults.ClassNames[part], defaults.Styles[part] = "part-"+part, semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.DatePicker
			if v == nil || v.Class != "provider-datepicker" || v.Style["width"] != "240px" || v.Variant != config.Filled || v.SuffixIcon.Kind() != "bool" || v.SuffixIcon.BoolValue() || v.ClearIcon.TextValue() != "Legacy clear" {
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
			v.Style["width"], v.ClassNames["input"], v.Styles["popup.root"]["opacity"] = "1px", "mutated", "0"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.DatePicker.Style["width"] != "240px" || next.DatePicker.ClassNames["input"] != "part-input" || next.DatePicker.Styles["popup.root"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed mutable DatePicker maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.DatePicker
			if v == nil || v.Class != "" || len(v.Style) != 0 || len(v.ClassNames) != 0 || len(v.Styles) != 0 || v.Resolve.IsSet() || v.Variant != "" || v.AllowClear != nil || v.SuffixIcon.IsSet() || v.ClearIcon.IsSet() {
				t.Fatal("empty object inherited prior DatePicker fields", v)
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
			return config.Provider(config.Props{DatePicker: &config.DatePickerConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{DatePicker: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{DatePicker: defaults})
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
		defaults.Style["width"], defaults.ClassNames["input"], defaults.Styles["popup.root"]["opacity"] = "2px", "after construction", "0"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err := body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestDatePickerProviderPreservesClearUnionPresence(t *testing.T) {
	alias, err := configuration.EncodeDatePicker(&config.DatePickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "legacy-popup", "popup.header": "header"}}})
	if err != nil || alias.Semantic.ClassNames["popup.root"] != "legacy-popup" || alias.Semantic.ClassNames["popup.header"] != "header" {
		t.Fatal("popup alias was not canonicalized", alias, err)
	}
	if _, exists := alias.Semantic.ClassNames["popup"]; exists {
		t.Fatal("popup alias escaped into the strict wire parts")
	}
	if _, err := configuration.EncodeDatePicker(&config.DatePickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "legacy", "popup.root": "nested"}}}); err == nil {
		t.Fatal("simultaneous popup and popup.root declarations must be rejected")
	}
	for _, icon := range []content.Node{{}, content.Null(), content.Bool(false), content.Bool(true), content.Text(""), content.Text("Clear")} {
		encoded, err := configuration.EncodeDatePicker(&config.DatePickerConfig{SuffixIcon: icon, ClearIcon: icon})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeDatePicker(encoded)
		if err != nil || !reflect.DeepEqual(decoded.SuffixIcon, icon) || !reflect.DeepEqual(decoded.ClearIcon, icon) {
			t.Fatal("icon presence changed", icon, decoded, err)
		}
	}

	for _, clear := range []any{nil, false, true, config.InputClearOptions{}, config.InputClearOptions{Disabled: option.Some(false)}, config.InputClearOptions{ClearIcon: content.Null(), Disabled: option.Some(true)}} {
		encoded, err := configuration.EncodeDatePicker(&config.DatePickerConfig{AllowClear: clear})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeDatePicker(encoded)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(decoded.AllowClear, clear) {
			t.Fatal("clear union presence changed", clear, decoded.AllowClear)
		}
	}
	if v, err := configuration.EncodeDatePicker(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
	if v, err := configuration.DecodeDatePicker(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
}

func TestDatePickerProviderRejectsInvalidReferencesBeforeBusiness(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:datepicker-defaults@1", Component: "DatePicker", Resolve: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:datepicker-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	contentRegistry, err := content.NewRegistry(content.Definition{Name: "go:datepicker-clear@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := contentRegistry.Ref("go:datepicker-clear@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), contentRegistry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.DatePickerConfig{Config: semantic.Config{Resolve: ref}, SuffixIcon: content.Use(icon), ClearIcon: content.Use(icon), AllowClear: config.InputClearOptions{ClearIcon: content.Use(icon)}}
	if err := config.Provider(config.Props{DatePicker: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil {
			clear, ok := current.DatePicker.AllowClear.(config.InputClearOptions)
			if current.DatePicker.Resolve != ref || !ok || clear.ClearIcon.Reference() != icon || current.DatePicker.SuffixIcon.Reference() != icon || current.DatePicker.ClearIcon.Reference() != icon {
				t.Fatal("valid DatePicker references changed")
			}
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongRegistry, wrongIcon := ref, ref, icon
	wrongComponent.Component, wrongRegistry.Registry, wrongIcon.Registry = "Input", strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.DatePickerConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}}, "wrong registry": {Config: semantic.Config{Resolve: wrongRegistry}},
		"unknown part": {Config: semantic.Config{ClassNames: semantic.ClassNames{"clear": "invalid"}}}, "popup alias not exposed": {Config: semantic.Config{Styles: semantic.Styles{"popup": {"opacity": "0.7"}}}},
		"invalid style": {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}}, "invalid variant": {Variant: "invalid"},
		"unknown allowClear icon": {AllowClear: config.InputClearOptions{ClearIcon: content.Use(wrongIcon)}}, "unknown suffix": {SuffixIcon: content.Use(wrongIcon)}, "unknown legacy clear": {ClearIcon: content.Use(wrongIcon)}, "unregistered view": {SuffixIcon: content.View(templ.NopComponent)}, "null disabled": {AllowClear: config.InputClearOptions{Disabled: option.Null[bool]()}},
	} {
		t.Run(name, func(t *testing.T) {
			business := 0
			err := config.Provider(config.Props{DatePicker: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { business++; return nil })).Render(ctx, io.Discard)
			if err == nil || business != 0 || calls != 0 {
				t.Fatal(err, business, calls)
			}
		})
	}
}
