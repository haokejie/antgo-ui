package selectbox

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"reflect"
	"slices"
	"testing"

	"github.com/a-h/templ"
)

func TestSelectSemanticsEnumerateIndependentResolvedProps(t *testing.T) {
	type label struct {
		Text string
		Meta map[string][]string
	}
	originalValue := []label{{Text: "A", Meta: map[string][]string{"tags": {"original"}}}}
	props := Props[[]label]{
		Size: config.Small, Style: semantic.Style{"color": "blue"},
		Styles: semantic.Styles{"input": {"height": "20px"}}, ClassNames: semantic.ClassNames{"input": "input"},
		PopupStyle: semantic.Style{"color": "red"}, Attrs: templ.Attributes{"title": "original"},
		Options:         []Option{{Value: "a", Label: content.Text("A"), Style: semantic.Style{"color": "green"}, Options: []Option{{Value: "b", Style: semantic.Style{"color": "purple"}}}}},
		TokenSeparators: []string{","}, OptionFilterProp: []string{"label"},
		AllowClear: &ClearOptions{Label: option.Some("original")},
		Value:      option.Some(originalValue), DefaultValue: option.Some(originalValue),
	}
	var providerCalls, localCalls []string
	check := func(info semantic.Info) Props[[]label] {
		p, ok := info.Props.(Props[[]label])
		if !ok {
			t.Fatalf("unexpected props type %T", info.Props)
		}
		if p.ID != "" || p.Size != config.Small || !p.Disabled.IsSet() {
			t.Fatalf("generated or unresolved props: %#v", p)
		}
		if p.Style["color"] != "blue" || p.Styles["input"]["height"] != "20px" || p.ClassNames["input"] != "input" || p.PopupStyle["color"] != "red" || p.Attrs["title"] != "original" || p.Options[0].Style["color"] != "green" || p.Options[0].Options[0].Style["color"] != "purple" || p.TokenSeparators.([]string)[0] != "," || p.OptionFilterProp[0] != "label" || p.AllowClear.(*ClearOptions).Label.Or("") != "original" {
			t.Fatal("Props leaked a previous resolver's mutation", p)
		}
		for _, value := range []option.Value[[]label]{p.Value, p.DefaultValue} {
			v, _ := value.Get()
			if v[0].Text != "A" || v[0].Meta["tags"][0] != "original" {
				t.Fatal("mutable value leaked", v)
			}
		}
		return p
	}
	mutate := func(p Props[[]label]) {
		p.Style["color"], p.Styles["input"]["height"], p.ClassNames["input"] = "black", "99px", "changed"
		p.PopupStyle["color"], p.Attrs["title"] = "black", "changed"
		p.Options[0].Style["color"], p.Options[0].Options[0].Style["color"] = "black", "black"
		p.Options[0].Options = nil
		p.TokenSeparators.([]string)[0], p.OptionFilterProp[0] = "!", "value"
		p.AllowClear.(*ClearOptions).Label = option.Some("changed")
		for _, value := range []option.Value[[]label]{p.Value, p.DefaultValue} {
			v, _ := value.Get()
			v[0].Text, v[0].Meta["tags"][0] = "changed", "changed"
		}
	}
	key := func(p Props[[]label]) string { return string(p.Variant) + ":" + p.Status }
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:select-independent@1", Component: "Select", Resolve: func(info semantic.Info) semantic.Slots {
		p := check(info)
		providerCalls = append(providerCalls, key(p))
		mutate(p)
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:select-independent@1")
	if err != nil {
		t.Fatal(err)
	}
	local := func(info semantic.Info) semantic.Slots {
		p := check(info)
		localCalls = append(localCalls, key(p))
		mutate(p)
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local"}}
	}
	states, selected, err := selectSemantics(semanticstyles.WithRegistry(t.Context(), registry), props, &semantic.Config{Resolve: ref}, local, false, true, true, config.Filled, []config.Variant{config.Outlined, config.Filled}, "warning", []string{"", "warning"})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"false:outlined:", "false:outlined:warning", "false:filled:", "false:filled:warning", "true:outlined:", "true:outlined:warning", "true:filled:", "true:filled:warning"}
	var keys []string
	for _, state := range states {
		keys = append(keys, state.Key)
	}
	if !reflect.DeepEqual(keys, want) || selected.Key != "true:filled:warning" || len(providerCalls) != len(want) || !reflect.DeepEqual(providerCalls, localCalls) {
		t.Fatalf("incorrect finite cases: %v, %s, provider %v/local %v", keys, selected.Key, providerCalls, localCalls)
	}
	check(semantic.Info{Props: func() Props[[]label] { p := props; p.Disabled = option.Some(false); return p }()})
}

