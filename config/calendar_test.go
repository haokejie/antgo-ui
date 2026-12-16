package config_test

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestCalendarProviderSnapshotsSixPartsAndReplacesWholeObject(t *testing.T) {
	parts := []string{"root", "header", "body", "content", "item", "itemContent"}
	actual, expected := slices.Clone(configuration.CalendarSemanticParts()), slices.Clone(parts)
	slices.Sort(actual)
	slices.Sort(expected)
	if !slices.Equal(actual, expected) {
		t.Fatal(actual)
	}
	for _, local := range []bool{false, true} {
		defaults := &semantic.Config{Class: "provider-calendar", Style: semantic.Style{"width": "300px"}, ClassNames: semantic.ClassNames{}, Styles: semantic.Styles{}}
		for _, part := range parts {
			defaults.ClassNames[part], defaults.Styles[part] = "part-"+part, semantic.Style{"opacity": "0.7"}
		}
		read := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err != nil {
				return err
			}
			v := current.Calendar
			if v == nil || v.Class != "provider-calendar" || v.Style["width"] != "300px" {
				t.Fatal(v)
			}
			for _, part := range parts {
				if v.ClassNames[part] != "part-"+part || v.Styles[part]["opacity"] != "0.7" {
					t.Fatal(part, v)
				}
			}
			v.Style["width"], v.ClassNames["item"], v.Styles["itemContent"]["opacity"] = "1px", "mutated", "0"
			next, err := config.CurrentConfig(ctx)
			if err == nil && (next.Calendar.Style["width"] != "300px" || next.Calendar.ClassNames["item"] != "part-item" || next.Calendar.Styles["itemContent"]["opacity"] != "0.7") {
				t.Fatal("CurrentConfig exposed stored Calendar maps")
			}
			return err
		})
		empty := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
			current, err := config.CurrentConfig(ctx)
			if err == nil {
				v := current.Calendar
				if v == nil || v.Class != "" || len(v.Style) != 0 || len(v.ClassNames) != 0 || len(v.Styles) != 0 || v.Resolve.IsSet() {
					t.Fatal("empty Calendar object inherited prior fields", v)
				}
			}
			return err
		})
		var body templ.Component = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if err := read.Render(ctx, w); err != nil {
				return err
			}
			if err := config.Provider(config.Props{}, read).Render(ctx, w); err != nil {
				return err
			}
			return config.Provider(config.Props{Calendar: &semantic.Config{}}, empty).Render(ctx, w)
		})
		spec := protocol.ConfigSpec{}
		if local {
			body = config.Provider(config.Props{Calendar: defaults}, body)
		} else {
			encoded, err := configuration.EncodeProps(config.Props{Calendar: defaults})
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
		defaults.Style["width"], defaults.ClassNames["item"], defaults.Styles["itemContent"]["opacity"] = "2px", "after construction", "0"
		ctx, _, err := configuration.Initialize(render.WithScope(t.Context(), render.NewScope()), theme.Config{}, spec)
		if err != nil {
			t.Fatal(err)
		}
		if err = body.Render(ctx, io.Discard); err != nil {
			t.Fatal(err)
		}
	}
}

func TestCalendarProviderRejectsInvalidReferencesBeforeBusiness(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:calendar-defaults@1", Component: "Calendar", Resolve: func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:calendar-defaults@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := semanticstyles.WithRegistry(render.WithScope(t.Context(), render.NewScope()), registry)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	if err = config.Provider(config.Props{Calendar: &semantic.Config{Resolve: ref}}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		current, err := config.CurrentConfig(ctx)
		if err == nil && current.Calendar.Resolve != ref {
			t.Fatal("Calendar resolver reference changed")
		}
		return err
	})).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	wrongComponent, wrongRegistry := ref, ref
	wrongComponent.Component, wrongRegistry.Registry = "DatePicker", strings.Repeat("0", 64)
	for name, invalid := range map[string]*semantic.Config{
		"wrong component": {Resolve: wrongComponent}, "wrong registry": {Resolve: wrongRegistry},
		"unknown cell part": {ClassNames: semantic.ClassNames{"cell": "invalid"}}, "unknown popup part": {Styles: semantic.Styles{"popup.root": {"opacity": "0.7"}}},
		"invalid CSS": {Style: semantic.Style{"opacity": "0.7; color:red"}},
	} {
		t.Run(name, func(t *testing.T) {
			business := 0
			err := config.Provider(config.Props{Calendar: invalid}, templ.ComponentFunc(func(context.Context, io.Writer) error { business++; return nil })).Render(ctx, io.Discard)
			if err == nil || business != 0 || calls != 0 {
				t.Fatal(err, business, calls)
			}
		})
	}
}
