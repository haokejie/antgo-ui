package input_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func prepare(t *testing.T, options antgo.Options, root config.Props, body templ.Component) (string, protocol.InputConfig, error) {
	t.Helper()
	app, err := antgo.New(options)
	if err != nil {
		return "", protocol.InputConfig{}, err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: root}, body)
	if err != nil {
		return "", protocol.InputConfig{}, err
	}
	var out bytes.Buffer
	if err = page.Body().Render(context.Background(), &out); err != nil {
		return "", protocol.InputConfig{}, err
	}
	s := out.String()
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(s)
	if len(match) != 2 {
		t.Fatal("Input descriptor missing", s)
	}
	var wire protocol.InputConfig
	err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &wire)
	return s, wire, err
}

func TestBareAndAffixPresenceUsesLogicalContentOnce(t *testing.T) {
	for _, tc := range []struct {
		name   string
		prefix any
		clear  any
		affix  bool
	}{
		{"undefined", nil, nil, false}, {"null", content.Null(), nil, false}, {"zero", content.Number(0), nil, true},
		{"false", content.Bool(false), nil, false}, {"empty", content.Text(""), nil, false},
		{"true", content.Bool(true), nil, true}, {"fragment", content.View(antgo.Group()), nil, true},
		{"clear-object", nil, input.ClearOptions{}, true}, {"clear-false", nil, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ID: "value", Prefix: tc.prefix, AllowClear: tc.clear}))
			if err != nil {
				t.Fatal(err)
			}
			if wire.Affix != tc.affix || strings.Contains(s, `id="value-root"`) != tc.affix {
				t.Fatal(s)
			}
			if strings.Count(s, `id="value"`) != 1 || strings.Count(s, `data-antgo-component="input"`) != 1 {
				t.Fatal(s)
			}
			if !tc.affix && !strings.HasPrefix(s, "<input ") {
				t.Fatal("bare Input gained a wrapper", s)
			}
		})
	}
	calls := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { calls++; return antgo.Text("once").Render(ctx, w) })
	if _, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{Prefix: child})); err != nil {
		t.Fatal(err)
	}
	if calls != 1 {
		t.Fatal("slot reexecuted", calls)
	}
}

func TestSemanticRawPropsFiniteDisabledAndSnapshots(t *testing.T) {
	local := input.Props{ID: "raw", DisabledWhen: state.Truth(state.New("disabled", false)), ClassNames: semantic.ClassNames{"input": "source"}, Styles: semantic.Styles{"input": {"color": "red"}}}
	var providerStates, localStates []bool
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:input-test@1", Component: "Input", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.Props)
		if p.Variant != "" || p.Status != "" || p.Size != "small" || p.AllowClear != nil {
			t.Errorf("effective variant or default leaked into raw props: %+v", p)
		}
		providerStates = append(providerStates, p.Disabled.Or(false))
		p.ClassNames["input"] = "mutated"
		p.Styles["input"]["color"] = "black"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:input-test@1")
	if err != nil {
		t.Fatal(err)
	}
	local.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.Props)
		if p.ClassNames["input"] != "source" || p.Styles["input"]["color"] != "red" {
			t.Error("provider mutation leaked")
		}
		localStates = append(localStates, p.Disabled.Or(false))
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local"}}
	}
	description := input.New(local)
	local.ClassNames["input"] = "late"
	local.Styles["input"]["color"] = "blue"
	_, wire, err := prepare(t, antgo.Options{Semantics: registry}, config.Props{Variant: config.Filled, ComponentSize: config.Small, Input: &config.InputConfig{Config: semantic.Config{Resolve: ref}, AllowClear: true}}, description)
	if err != nil {
		t.Fatal(err)
	}
	if len(wire.Semantics) != 2 || !wire.AllowClear || wire.Semantics[0].ClassNames["input"] != "source" {
		t.Fatal(wire)
	}
	if fmt.Sprint(providerStates) != "[false true]" || fmt.Sprint(localStates) != "[false true]" {
		t.Fatal(providerStates, localStates)
	}
}