func TestSelectSemanticsPreserveOrderedLayersAndAllParts(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:select-layers@1", Component: "Select", Resolve: func(semantic.Info) semantic.Slots {
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-callback"}, Styles: semantic.Styles{"root": {"color": "orange", "margin-left": "2px"}}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, _ := registry.Ref("go:select-layers@1")
	defaults := &semantic.Config{Resolve: ref, ClassNames: semantic.ClassNames{"root": "provider-static"}, Styles: semantic.Styles{"root": {"margin": "1px", "color": "red"}}, Style: semantic.Style{"color": "yellow", "padding": "3px"}}
	props := Props[string]{ClassNames: semantic.ClassNames{"root": "local-static"}, Styles: semantic.Styles{"root": {"margin": "4px", "padding-left": "5px"}}, Style: semantic.Style{"margin-top": "7px", "padding": "8px"}}
	local := func(semantic.Info) semantic.Slots {
		styles := semantic.Styles{}
		classes := semantic.ClassNames{}
		for _, part := range selectSemanticParts {
			styles[part] = semantic.Style{"color": ""}
			classes[part] = "callback"
		}
		styles["root"]["margin-right"] = "6px"
		classes["root"] = "local-callback"
		return semantic.Slots{Styles: styles, ClassNames: classes}
	}
	states, state, err := selectSemantics(semanticstyles.WithRegistry(t.Context(), registry), props, defaults, local, false, false, false, config.Outlined, []config.Variant{config.Outlined}, "", []string{""})
	if err != nil {
		t.Fatal(err)
	}
	if len(states) != 1 || state.ClassNames["root"] != "provider-static provider-callback local-static local-callback" {
		t.Fatal("incorrect class merge", state)
	}
	var root protocol.SemanticStyle
	for _, style := range state.Styles {
		if style.Part == "root" {
			root = style
		}
	}
	if !reflect.DeepEqual(root.Order, []string{"color", "margin", "margin-left", "padding", "padding-left", "margin-right", "margin-top"}) || !reflect.DeepEqual(root.Properties, map[string]string{"color": "", "margin": "4px", "margin-left": "2px", "padding": "8px", "padding-left": "5px", "margin-right": "6px", "margin-top": "7px"}) {
		t.Fatal("lost declaration slots, clearing or layer priority", root)
	}
	if len(state.Styles) != 13 {
		t.Fatal("missing semantic parts", state.Styles)
	}
	for _, part := range selectSemanticParts {
		if part != "root" && state.ClassNames[part] != "callback" {
			t.Fatal("part lost", part)
		}
	}
}

func TestSelectSemanticsDisabledAndMissingStateContracts(t *testing.T) {
	for _, tc := range []struct {
		name                       string
		base, conditional, initial bool
		want                       []bool
	}{
		{"fixed disabled", true, true, false, []bool{true}}, {"conditional", false, true, true, []bool{false, true}}, {"enabled", false, false, false, []bool{false}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var seen []bool
			states, selected, err := selectSemantics(t.Context(), Props[string]{}, nil, func(info semantic.Info) semantic.Slots {
				seen = append(seen, info.Props.(Props[string]).Disabled.Or(false))
				return semantic.Slots{}
			}, tc.base, tc.conditional, tc.initial, config.Filled, []config.Variant{config.Filled}, "success", []string{"success"})
			if err != nil || !reflect.DeepEqual(seen, tc.want) || len(states) != len(tc.want) || selected.Key == "" {
				t.Fatal(states, selected, seen, err)
			}
		})
	}
	for name, variants := range map[string][]config.Variant{"missing": nil, "no selected": {config.Filled}, "duplicate": {config.Outlined, config.Outlined}} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := selectSemantics(t.Context(), Props[string]{}, nil, nil, false, false, false, config.Outlined, variants, "", []string{""}); err == nil {
				t.Fatal("invalid finite state set accepted")
			}
		})
	}
}

