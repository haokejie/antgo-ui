package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"reflect"
	"strings"
	"testing"
)

func TestRangeSSRUsesOneAtomicPairAndTwoRealInputs(t *testing.T) {
	now := day(t, 2026, 11, 12)
	pair := RangeValue{now, day(t, 2026, 11, 18)}
	body, c, e := directComponent(t, Range(RangeProps{ID: "range", Now: now, Value: option.Some(&pair)}))
	if e != nil {
		t.Fatal(e)
	}
	if c.Range == nil || !*c.Range || c.Value != nil || c.Mode != nil || c.PickerValue != nil || len(c.RangeInputIds) != 2 || strings.Count(body, `data-antgo-datepicker-range-input=`) != 2 || !strings.Contains(body, `id="range-start"`) || !strings.Contains(body, `id="range-end"`) {
		t.Fatal("range must own a pair and exactly two real inputs")
	}
	if !bytes.Equal(c.RangeValues, mustJSON(t, &pair)) {
		t.Fatal(string(c.RangeValues))
	}
	if strings.Count(body, `data-antgo-datepicker-panel-index=`) != 2 {
		t.Fatal("date range requires two physical panels")
	}
	for _, p := range []RangeProps{{Value: option.Some((*RangeValue)(nil))}, {Value: option.Null[*RangeValue](), DefaultValue: option.Some(&pair)}} {
		p.ID = "invalid"
		p.Now = now
		if _, _, e = directComponent(t, Range(p)); e == nil {
			t.Fatal("ambiguous range source accepted")
		}
	}
}
func mustJSON(t *testing.T, value any) []byte {
	t.Helper()
	raw, e := json.Marshal(value)
	if e != nil {
		t.Fatal(e)
	}
	return raw
}
func TestRangeNullAndOpenEndpointsRetainPresence(t *testing.T) {
	now := day(t, 2026, 11, 12)
	for _, tc := range []struct {
		value      option.Value[*RangeValue]
		expected   string
		controlled bool
	}{
		{option.Value[*RangeValue]{}, "null", false}, {option.Null[*RangeValue](), "null", true}, {option.Some(&RangeValue{now, date.Null()}), string(mustJSON(t, &RangeValue{now, date.Null()})), true}, {option.Some(&RangeValue{date.Undefined(), date.Null()}), string(mustJSON(t, &RangeValue{date.Undefined(), date.Null()})), true},
	} {
		_, c, e := directComponent(t, Range(RangeProps{ID: "presence", Now: now, Value: tc.value, AllowEmpty: [2]bool{true, true}}))
		if e != nil {
			t.Fatal(e)
		}
		if c.Controlled != tc.controlled || string(c.RangeValues) != tc.expected {
			t.Fatalf("range presence %s controlled%t", c.RangeValues, c.Controlled)
		}
	}
}
func TestRangeShowTimeKeepsItsClockDomainAndTypedCallbacks(t *testing.T) {
	now := day(t, 2026, 11, 12)
	_, c, e := directComponent(t, Range(RangeProps{ID: "datetime-range", Now: now, ShowTime: true}))
	if e != nil {
		t.Fatal(e)
	}
	if c.ShowTime == nil || c.ValueKind != "local-datetime" || !c.NeedConfirm {
		t.Fatal("datetime range must use the clock-bearing value domain")
	}
	pair := RangeValue{now, now}
	if _, _, e = directComponent(t, Range(RangeProps{ID: "bad-clock", Now: now, ShowTime: true, Value: option.Some(&pair)})); e == nil {
		t.Fatal("date-only range must not silently acquire a clock")
	}
	for _, makeEndpoint := range []func() error{
		func() error {
			_, e := event.NewEndpoint("/focus", func(context.Context, RangeFocus) (event.Result, error) { return event.Result{}, nil })
			return e
		},
		func() error {
			_, e := event.NewEndpoint("/calendar", func(context.Context, RangeCalendarChange) (event.Result, error) { return event.Result{}, nil })
			return e
		},
	} {
		if e := makeEndpoint(); e != nil {
			t.Fatal(e)
		}
	}
}
func TestRangeFormClaimsItsRealRootOnce(t *testing.T) {
	now := day(t, 2026, 11, 12)
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	calls := 0
	field := &control.Field{ID: "field-control", Form: "form", Item: "item", Source: func(_ context.Context, c protocol.Codec) (json.RawMessage, json.RawMessage, error) {
		calls++
		if c.Kind != "array" || (c.Nullable == nil || !*c.Nullable) || c.Length == nil || *c.Length != 2 || c.Items == nil || c.Items.Kind != "date" {
			t.Fatalf("pair codec %+v", c)
		}
		return json.RawMessage(`{"model":"form-model","path":["dates"]}`), mustJSON(t, &RangeValue{now, date.Null()}), nil
	}}
	var body bytes.Buffer
	if e = Range(RangeProps{ID: "form-range", Now: now}).Render(control.WithField(ctx, field), &body); e != nil {
		t.Fatal(e)
	}
	if calls != 1 || !field.Claimed || field.ID != "form-range-root" || !strings.Contains(body.String(), `data-antgo-field-control="form-range-root"`) {
		t.Fatal("range must retain one field owner at the real root")
	}
}