func TestBareRootStyleMergesAfterInputAndPreservesDeclarationOrder(t *testing.T) {
	_, wire, err := prepare(t, antgo.Options{}, config.Props{Input: &config.InputConfig{Config: semantic.Config{Style: semantic.Style{"padding": "7px", "color": "green"}}}}, input.New(input.Props{Styles: semantic.Styles{"input": {"padding-left": "9px", "color": "red"}, "root": {"padding-left": "11px"}}, Style: semantic.Style{"color": "blue"}}))
	if err != nil {
		t.Fatal(err)
	}
	root := wire.Semantics[0].Styles[0]
	if root.Part != "root" || root.Properties["color"] != "blue" || root.Properties["padding-left"] != "11px" || root.Properties["padding"] != "7px" {
		t.Fatal(root)
	}
	if fmt.Sprint(root.Order) != "[color padding-left padding]" {
		t.Fatal(root.Order)
	}
	if len(wire.Semantics[0].Styles[1].Properties) != 0 {
		t.Fatal("same-element input declarations applied twice")
	}
}

func TestProviderClearFallbackCountAndAutoComplete(t *testing.T) {
	for _, tc := range []struct {
		name  string
		local any
		clear bool
		icon  string
	}{
		{"inherit", nil, false, ""}, {"false", false, false, ""}, {"true", true, false, ""},
		{"override-disabled", input.ClearOptions{Disabled: option.Some(false)}, true, ">PROVIDER</button>"},
		{"null-icon", input.ClearOptions{ClearIcon: content.Null(), Disabled: option.Some(false)}, true, `data-icon="close-circle"`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, wire, err := prepare(t, antgo.Options{}, config.Props{Input: &config.InputConfig{AllowClear: config.InputClearOptions{ClearIcon: content.Text("PROVIDER"), Disabled: option.Some(true)}, AutoComplete: option.Some("email")}}, input.New(input.Props{AllowClear: tc.local, ShowCount: true, MaxLength: option.Some(3), DefaultValue: option.Some("A😀B")}))
			if err != nil {
				t.Fatal(err)
			}
			if wire.AllowClear != tc.clear || strings.Contains(s, `data-antgo-part="input-clear-icon"`) != tc.clear || !strings.Contains(s, `autocomplete="email"`) || !strings.Contains(s, `>4 / 3</span>`) {
				t.Fatal(s)
			}
			if tc.icon != "" && !strings.Contains(s, tc.icon) {
				t.Fatal(s)
			}
		})
	}
}

func TestRejectsUnknownPartsUnsafeStyleAndInvalidUnions(t *testing.T) {
	for _, p := range []input.Props{{Styles: semantic.Styles{"unknown": {"color": "red"}}}, {Style: semantic.Style{"color": "red;display:none"}}, {AllowClear: "yes"}, {Prefix: "text-without-node"}, {AutoComplete: option.Null[string]()}, {AutoComplete: option.Some("email"), Attrs: templ.Attributes{"autocomplete": "off"}}} {
		if _, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(p)); err == nil {
			t.Fatalf("invalid input accepted: %+v", p)
		}
	}
}

