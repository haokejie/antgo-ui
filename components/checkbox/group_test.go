package checkbox_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"math"
	"strings"
	"testing"
)

func TestNumericChoiceTextUsesJSONNumberSemantics(t *testing.T) {
	negativeZero := math.Copysign(0, -1)
	body, err := renderGroup(t, checkbox.Group(checkbox.GroupProps[float64]{DefaultValue: option.Some([]float64{negativeZero}), Options: []checkbox.GroupOption[float64]{{Value: 1e10}, {Value: negativeZero}}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{`value="10000000000"`, `value="0" checked`} {
		if !strings.Contains(body, part) {
			t.Fatal(body)
		}
	}
	if _, err = renderGroup(t, checkbox.Group(checkbox.GroupProps[float64]{Options: []checkbox.GroupOption[float64]{{Value: 0}, {Value: negativeZero}}})); err == nil {
		t.Fatal("accepted duplicate zero")
	}
}

func TestReusableGroupRequestsHaveIndependentRegistrations(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	component := checkbox.Group(checkbox.GroupProps[string]{ID: "parallel-group", Options: []checkbox.GroupOption[string]{{Value: "go"}, {Value: "ts"}}})
	type result struct {
		body string
		err  error
	}
	results := make(chan result, 8)
	for range 8 {
		go func() {
			page, err := app.Prepare(context.Background(), antgo.PageProps{}, component)
			if err != nil {
				results <- result{err: err}
				return
			}
			var body bytes.Buffer
			err = page.Body().Render(context.Background(), &body)
			results <- result{body.String(), err}
		}()
	}
	var expected string
	for range 8 {
		actual := <-results
		if actual.err != nil {
			t.Fatal(actual.err)
		}
		if expected == "" {
			expected = actual.body
		}
		if expected != actual.body {
			t.Fatal("cross-request Group state")
		}
	}
}

func renderGroup(t *testing.T, component templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{}, component)
	if err != nil {
		return "", err
	}
	var output bytes.Buffer
	err = page.Body().Render(context.Background(), &output)
	return output.String(), err
}

func TestGroupFormOwnershipAndTypedScalarArrays(t *testing.T) {
	type values struct {
		IDs   []int    `json:"ids"`
		Names []string `json:"names"`
	}
	body, err := renderGroup(t, form.New(form.Props[values]{ID: "form", InitialValues: option.Some(values{IDs: []int{2}})},
		form.Item(form.ItemProps{Name: form.Path("ids"), Label: "Numbers"}, checkbox.Group(checkbox.GroupProps[int]{ID: "numbers", Name: "numbers", Options: []checkbox.GroupOption[int]{{ID: "one", Value: 1}, {ID: "two", Value: 2}}})),
		form.Item(form.ItemProps{Name: form.Path("names"), Label: "Strings"}, checkbox.Group(checkbox.GroupProps[string]{ID: "names"}, checkbox.New(checkbox.Props{Value: option.Some("go")}, templ.Raw("Go")), checkbox.Choice(checkbox.GroupOption[string]{Value: "ts"}))),
	))
	if err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{`role="group"`, `id="two"`, `value="2" checked`, `data-antgo-field-control="numbers"`, `aria-labelledby="form-item-`, `&#34;kind&#34;:&#34;number&#34;`, `name="numbers"`} {
		if !strings.Contains(body, text) {
			t.Fatalf("missing %s in %s", text, body)
		}
	}
}

func TestGroupSnapshotsAndOptionsPrecedence(t *testing.T) {
	initial := []string{"go"}
	options := []checkbox.GroupOption[string]{{Value: "go"}}
	count := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil })
	component := checkbox.Group(checkbox.GroupProps[string]{DefaultValue: option.Some(initial), Options: options}, child)
	initial[0] = "ts"
	options[0].Value = "changed"
	for range 2 {
		body, err := renderGroup(t, component)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, `value="go" checked`) {
			t.Fatal(body)
		}
	}
	if count != 0 {
		t.Fatal("unused children rendered")
	}
}