func TestRangeAttrsUseTheExistingReservedAttributeBoundary(t *testing.T) {
	now := day(t, 2026, 11, 12)
	for _, name := range []string{"style", "class", "id", "value", "data-antgo-field-control"} {
		for index := range 2 {
			p := RangeProps{ID: "reserved-range", Now: now}
			p.Attrs[index] = templ.Attributes{name: "overridden"}
			if _, _, e := directComponent(t, Range(p)); e == nil || !strings.Contains(e.Error(), "reserved input attribute "+name) {
				t.Fatalf("endpoint %d accepted reserved attribute %s: %v", index, name, e)
			}
		}
	}
	p := RangeProps{ID: "attributes-range", Now: now, Attrs: [2]templ.Attributes{{"aria-label": "Start date"}, {"aria-label": "End date"}}}
	body, _, e := directComponent(t, Range(p))
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(body, `aria-label="Start date"`) || !strings.Contains(body, `aria-label="End date"`) {
		t.Fatal("ordinary native attributes must be retained")
	}
}
func TestRangeSemanticResolverReceivesTheResolvedRangeDeclaration(t *testing.T) {
	now := day(t, 2026, 11, 12)
	pair := RangeValue{now, day(t, 2026, 11, 18)}
	calls := 0
	p := RangeProps{ID: "semantic-range", Now: now, Value: option.Some(&pair), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		actual, ok := info.Props.(RangeProps)
		if !ok {
			t.Fatalf("resolver Props must be RangeProps, got %T", info.Props)
		}
		selected, ok := actual.Value.Get()
		if !ok || selected == nil || !bytes.Equal(mustJSON(t, selected), mustJSON(t, &pair)) {
			t.Fatal("resolver lost the actual fixed pair")
		}
		if _, ok := actual.Mode.Get(); !ok {
			t.Fatal("resolver lost the derived mode pair")
		}
		calls++
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "resolved-range"}}
	}}
	body, _, e := directComponent(t, Range(p))
	if e != nil {
		t.Fatal(e)
	}
	if calls == 0 || !strings.Contains(body, "resolved-range") {
		t.Fatal("resolved semantic layer missing")
	}
}

func TestRangeFocusAndBlurSchemasKeepEveryDOMEventField(t *testing.T) {
	original, e := codec.For[event.DOMEvent]()
	if e != nil {
		t.Fatal(e)
	}
	for name, actual := range map[string]protocol.Codec{"focus": func() protocol.Codec {
		v, e := codec.For[RangeFocus]()
		if e != nil {
			t.Fatal(e)
		}
		return v
	}(), "blur": func() protocol.Codec {
		v, e := codec.For[RangeBlur]()
		if e != nil {
			t.Fatal(e)
		}
		return v
	}()} {
		if actual.Kind != "object" || len(actual.Properties) != len(original.Properties)+1 || actual.Properties["range"].Kind != "string" {
			t.Fatalf("invalid %s schema %+v", name, actual)
		}
		for key, value := range original.Properties {
			if !reflect.DeepEqual(actual.Properties[key], value) {
				t.Fatalf("%s lost DOMEvent field %s", name, key)
			}
		}
	}
	if _, e := event.NewEndpoint("/range-blur", func(context.Context, RangeBlur) (event.Result, error) { return event.Result{}, nil }); e != nil {
		t.Fatal(e)
	}
}

func TestRangeRefIndependentInputIDs(t *testing.T) {
	explicit := NewRangeRef("").WithInputIDs("arrival", "")
	if explicit.InputID(0) != "arrival" || explicit.InputID(1) != "" {
		t.Fatal("only the explicit endpoint is known without a base ID")
	}
	original := NewRangeRef("booking")
	if original.InputID(-1) != "" || original.InputID(2) != "" {
		t.Fatal("invalid endpoint accepted")
	}
	now := day(t, 2026, 11, 12)
	for _, tc := range []struct {
		start, end string
		want       [2]string
	}{
		{"arrival", "departure", [2]string{"arrival", "departure"}},
		{"arrival", "", [2]string{"arrival", "booking-end"}},
		{"", "departure", [2]string{"booking-start", "departure"}},
	} {
		ref := original.WithInputIDs(tc.start, tc.end)
		body, c, err := directComponent(t, Range(RangeProps{Ref: ref, Now: now}))
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(c.RangeInputIds, tc.want[:]) || ref.RootID() != original.RootID() {
			t.Fatalf("descriptor IDs %v", c.RangeInputIds)
		}
		for i, id := range tc.want {
			if ref.InputID(i) != id || strings.Count(body, `id="`+id+`"`) != 1 {
				t.Fatalf("missing or duplicate input ID %q", id)
			}
		}
	}
	if original.InputID(0) != "booking-start" || original.InputID(1) != "booking-end" {
		t.Fatal("original ref mutated")
	}
	for _, ids := range [][2]string{{"same", "same"}, {"bad id", "end"}, {"booking-root", "end"}, {"booking", "end"}} {
		_, _, err := directComponent(t, Range(RangeProps{Ref: original.WithInputIDs(ids[0], ids[1]), Now: now}))
		if err == nil {
			t.Fatalf("conflicting or invalid IDs accepted %q", ids)
		}
	}
}