func TestSemanticStructuralClassesRetainVisibilityAndSpacing(t *testing.T) {
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{ID: "aliases", DefaultValue: option.Some("value"), AllowClear: true, ShowCount: true, ClassNames: semantic.ClassNames{"clear": "ant-input-clear-icon-hidden ant-input-clear-icon-has-suffix", "count": "ant-input-show-count-has-suffix"}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, expected := range []string{`data-antgo-clear-hidden="true"`, `data-antgo-clear-has-suffix="true"`, `data-antgo-count-has-suffix="true"`} {
		if !strings.Contains(body, expected) {
			t.Fatalf("missing %s", expected)
		}
	}
}

func TestAutoCompleteHTMLAttributeIsCaseInsensitive(t *testing.T) {
	body, _, err := prepare(t, antgo.Options{}, config.Props{Input: &config.InputConfig{AutoComplete: option.Some("email")}}, input.New(input.Props{Attrs: templ.Attributes{"autoComplete": "off"}}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `autocomplete="off"`) || strings.Contains(body, `autocomplete="email"`) {
		t.Fatal("explicit HTML attribute did not override provider")
	}
	for _, p := range []input.Props{{AutoComplete: option.Some("on"), Attrs: templ.Attributes{"AutoComplete": "off"}}, {Attrs: templ.Attributes{"autocomplete": "on", "AUTOCOMPLETE": "off"}}} {
		if _, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(p)); err == nil {
			t.Fatal("duplicate autocomplete accepted")
		}
	}
}

func TestRefActionsUseOneInputControlContract(t *testing.T) {
	ref := input.NewRef("native")
	for _, tc := range []struct {
		action event.Action
		kind   string
	}{{ref.Focus(), "focus"}, {ref.Focus(input.FocusOptions{Cursor: input.CursorAll, PreventScroll: true}), "focus"}, {ref.Blur(), "blur"}, {ref.Select(), "select"}, {ref.SetSelectionRange(-1, 9, input.SelectionBackward), "selection"}} {
		raw, err := tc.action.JSON(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		var command protocol.Command
		if err = json.Unmarshal(raw, &command); err != nil {
			t.Fatal(err)
		}
		var control protocol.InputControl
		if err = json.Unmarshal(command.Data, &control); err != nil {
			t.Fatal(err)
		}
		if command.Type != "input.control" || command.Target != "native" || control.Action != tc.kind {
			t.Fatalf("invalid action %s", raw)
		}
	}
	for _, action := range []event.Action{input.NewRef("").Focus(), ref.Focus(input.FocusOptions{Cursor: "invalid"}), ref.Focus(input.FocusOptions{}, input.FocusOptions{}), ref.SetSelectionRange(1, 2, "invalid"), ref.SetSelectionRange(1, 2, input.SelectionNone, input.SelectionBackward)} {
		if _, err := action.JSON(t.Context()); err == nil {
			t.Fatal("invalid Ref action accepted")
		}
	}
	body, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{Ref: ref}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `id="native"`) || ref.InputID() != "native" {
		t.Fatal("Ref did not identify the actual input")
	}
	if _, _, err = prepare(t, antgo.Options{}, config.Props{}, input.New(input.Props{Ref: ref, ID: "different"})); err == nil {
		t.Fatal("conflicting ID accepted")
	}
}

func TestEventBindingsHaveNativeOwnerAndSnapshotOptions(t *testing.T) {
	listeners := event.DOMEvents{{Type: event.KeyDown, Binding: event.Do[event.DOMEvent](input.NewRef("target").Focus()), PreventDefault: true}}
	p := input.Props{ID: "source", Events: listeners, OnPressEnter: event.Do[input.PressEnter](input.NewRef("target").Blur()), PressEnterOptions: input.PressEnterOptions{PreventDefault: true, StopPropagation: true}}
	node := input.New(p)
	listeners[0].Type = "invalid event"
	_, wire, err := prepare(t, antgo.Options{}, config.Props{}, node)
	if err != nil {
		t.Fatal(err)
	}
	if len(wire.Events) != 1 || wire.Events[0].Type != "keydown" || !wire.Events[0].PreventDefault || wire.OnPressEnter == nil || !wire.PressEnterPreventDefault || !wire.PressEnterStopPropagation {
		t.Fatalf("incorrect event descriptor: %+v", wire)
	}
	for _, p := range []input.Props{{PressEnterOptions: input.PressEnterOptions{PreventDefault: true}}, {Events: event.DOMEvents{{Type: event.KeyDown}}}, {Events: event.DOMEvents{{Type: event.KeyDown, Binding: event.Do[event.DOMEvent](input.NewRef("target").Focus()), Passive: true, PreventDefault: true}}}} {
		if _, _, err := prepare(t, antgo.Options{}, config.Props{}, input.New(p)); err == nil {
			t.Fatal("invalid events accepted")
		}
	}
}

func TestClearOptionsMergeAccessibleNameAndTabOrderIndependently(t *testing.T) {
	root := config.Props{Input: &config.InputConfig{AllowClear: config.InputClearOptions{
		TabIndex: option.Some(-1), Label: option.Some("Remove email"),
	}}}
	for _, tc := range []struct {
		local      input.ClearOptions
		tab, label string
	}{
		{input.ClearOptions{TabIndex: option.Some(0)}, "0", "Remove email"},
		{input.ClearOptions{Label: option.Some("Clear address")}, "-1", "Clear address"},
	} {
		s, _, err := prepare(t, antgo.Options{}, root, input.New(input.Props{AllowClear: tc.local, DefaultValue: option.Some("a")}))
		if err != nil {
			t.Fatal(err)
		}
		clear := regexp.MustCompile(`<button [^>]*data-antgo-part="input-clear-icon"[^>]*>`).FindString(s)
		if !strings.Contains(clear, `tabindex="`+tc.tab+`"`) || !strings.Contains(clear, `aria-label="`+tc.label+`"`) {
			t.Fatalf("clear button = %q", clear)
		}
	}
}