func TestGroupRejectsConflictsInvalidChoicesAndItemCodecs(t *testing.T) {
	type values struct {
		Names  []string             `json:"names"`
		Maybe  []*string            `json:"maybe"`
		Sparse state.Sparse[string] `json:"sparse"`
	}
	for _, component := range []templ.Component{
		checkbox.Choice(checkbox.GroupOption[string]{Value: "go"}),
		checkbox.Group(checkbox.GroupProps[string]{Options: []checkbox.GroupOption[string]{{Value: "a"}, {Value: "a"}}}),
		checkbox.Group(checkbox.GroupProps[string]{Value: option.Some([]string(nil))}),
		checkbox.Group(checkbox.GroupProps[string]{Value: option.Null[[]string]()}),
		checkbox.Group(checkbox.GroupProps[string]{Disabled: option.Null[bool]()}),
		checkbox.Group(checkbox.GroupProps[string]{Value: option.Some([]string{}), DefaultValue: option.Some([]string{})}),
		checkbox.Group(checkbox.GroupProps[string]{}, checkbox.New(checkbox.Props{})),
		checkbox.Group(checkbox.GroupProps[string]{}, checkbox.New(checkbox.Props{Value: option.Some("a"), Checked: option.Some(true)})),
		checkbox.Group(checkbox.GroupProps[float64]{Options: []checkbox.GroupOption[float64]{{Value: math.Inf(1)}}}),
		checkbox.Group(checkbox.GroupProps[int64]{Options: []checkbox.GroupOption[int64]{{Value: math.MaxInt64}}}),
		form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names")}, checkbox.Group(checkbox.GroupProps[int]{}))),
		form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("maybe")}, checkbox.Group(checkbox.GroupProps[string]{}))),
		form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("sparse")}, checkbox.Group(checkbox.GroupProps[string]{}))),
		form.New(form.Props[values]{}, form.Item(form.ItemProps{Name: form.Path("names")}, checkbox.Group(checkbox.GroupProps[string]{Value: option.Some([]string{})}))),
	} {
		if _, err := renderGroup(t, component); err == nil {
			t.Fatal("accepted invalid Group")
		}
	}
}

func TestMixedGroupValuesKeepTypeIdentity(t *testing.T) {
	scalar := func(raw string) value.Value {
		t.Helper()
		var v value.Value
		if err := json.Unmarshal([]byte(raw), &v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	one := scalar(`{"kind":"number","number":"1"}`)
	text := scalar(`{"kind":"string","scalar":"1"}`)
	boolean := scalar(`{"kind":"boolean","scalar":true}`)
	p := checkbox.GroupProps[value.Value]{DefaultValue: option.Some([]value.Value{one, boolean}), Options: []checkbox.GroupOption[value.Value]{
		{ID: "number", Value: one}, {ID: "text", Value: text}, {ID: "bool", Value: boolean},
	}}
	body, err := renderGroup(t, checkbox.Group(p))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(body, `value="1"`) != 2 || strings.Count(body, `value="1" checked`) != 1 || !strings.Contains(body, `value="true" checked`) {
		t.Fatal("mixed scalar selection lost identity")
	}
	for _, invalid := range []value.Value{{}, scalar(`{"kind":"null"}`), scalar(`{"kind":"number","number":"NaN"}`), scalar(`{"kind":"number","number":"9007199254740992"}`), scalar(`{"kind":"number","number":"1.0"}`)} {
		p.Options[1].Value = invalid
		if _, err = renderGroup(t, checkbox.Group(p)); err == nil {
			t.Fatalf("accepted invalid or duplicate %s", invalid.Kind())
		}
	}
}

func TestGroupSemanticInheritanceAndSkipGroup(t *testing.T) {
	calls := 0
	props := checkbox.GroupProps[string]{
		ID: "features", ClassNames: semantic.ClassNames{"root": "outer", "item": "member", "itemIcon": "box", "itemLabel": "text"},
		Styles: semantic.Styles{"item": {"color": "red"}, "itemIcon": {"color": "orange"}}, Style: semantic.Style{"padding": "3px"},
		DefaultValue: option.Some([]string{"a"}),
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			calls++
			p := info.Props.(checkbox.GroupProps[string])
			if !p.Disabled.IsSet() || len(p.Value.Or(nil)) != 1 || p.Value.Or(nil)[0] != "a" {
				t.Fatalf("resolved Group props %+v", p)
			}
			p.Value.Or(nil)[0] = "b"
			return semantic.Slots{ClassNames: semantic.ClassNames{"itemLabel": "resolved"}}
		}}
	s, err := renderGroup(t, checkbox.Group(props, checkbox.New(checkbox.Props{ID: "first", Value: option.Some("a"), ClassNames: semantic.ClassNames{"label": "local"}, Style: semantic.Style{"color": "green"}}), checkbox.New(checkbox.Props{ID: "independent", SkipGroup: true})))
	if err != nil || calls != 1 {
		t.Fatal(calls, err)
	}
	grouped, standalone, found := strings.Cut(s, `id="independent-root"`)
	if !found || strings.Contains(standalone, "resolved") {
		t.Fatal("standalone checkbox inherited group styles")
	}
	for _, part := range []string{"outer", "member", "box", "text resolved local", "green", "orange", `value="a" checked`} {
		if !strings.Contains(grouped, part) {
			t.Fatalf("missing %q", part)
		}
	}
	if props.DefaultValue.Or(nil)[0] != "a" {
		t.Fatal("resolver mutated original selection")
	}
	if _, err = renderGroup(t, checkbox.Group(checkbox.GroupProps[string]{ClassNames: semantic.ClassNames{"label": "invalid"}})); err == nil {
		t.Fatal("accepted invalid Group part")
	}
}
