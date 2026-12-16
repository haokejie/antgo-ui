package radio_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"os"
	"reflect"
	"testing"
)

func TestIndependentNativeSelectionPresenceSSR(t *testing.T) {
	b, err := os.ReadFile("../../tests/conformance/radio-context.json")
	if err != nil {
		t.Fatal(err)
	}
	var f struct {
		SSR []struct {
			ID, HTML string
			Input    struct{ Selection, DefaultValue string }
		}
	}
	if err = json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	if len(f.SSR) != 8 {
		t.Fatal(len(f.SSR))
	}
	for _, row := range f.SSR {
		t.Run(row.ID, func(t *testing.T) {
			html, err := render(t, demos.RadioSelection("group", row.Input.Selection, row.Input.DefaultValue, event.Binding[radio.GroupChange[value.Value]]{}, event.Binding[radio.ChoiceChange[value.Value]]{}))
			if err != nil {
				t.Fatal(err)
			}
			actual, native := nativeTree(t, html, true, false), nativeTree(t, row.HTML, false, false)
			if !reflect.DeepEqual(actual, native) {
				a, _ := json.Marshal(actual)
				n, _ := json.Marshal(native)
				t.Fatalf("native presence differs\n%s\n%s", a, n)
			}
		})
	}
}
func TestExplicitOwnersRetainUndefinedAndMissingFormFieldPresence(t *testing.T) {
	type fields struct {
		Choice *value.Value `json:"choice,omitempty"`
	}
	undefined := value.Value{}
	null := mustValue(t, `{"kind":"null"}`)
	// A bound undefined remains an explicit owner. It cannot acquire a default owner.
	model := state.New("bound-undefined", &undefined)
	if _, err := render(t, radio.Group(radio.GroupProps[value.Value]{Bind: state.Bind(model), Value: option.Some(&undefined)})); err == nil {
		t.Fatal("two owners admitted")
	}
	if _, err := render(t, radio.Group(radio.GroupProps[value.Value]{Bind: state.Bind(model), DefaultValue: option.Some(&undefined)})); err == nil {
		t.Fatal("bound default owner admitted")
	}
	options := []radio.GroupOption[value.Value]{{Value: undefined}, {Value: mustValue(t, `{"kind":"null"}`)}}
	for _, tc := range []struct {
		name    string
		initial option.Value[fields]
		flags   []bool
	}{
		{"missing", option.Value[fields]{}, []bool{true, false}},
		{"present-null", option.Some(fields{Choice: &null}), []bool{false, true}},
		{"explicit-undefined", option.Some(fields{Choice: &undefined}), []bool{true, false}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			html, err := render(t, form.New(form.Props[fields]{InitialValues: tc.initial}, form.Item(form.ItemProps{Name: form.Path("choice")}, radio.Group(radio.GroupProps[value.Value]{Options: options}))))
			if err != nil {
				t.Fatal(err)
			}
			root := nativeTree(t, html, true, false)
			flags := []bool{}
			var walk func(*node)
			walk = func(n *node) {
				if n.Tag == "input" {
					_, yes := n.Attrs["checked"]
					flags = append(flags, yes)
				}
				for _, child := range n.Children {
					walk(child)
				}
			}
			walk(root)
			if !reflect.DeepEqual(flags, tc.flags) {
				t.Fatal("missing or explicit undefined became null", flags)
			}
		})
	}
}
func mustValue(t *testing.T, raw string) value.Value {
	t.Helper()
	var v value.Value
	if err := json.Unmarshal([]byte(raw), &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func TestFormMissingValueDisplaysOnlyTheGroupDefault(t *testing.T) {
	type fields struct {
		Choice *value.Value `json:"choice,omitempty"`
	}
	fallback := mustValue(t, `{"kind":"string","scalar":"a"}`)
	other := mustValue(t, `{"kind":"string","scalar":"b"}`)
	null := mustValue(t, `{"kind":"null"}`)
	undefined := value.Value{}
	for _, tc := range []struct {
		name    string
		initial *value.Value
		flags   []bool
	}{
		{"missing", nil, []bool{true, false, false}},
		{"undefined", &undefined, []bool{true, false, false}},
		{"null", &null, []bool{false, true, false}},
		{"controlled", &other, []bool{false, false, true}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			group := radio.Group(radio.GroupProps[value.Value]{DefaultValue: option.Some(&fallback), Options: []radio.GroupOption[value.Value]{{Value: fallback}, {Value: null}, {Value: other}}})
			html, err := render(t, form.New(form.Props[fields]{InitialValues: option.Some(fields{Choice: tc.initial})}, form.Item(form.ItemProps{Name: form.Path("choice")}, group)))
			if err != nil {
				t.Fatal(err)
			}
			var flags []bool
			var walk func(*node)
			walk = func(n *node) {
				if n.Tag == "input" {
					_, ok := n.Attrs["checked"]
					flags = append(flags, ok)
				}
				for _, child := range n.Children {
					walk(child)
				}
			}
			walk(nativeTree(t, html, true, false))
			if !reflect.DeepEqual(flags, tc.flags) {
				t.Fatalf("checked %v, want %v", flags, tc.flags)
			}
		})
	}
}
