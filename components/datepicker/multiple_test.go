package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func directMultiple(t *testing.T, p MultipleProps) (string, protocol.DatePickerConfig, error) {
	t.Helper()
	return directComponent(t, Multiple(p))
}
func directComponent(t *testing.T, child templ.Component) (string, protocol.DatePickerConfig, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	e = child.Render(ctx, &b)
	if e != nil {
		return b.String(), protocol.DatePickerConfig{}, e
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing descriptor")
	}
	var c protocol.DatePickerConfig
	e = json.Unmarshal([]byte(html.UnescapeString(m[1])), &c)
	return b.String(), c, e
}
func TestMultipleValuePresenceAndFieldOwnership(t *testing.T) {
	now := day(t, 2026, 11, 12)
	for _, tc := range []struct {
		p          MultipleProps
		controlled bool
		json       string
	}{
		{MultipleProps{}, false, "[]"},
		{MultipleProps{Value: option.Null[[]date.Value]()}, true, "null"},
		{MultipleProps{Value: option.Some([]date.Value{})}, true, "[]"},
		{MultipleProps{Bind: state.Bind(state.New("multiple-model", []date.Value(nil)))}, true, "null"},
	} {
		tc.p.ID = "multiple"
		tc.p.Now = now
		_, c, e := directMultiple(t, tc.p)
		if e != nil {
			t.Fatal(e)
		}
		if c.Multiple == nil || !*c.Multiple || c.Value != nil || string(c.Values) != tc.json || c.Controlled != tc.controlled {
			t.Fatalf("presence: %+v", c)
		}
	}
	for _, p := range []MultipleProps{{Value: option.Some([]date.Value(nil))}, {Value: option.Null[[]date.Value](), DefaultValue: option.Some([]date.Value{})}, {Value: option.Null[[]date.Value](), Bind: state.Bind(state.New("conflict", []date.Value{}))}} {
		p.ID = "invalid"
		p.Now = now
		if _, _, e := directMultiple(t, p); e == nil {
			t.Fatal("multiple sources accepted")
		}
	}
}

