package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestTimePickerRenderedSemanticLayersMatchTheNativeWrapper(t *testing.T) {
	now, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12, Minute: 34, Second: 56})
	if err != nil {
		t.Fatal(err)
	}
	ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	p := timepicker.Props{ID: "timepicker-semantic-layers", Now: now, ClassNames: semantic.ClassNames{"root": "local-root", "input": "local-input"}, Style: semantic.Style{"opacity": "0.8"}, Styles: semantic.Styles{"popup.root": {"color": "rgb(30, 60, 90)", "opacity": "0.6"}}, PopupStyle: semantic.Style{"opacity": "0.9"}}
	provider := config.Props{DatePicker: &config.DatePickerConfig{Variant: config.Underlined}, TimePicker: &config.TimePickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "provider-root", "input": "provider-input"}, Style: semantic.Style{"opacity": "0.4"}, Styles: semantic.Styles{"root": {"opacity": "0.3"}, "popup.root": {"border": "3px solid red", "opacity": "0.4"}}}, Variant: config.Filled}}
	var body bytes.Buffer
	if err := config.Provider(provider, timepicker.New(p)).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing shared Picker descriptor")
	}
	var wire protocol.DatePickerConfig
	if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire); err != nil {
		t.Fatal(err)
	}
	if wire.Variant != "filled" || !wire.NeedConfirm {
		t.Fatal("TimePicker defaults were replaced by DatePicker defaults", wire.Variant, wire.NeedConfirm)
	}
	for _, state := range wire.Semantics {
		if state.ClassNames["root"] != "provider-root provider-root local-root" || state.ClassNames["input"] != "provider-input provider-input local-input" {
			t.Fatal("native outer and inner Provider layers were collapsed", state.ClassNames)
		}
		styles := map[string]semantic.Style{}
		for _, style := range state.Styles {
			styles[style.Part] = semantic.Style(style.Properties)
		}
		if styles["root"]["opacity"] != "0.8" || styles["popup.root"]["opacity"] != "0.9" || styles["popup.root"]["color"] != "rgb(30, 60, 90)" {
			t.Fatal(styles)
		}
		if _, present := styles["popup.root"]["border"]; present {
			t.Fatal("local popup dictionary inherited Provider border", styles["popup.root"])
		}
	}
}

func TestTimePickerProviderSnapshotsNinePartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "prefix", "input", "suffix", "popup.root", "popup.content", "popup.item", "popup.footer", "popup.container"}
	if !reflect.DeepEqual(configuration.TimePickerSemanticParts(), parts) {
		t.Fatal(configuration.TimePickerSemanticParts())
	}
	for _, local := range []bool{false, true} {
		defaults := &config.TimePickerConfig{Config: semantic.Config{Class: "provider-timepicker", Style: semantic.Style{"width": "240px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}, Variant: config.Filled, SuffixIcon: content.Bool(false), ClearIcon: content.Text("Legacy clear"), AllowClear: config.InputClearOptions{ClearIcon: content.Text("Close"), Disabled: option.Some(false)}}
		for _, part := range parts {
			defaults.ClassNames[part], defaults.Styles[part] = "part-"+part, semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.TimePicker
			if current.DatePicker == nil || current.DatePicker.Variant != config.Underlined {
				t.Fatal("DatePicker defaults must remain independent", current.DatePicker)
			}
			if v == nil || v.Class != "provider-timepicker" || v.Style["width"] != "240px" || v.Variant != config.Filled || v.SuffixIcon.Kind() != "bool" || v.SuffixIcon.BoolValue() || v.ClearIcon.TextValue() != "Legacy clear" {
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
			if err == nil && (next.TimePicker.Style["width"] != "240px" || next.TimePicker.ClassNames["input"] != "part-input" || next.TimePicker.Styles["popup.root"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed mutable TimePicker maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.TimePicker
			if v == nil || v.Class != "" || len(v.Style) != 0 || len(v.ClassNames) != 0 || len(v.Styles) != 0 || v.Resolve.IsSet() || v.Variant != "" || v.AllowClear != nil || v.SuffixIcon.IsSet() || v.ClearIcon.IsSet() {
				t.Fatal("empty object inherited prior TimePicker fields", v)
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
			return config.Provider(config.Props{TimePicker: &config.TimePickerConfig{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{TimePicker: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{TimePicker: defaults})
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
		body = config.Provider(config.Props{DatePicker: &config.DatePickerConfig{Variant: config.Underlined}}, body)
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

func TestTimePickerProviderPreservesClearUnionPresence(t *testing.T) {
	alias, err := configuration.EncodeTimePicker(&config.TimePickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "legacy-popup", "popup.content": "content"}}})
	if err != nil || alias.Semantic.ClassNames["popup.root"] != "legacy-popup" || alias.Semantic.ClassNames["popup.content"] != "content" {
		t.Fatal("popup alias was not canonicalized", alias, err)
	}
	if _, exists := alias.Semantic.ClassNames["popup"]; exists {
		t.Fatal("popup alias escaped into the strict wire parts")
	}
	if _, err := configuration.EncodeTimePicker(&config.TimePickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "legacy", "popup.root": "nested"}}}); err == nil {
		t.Fatal("simultaneous popup and popup.root declarations must be rejected")
	}
	for _, icon := range []content.Node{{}, content.Null(), content.Bool(false), content.Bool(true), content.Text(""), content.Text("Clear")} {
		encoded, err := configuration.EncodeTimePicker(&config.TimePickerConfig{SuffixIcon: icon, ClearIcon: icon})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeTimePicker(encoded)
		if err != nil || !reflect.DeepEqual(decoded.SuffixIcon, icon) || !reflect.DeepEqual(decoded.ClearIcon, icon) {
			t.Fatal("icon presence changed", icon, decoded, err)
		}
	}

	for _, clear := range []any{nil, false, true, config.InputClearOptions{}, config.InputClearOptions{Disabled: option.Some(false)}, config.InputClearOptions{ClearIcon: content.Null(), Disabled: option.Some(true)}} {
		encoded, err := configuration.EncodeTimePicker(&config.TimePickerConfig{AllowClear: clear})
		if err != nil {
			t.Fatal(err)
		}
		decoded, err := configuration.DecodeTimePicker(encoded)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(decoded.AllowClear, clear) {
			t.Fatal("clear union presence changed", clear, decoded.AllowClear)
		}
	}
	if v, err := configuration.EncodeTimePicker(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
	if v, err := configuration.DecodeTimePicker(nil); err != nil || v != nil {
		t.Fatal(v, err)
	}
}

func TestTimePickerProviderRejectsInvalidReferencesBeforeBusiness(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:timepicker-defaults@1", Component: "TimePicker", Resolve: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:timepicker-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	contentRegistry, err := content.NewRegistry(content.Definition{Name: "go:timepicker-clear@1", Content: templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })})
	if err != nil {
		t.Fatal(err)
	}
	icon, err := contentRegistry.Ref("go:timepicker-clear@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := contents.WithRegistry(semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry), contentRegistry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	valid := &config.TimePickerConfig{Config: semantic.Config{Resolve: ref}, SuffixIcon: content.Use(icon), ClearIcon: content.Use(icon), AllowClear: config.InputClearOptions{ClearIcon: content.Use(icon)}}
	if err := config.Provider(config.Props{TimePicker: valid}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil {
			clear, ok := current.TimePicker.AllowClear.(config.InputClearOptions)
			if current.TimePicker.Resolve != ref || !ok || clear.ClearIcon.Reference() != icon || current.TimePicker.SuffixIcon.Reference() != icon || current.TimePicker.ClearIcon.Reference() != icon {
				t.Fatal("valid TimePicker references changed")
			}
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongRegistry, wrongIcon := ref, ref, icon
	wrongComponent.Component, wrongRegistry.Registry, wrongIcon.Registry = "DatePicker", strings.Repeat("0", 64), strings.Repeat("0", 64)
	for name, invalid := range map[string]*config.TimePickerConfig{
		"wrong component": {Config: semantic.Config{Resolve: wrongComponent}}, "wrong registry": {Config: semantic.Config{Resolve: wrongRegistry}},
		"DatePicker header part": {Config: semantic.Config{Styles: semantic.Styles{"popup.header": {"opacity": "0.7"}}}}, "DatePicker body part": {Config: semantic.Config{ClassNames: semantic.ClassNames{"popup.body": "invalid"}}},
		"unknown part": {Config: semantic.Config{ClassNames: semantic.ClassNames{"clear": "invalid"}}}, "unknown popup style": {Config: semantic.Config{Styles: semantic.Styles{"popup": {"opacity": "0.7"}}}},
		"invalid style": {Config: semantic.Config{Style: semantic.Style{"opacity": "0.7; color:red"}}}, "invalid variant": {Variant: "invalid"},
		"unknown allowClear icon": {AllowClear: config.InputClearOptions{ClearIcon: content.Use(wrongIcon)}}, "unknown suffix": {SuffixIcon: content.Use(wrongIcon)}, "unknown legacy clear": {ClearIcon: content.Use(wrongIcon)}, "unregistered view": {SuffixIcon: content.View(templ.NopComponent)}, "null disabled": {AllowClear: config.InputClearOptions{Disabled: option.Null[bool]()}},
	} {
		t.Run(name, func(t *testing.T) {
			business := 0
			err := config.Provider(config.Props{TimePicker: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { business++; return nil })).Render(ctx, io.Discard)
			if err == nil || business != 0 || calls != 0 {
				t.Fatal(err, business, calls)
			}
		})
	}
}