func TestSelectSemanticsValidateEverySourceLayerAndRegistry(t *testing.T) {
	for name, slots := range map[string]semantic.Slots{
		"unknown part":     {ClassNames: semantic.ClassNames{"missing": "bad"}},
		"invalid property": {Styles: semantic.Styles{"root": {"not valid": "red"}}},
		"invalid value":    {Styles: semantic.Styles{"input": {"color": "red;display:none"}}},
	} {
		for _, layer := range []string{"provider static", "local static", "provider callback", "local callback"} {
			t.Run(name+"/"+layer, func(t *testing.T) {
				ctx := t.Context()
				defaults := &semantic.Config{}
				props := Props[string]{}
				var local semantic.Resolver
				switch layer {
				case "provider static":
					defaults.ClassNames, defaults.Styles = slots.ClassNames, slots.Styles
				case "local static":
					props.ClassNames, props.Styles = slots.ClassNames, slots.Styles
				case "local callback":
					local = func(semantic.Info) semantic.Slots { return slots }
				case "provider callback":
					registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:select-invalid@1", Component: "Select", Resolve: func(semantic.Info) semantic.Slots { return slots }})
					if err != nil {
						t.Fatal(err)
					}
					defaults.Resolve, err = registry.Ref("go:select-invalid@1")
					if err != nil {
						t.Fatal(err)
					}
					ctx = semanticstyles.WithRegistry(ctx, registry)
				}
				if _, _, err := selectSemantics(ctx, props, defaults, local, false, false, false, config.Outlined, []config.Variant{config.Outlined}, "", []string{""}); err == nil {
					t.Fatal("invalid semantic layer accepted")
				}
			})
		}
	}
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:select-wrong@1", Component: "Button", Resolve: func(semantic.Info) semantic.Slots { return semantic.Slots{} }})
	if err != nil {
		t.Fatal(err)
	}
	wrong, _ := registry.Ref("go:select-wrong@1")
	for _, ctx := range []context.Context{t.Context(), semanticstyles.WithRegistry(t.Context(), registry)} {
		if _, _, err := selectSemantics(ctx, Props[string]{}, &semantic.Config{Resolve: wrong}, nil, false, false, false, config.Outlined, []config.Variant{config.Outlined}, "", []string{""}); err == nil {
			t.Fatal("wrong or missing registry accepted")
		}
	}
}

func TestSelectSemanticSnapshotsKeepNilAndEmptyPresence(t *testing.T) {
	for _, empty := range []bool{false, true} {
		props := Props[map[string]any]{}
		if empty {
			props.Style = semantic.Style{}
			props.ClassNames = semantic.ClassNames{}
			props.Styles = semantic.Styles{"input": nil}
			props.Options = []Option{}
			props.TokenSeparators = []string{}
			props.OptionFilterProp = []string{}
			props.Value = option.Some(map[string]any{})
		} else {
			props.Value = option.Null[map[string]any]()
		}
		copy := cloneSelectSemanticProps(props)
		if (copy.Style == nil) != !empty || (copy.ClassNames == nil) != !empty || (copy.Options == nil) != !empty || (copy.TokenSeparators == nil) != !empty || (copy.OptionFilterProp == nil) != !empty || copy.Value.IsNull() != !empty {
			t.Fatal("presence lost", empty, copy)
		}
		if empty {
			if _, ok := copy.Styles["input"]; !ok || copy.Styles["input"] != nil {
				t.Fatal("nil nested style changed")
			}
		}
	}
	want := []string{"root", "prefix", "suffix", "input", "placeholder", "content", "item", "itemContent", "itemRemove", "clear", "popup.root", "popup.list", "popup.listItem"}
	if !slices.Equal(selectSemanticParts, want) {
		t.Fatal("parts changed", selectSemanticParts)
	}
}