func TestMultipleFormFieldOwnsItsRealRoot(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	now := day(t, 2026, 11, 12)
	binding := state.Bind(state.New("form-dates", []date.Value{now}))
	calls := 0
	field := &control.Field{ID: "dates", Form: "form", Item: "item", Source: func(ctx context.Context, expected protocol.Codec) (json.RawMessage, json.RawMessage, error) {
		calls++
		if expected.Kind != "array" || expected.Items == nil || expected.Items.Kind != "date" {
			t.Fatal("multiple did not claim the typed date array")
		}
		wire, initial, e := binding.Source(ctx)
		if e != nil {
			return nil, nil, e
		}
		raw, e := json.Marshal(initial)
		return wire, raw, e
	}}
	var b bytes.Buffer
	e = Multiple(MultipleProps{Ref: NewMultipleRef("dates"), Now: now}).Render(control.WithField(ctx, field), &b)
	if e != nil {
		t.Fatal(e)
	}
	live := strings.Split(b.String(), `<template data-antgo-datepicker-sources=`)[0]
	if calls != 1 || !field.Claimed || field.ID != "dates-root" || !strings.Contains(live, `data-antgo-field-control="dates-root"`) || strings.Count(live, `id="dates-root"`) != 1 || strings.Contains(live, `id="dates"`) {
		t.Fatal("Form did not retain one real root owner", field.ID, calls)
	}
	input := regexp.MustCompile(`<input[^>]*>`).FindString(live)
	if strings.Contains(input, ` id=`) || !strings.Contains(input, "data-antgo-datepicker-multiple-input") {
		t.Fatal("hidden native input identity was invented", input)
	}
}
func TestMultipleSelectorKeepsInitialOrderDuplicatesAndNativeInput(t *testing.T) {
	now := day(t, 2026, 11, 12)
	values := []date.Value{day(t, 2026, 11, 18), now, day(t, 2026, 11, 18)}
	body, c, e := directMultiple(t, MultipleProps{Ref: NewMultipleRef("multiple-tags"), Now: now, DefaultValue: option.Some(values), Placeholder: "Choose"})
	if e != nil {
		t.Fatal(e)
	}
	live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
	input := regexp.MustCompile(`<input[^>]*>`).FindString(live)
	if strings.Count(live, "<input ") != 1 || !strings.Contains(input, `class="ant-picker-multiple-input"`) || !strings.Contains(input, `value="2026-11-18,2026-11-12,2026-11-18"`) {
		t.Fatal(input)
	}
	for _, field := range []string{` id=`, ` name=`, ` disabled`, ` size=`, `aria-invalid`, `data-antgo-semantic-part`, `datepicker-input-holder`} {
		if strings.Contains(input, field) {
			t.Fatal("invented native input field", field)
		}
	}
	if strings.Count(live, `class="ant-picker-selection-item-content"`) != 3 || c.NeedConfirm {
		t.Fatal("initial values were sorted/deduped or confirmation changed")
	}
	if strings.Count(live, `data-icon="close"`) != 3 || strings.Contains(live, "×") {
		t.Fatal("default multiple remove icon must be CloseOutlined")
	}
	if NewMultipleRef("multiple-tags").RootID() != "multiple-tags-root" {
		t.Fatal("invalid root ref")
	}
}
func TestMultipleOverflowSSRUsesNativeNumericSliceAndResponsiveFrontier(t *testing.T) {
	now := day(t, 2026, 11, 12)
	values := []date.Value{now, day(t, 2026, 11, 17), day(t, 2026, 11, 18)}
	for _, tc := range []struct {
		count any
		items int
		rest  string
	}{{0, 0, "+ 3 ..."}, {-1, 2, "+ 1 ..."}, {1.75, 1, "+ 2 ..."}, {"responsive", 0, "+ 2 ..."}} {
		body, _, e := directMultiple(t, MultipleProps{ID: "overflow", Now: now, DefaultValue: option.Some(values), MaxTagCount: tc.count})
		if e != nil {
			t.Fatal(e)
		}
		live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
		if strings.Count(live, `class="ant-picker-selection-overflow-item"`) != tc.items || !strings.Contains(live, tc.rest) || strings.Contains(live, "ant-picker-selection-placeholder") {
			t.Fatal("overflow projection differs", tc.count)
		}
		if tc.count == "responsive" && !strings.Contains(live, `aria-hidden="true"`) {
			t.Fatal("responsive initial rest must stay hidden")
		}
	}
}
func TestMultipleGoTagsHaveRealOriginsAndOnePreparation(t *testing.T) {
	now := day(t, 2026, 11, 12)
	count := 0
	finite := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		count++
		r := ContentRole(ctx)
		if r.Part != "tag" || !r.TagValue.IsValid() || r.TagKey == "" {
			t.Fatal("tag role missing")
		}
		raw, e := r.Close().JSON(ctx)
		if e != nil || !bytes.Contains(raw, []byte(`"action":"remove"`)) {
			t.Fatal(string(raw), e)
		}
		_, e = io.WriteString(w, "Go finite")
		return e
	}))
	body, c, e := directMultiple(t, MultipleProps{ID: "finite-tag", Now: now, DefaultValue: option.Some([]date.Value{now}), Tags: []Tag{{Value: now, Content: finite}}})
	if e != nil {
		t.Fatal(e)
	}
	if count != 1 || len(c.Tags) != 1 || !strings.Contains(body, "Go finite") {
		t.Fatal("finite Go source was not prepared once")
	}
	count = 0
	r, e := NewMultipleRenderer("/multiple-render", MultipleProps{Ref: NewMultipleRef("render-tags"), Now: now, DefaultValue: option.Some([]date.Value{now, day(t, 2026, 11, 18)}), Disabled: option.Some(true)}, MultipleRendererConfig{Version: "v1", TagRender: func(_ context.Context, info TagInfo) (content.Node, error) {
		count++
		if !info.Disabled || info.Closable {
			t.Fatal("wrong tag props")
		}
		return content.View(info.Origin()), nil
	}})
	if e != nil {
		t.Fatal(e)
	}
	body, c, e = directComponent(t, r.Multiple())
	if e != nil {
		t.Fatal(e)
	}
	if count != 2 || len(c.Tags) != 2 || strings.Contains(body, "data-antgo-datepicker-tag-remove") {
		t.Fatal("renderer tag origin/disabled contract")
	}
}
