package radio_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"strings"
	"sync"
	"testing"
)

func render(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", err
	}
	p, err := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if err != nil {
		return "", err
	}
	var b bytes.Buffer
	err = p.Body().Render(t.Context(), &b)
	return b.String(), err
}
func ptr[T any](v T) *T { return &v }
func TestNativeWrapperAndInputStatesDiffer(t *testing.T) {
	for _, tc := range []struct {
		name           string
		p              radio.Props
		wrapper, inner bool
	}{
		{"default", radio.Props{DefaultChecked: option.Some(true)}, false, true},
		{"controlled", radio.Props{Checked: option.Some(true)}, true, true},
		{"checked-null", radio.Props{Checked: option.Null[bool](), DefaultChecked: option.Some(true)}, false, false},
		{"controlled-wins", radio.Props{Checked: option.Some(false), DefaultChecked: option.Some(true)}, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, err := render(t, radio.New(tc.p))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(s, "ant-radio-wrapper-checked") != tc.wrapper || strings.Contains(s, "ant-radio-checked") != tc.inner {
				t.Fatal(s)
			}
		})
	}
}
func TestSinglePassPresenceReusableDescriptorsAndButtonContext(t *testing.T) {
	var mu sync.Mutex
	calls := map[string]int{}
	node := func(name string) templ.Component {
		return templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			mu.Lock()
			calls[name]++
			mu.Unlock()
			_, err := io.WriteString(w, name)
			return err
		})
	}
	p := radio.Props{ID: "same", Label: content.View(node("label"))}
	c := radio.New(p, node("go"))
	var wg sync.WaitGroup
	for range 4 {
		wg.Go(func() {
			if _, err := render(t, c); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	if calls["label"] != 4 || calls["go"] != 4 {
		t.Fatal(calls)
	}
	if _, err := render(t, radio.New(radio.Props{HasLabel: option.Some(false)}, node("hidden"))); err != nil {
		t.Fatal(err)
	}
	if calls["hidden"] != 0 {
		t.Fatal(calls)
	}
	reused := radio.Button(radio.Props{ID: "reused", Value: option.Some[any]("a")}, node("button"))
	s, err := render(t, radio.Group(radio.GroupProps[string]{ID: "g", OptionType: radio.DefaultOption}, reused))
	if err != nil || strings.Contains(s, "ant-radio-button-wrapper") {
		t.Fatal(s, err)
	}
	s, err = render(t, reused)
	if err != nil || !strings.Contains(s, "ant-radio-button-wrapper") {
		t.Fatal("Group mutated captured Button", s, err)
	}
}
func TestTypedGroupsUndefinedNullBoolAndDuplicateChoices(t *testing.T) {
	for _, tc := range []struct {
		name    string
		c       templ.Component
		checked int
	}{
		{"undefined", radio.Group(radio.GroupProps[string]{Options: []radio.GroupOption[string]{{Value: "a"}, {Value: "b"}}}), 0},
		{"null", radio.Group(radio.GroupProps[string]{Value: option.Null[*string](), Options: []radio.GroupOption[string]{{Value: "a"}, {Value: "b"}}}), 0},
		{"false", radio.Group(radio.GroupProps[bool]{Value: option.Some(ptr(false)), Options: []radio.GroupOption[bool]{{Value: true}, {Value: false}}}), 1},
		{"duplicate", radio.Group(radio.GroupProps[string]{Value: option.Some(ptr("a")), Options: []radio.GroupOption[string]{{Value: "a"}, {Value: "a"}}}), 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, err := render(t, tc.c)
			if err != nil {
				t.Fatal(err)
			}
			if countClass(nativeTree(t, s, true, false), "ant-radio-wrapper-checked") != tc.checked {
				t.Fatal(tc.checked, s)
			}
		})
	}
	var a, b value.Value
	if err := json.Unmarshal([]byte(`{"kind":"string","scalar":"a"}`), &a); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(`{"kind":"string","scalar":"\u0061"}`), &b); err != nil {
		t.Fatal(err)
	}
	s, err := render(t, radio.Group(radio.GroupProps[value.Value]{Value: option.Some(&a), Options: []radio.GroupOption[value.Value]{{Value: b}}}))
	if err != nil || !strings.Contains(s, "ant-radio-wrapper-checked") {
		t.Fatal("JSON spelling replaced strict scalar equality", s, err)
	}
}
func TestOptionPriorityAndDisabledPaths(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	_, err := render(t, radio.Group(radio.GroupProps[string]{Options: []radio.GroupOption[string]{{Value: "a"}}}, child))
	if err != nil || calls != 0 {
		t.Fatal(calls, err)
	}
	_, err = render(t, radio.Group(radio.GroupProps[string]{Options: []radio.GroupOption[string]{}}, child))
	if err != nil || calls != 1 {
		t.Fatal(calls, err)
	}
	s, err := render(t, radio.Group(radio.GroupProps[string]{ID: "g", Disabled: option.Some(true)}, radio.New(radio.Props{ID: "enabled", Value: option.Some[any]("a"), Disabled: option.Some(false)})))
	if err != nil || strings.Contains(s, ` disabled`) {
		t.Fatal(s, err)
	}
	s, err = render(t, radio.Group(radio.GroupProps[string]{ID: "g", Disabled: option.Some(true), Options: []radio.GroupOption[string]{{ID: "disabled", Value: "a", Disabled: option.Some(false)}}}))
	if err != nil || !strings.Contains(s, ` disabled`) {
		t.Fatal(s, err)
	}
}
func TestResolversCloneRawProps(t *testing.T) {
	for _, empty := range []bool{false, true} {
		calls := 0
		inspect := func(info semantic.Info) semantic.Slots {
			p := info.Props.(radio.Props)
			calls++
			if p.ID != "" || p.PrefixCls != "" || p.Checked.IsSet() || !p.DefaultChecked.Or(false) || p.Disabled.Or(true) {
				t.Error("raw/normalized props changed", p)
			}
			if (p.ClassNames != nil) != empty || (p.Style != nil) != empty || (p.Styles != nil) != empty {
				t.Error("nil/empty changed")
			}
			if len(p.ClassNames) != 0 || len(p.Style) != 0 {
				t.Error("mutation leaked")
			}
			if empty {
				p.ClassNames["root"] = "mutated"
				p.Style["color"] = "red"
				p.Styles["label"] = semantic.Style{"color": "red"}
			}
			return semantic.Slots{}
		}
		registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:radio-test@1", Component: "Radio", Resolve: inspect})
		if err != nil {
			t.Fatal(err)
		}
		ref, err := registry.Ref("go:radio-test@1")
		if err != nil {
			t.Fatal(err)
		}
		app, err := antgo.New(antgo.Options{Semantics: registry})
		if err != nil {
			t.Fatal(err)
		}
		p := radio.Props{DefaultChecked: option.Some(true), ResolveSemantic: inspect}
		if empty {
			p.ClassNames = semantic.ClassNames{}
			p.Style = semantic.Style{}
			p.Styles = semantic.Styles{"label": nil}
		}
		_, err = app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{Radio: &semantic.Config{Resolve: ref}}, radio.New(p)))
		if err != nil || calls != 2 {
			t.Fatal(calls, err)
		}
	}
}
func TestGroupSemanticsReachOptions(t *testing.T) {
	count := 0
	s, err := render(t, radio.Group(radio.GroupProps[string]{
		ID: "options", ClassNames: semantic.ClassNames{"root": "outer", "item": "member", "itemIcon": "dot", "itemLabel": "text"},
		Styles: semantic.Styles{"item": {"color": "red"}, "itemLabel": {"color": "blue"}}, Style: semantic.Style{"padding": "3px"},
		DefaultValue: option.Some(ptr("a")), Vertical: true, Options: []radio.GroupOption[string]{{Value: "a", Style: semantic.Style{"color": "green"}}},
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			count++
			p := info.Props.(radio.GroupProps[string])
			if p.Vertical != true || p.Orientation != radio.Vertical || p.OptionType != radio.DefaultOption || p.ButtonStyle != radio.Outline || p.Name.Or("") != "options-name" || p.Value.Or(nil) == nil || *p.Value.Or(nil) != "a" {
				t.Fatalf("resolved Group props %+v", p)
			}
			p.Options[0].Style["color"] = "invalid"
			return semantic.Slots{ClassNames: semantic.ClassNames{"itemLabel": "resolved"}}
		}}))
	if err != nil || count != 1 {
		t.Fatal(count, err)
	}
	for _, part := range []string{`outer`, `member`, `dot`, `text resolved`, `green`, `blue`} {
		if !strings.Contains(s, part) {
			t.Fatalf("missing %q", part)
		}
	}
	if strings.Contains(s, "invalid") {
		t.Fatal("resolver mutated the original option")
	}
	if _, err = render(t, radio.Group(radio.GroupProps[string]{Styles: semantic.Styles{"label": {"color": "red"}}})); err == nil {
		t.Fatal("accepted invalid Group part")
	}

}
func TestRefAndInvalidInputsBeforeLabels(t *testing.T) {
	ref := radio.NewRef("actual")
	s, err := render(t, radio.New(radio.Props{Ref: ref}))
	if err != nil || !strings.Contains(s, `id="actual-holder"`) || !strings.Contains(s, `id="actual"`) {
		t.Fatal(s, err)
	}
	if ref.ID() != "actual" || ref.InputID() != "actual" || ref.NativeElementID() != "actual-holder" || ref.WrapperID() != "actual-root" {
		t.Fatal(ref)
	}
	calls := 0
	label := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
	for _, p := range []radio.Props{{HasLabel: option.Null[bool]()}, {ID: "a", Ref: radio.NewRef("b")}, {Value: option.Some[any](map[string]int{"x": 1})}, {Attrs: templ.Attributes{"onclick": "bad"}}, {Styles: semantic.Styles{"input": {"color": "red"}}}, {Style: semantic.Style{"color": "red;display:none"}}, {Checked: option.Some(false), Bind: state.Bind(state.New("bad", false))}} {
		p.Label = label
		if _, err = render(t, radio.New(p)); err == nil {
			t.Fatal("invalid contract accepted", p)
		}
	}
	if calls != 0 {
		t.Fatal(calls)
	}
	if _, err = ref.Focus().JSON(t.Context()); err != nil {
		t.Fatal(err)
	}
	if _, err = (radio.Ref{}).Blur().JSON(t.Context()); err == nil {
		t.Fatal("zero ref accepted")
	}
}

func countClass(n *node, c string) int {
	v := 0
	for _, s := range strings.Fields(n.Attrs["class"]) {
		if s == c {
			v++
		}
	}
	for _, child := range n.Children {
		v += countClass(child, c)
	}
	return v
}
