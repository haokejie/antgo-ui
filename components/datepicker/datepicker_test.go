package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
)

func day(t *testing.T, y, m, d int) date.Value {
	t.Helper()
	v, e := date.Date(y, m, d)
	if e != nil {
		t.Fatal(e)
	}
	return v
}
func direct(t *testing.T, p Props, providers ...config.Props) (string, protocol.DatePickerConfig, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	child := New(p)
	for _, provider := range providers {
		child = config.Provider(provider, child)
	}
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
func TestSingleSSRHasOneBareInputAndAnIndependentPanelCursor(t *testing.T) {
	now := day(t, 2026, 11, 12)
	for _, p := range []Props{{ID: "picker-empty", Now: now}, {ID: "picker-null", Now: now, Value: date.Null()}, {ID: "picker-bind", Now: now, Bind: state.Bind(state.New("picker-value", date.Null()))}} {
		body, c, e := direct(t, p)
		if e != nil {
			t.Fatal(e)
		}
		live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
		if strings.Count(live, "<input ") != 1 || strings.Contains(live, `data-antgo-component="input"`) || strings.Contains(live, "<table") || !strings.Contains(live, `id="`+p.ID+`"`) {
			t.Fatal("single native input/inert panel differs")
		}
		if !strings.Contains(live, `size="12"`) {
			t.Fatal("date input base size changed")
		}
		if c.Value.Kind != "null" || c.PickerValue.Civil.Day != 12 || c.ValueKind != "date-only" || c.Clock.Domain != "snapshot" {
			t.Fatal(c.Value, c.PickerValue, c.ValueKind, c.Clock)
		}
	}
	value := day(t, 2024, 2, 29)
	body, c, e := direct(t, Props{ID: "picker-value", Value: value, Now: now, DefaultOpen: true, Format: []string{"YYYY/MM/DD", "YYYY-MM-DD"}})
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(strings.Split(body, `<template data-antgo-datepicker-sources=`)[0], `value="2024/02/29"`) || !c.Open || len(c.Formats) != 2 || c.Value.Civil.Day != 29 {
		t.Fatal("formatted value or independent open was lost")
	}
}

func TestShowTimeKeepsClockAndConfirmationPresence(t *testing.T) {
	now, e := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12, Minute: 34, Second: 56, Millisecond: 123})
	if e != nil {
		t.Fatal(e)
	}
	for _, tc := range []struct {
		show     any
		confirm  option.Value[bool]
		expected bool
	}{{true, option.Value[bool]{}, true}, {TimeOptions{ShowSecond: option.Some(false)}, option.Some(false), false}} {
		body, c, e := direct(t, Props{ID: "datetime", Now: now, ShowTime: tc.show, NeedConfirm: tc.confirm})
		if e != nil {
			t.Fatal(e)
		}
		if c.ShowTime == nil || c.Picker != "date" || c.NeedConfirm != tc.expected || c.ValueKind != "local-datetime" || !strings.Contains(body, "-datetime-panel") || !strings.Contains(body, `data-antgo-datepicker-date-panel`) || !strings.Contains(body, `data-antgo-datepicker-time-column="hour"`) {
			t.Fatalf("datetime was reduced to a date panel: %+v", c)
		}
	}
	if _, _, e := direct(t, Props{ID: "invalid-datetime", Now: now, Value: day(t, 2026, 11, 12), ShowTime: true}); e == nil {
		t.Fatal("clockless value silently accepted")
	}
	if _, c, e := direct(t, Props{ID: "plain-date", Now: now, Value: day(t, 2026, 11, 12), ShowTime: false}); e != nil || c.ShowTime != nil || c.NeedConfirm {
		t.Fatalf("false showTime changed date behavior: %v", e)
	}
	for _, mode := range []PanelMode{Date, Year} {
		t.Run(string(mode)+"-container", func(t *testing.T) {
			body, _, e := direct(t, Props{ID: "datetime-mode", Now: now, ShowTime: true, Mode: option.Some(mode)})
			if e != nil {
				t.Fatal(e)
			}
			if !strings.Contains(body, "ant-picker-datetime-panel-container") || strings.Contains(body, "ant-picker-date-panel-container") {
				t.Fatal("showTime container lost its datetime picker type")
			}
		})
	}
}

func TestFiniteTimeCellNumbersUseCanonicalKeys(t *testing.T) {
	now, e := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 10})
	if e != nil {
		t.Fatal(e)
	}
	for _, tc := range []struct {
		input      any
		plain, key string
	}{
		{json.Number("1e1"), "10", `["hour",10]`},
		{json.Number("-0"), "0", `["hour",0]`},
		{math.Copysign(0, -1), "0", `["hour",0]`},
	} {
		primitive, e := timeCellValue(TimeCell{SubType: Hour, Value: tc.input})
		if e != nil {
			t.Fatal(e)
		}
		raw, e := primitive.JSON()
		if e != nil {
			t.Fatal(e)
		}
		if string(raw) != tc.plain {
			t.Fatalf("primitive=%s want %s", raw, tc.plain)
		}
		_, c, e := direct(t, Props{ID: "canonical-time", Now: now, ShowTime: true, TimeCells: []TimeCell{{SubType: Hour, Value: tc.input, Content: content.Text("Go cell")}}})
		if e != nil {
			t.Fatal(e)
		}
		if len(c.TimeCells) != 1 || c.TimeCells[0].Key != tc.key {
			t.Fatalf("finite key=%v want %s", c.TimeCells, tc.key)
		}
	}
	for _, pair := range [][2]any{{json.Number("1e1"), 10}, {json.Number("-0"), 0}} {
		_, _, e := direct(t, Props{ID: "duplicate-time", Now: now, ShowTime: true, TimeCells: []TimeCell{{SubType: Hour, Value: pair[0], Content: content.Text("first")}, {SubType: Hour, Value: pair[1], Content: content.Text("second")}}})
		if e == nil || !strings.Contains(e.Error(), "duplicate finite time cell") {
			t.Fatalf("equivalent values were not rejected: %v", e)
		}
	}
}
func TestValueKindPolicyPreservesAnAdoptedDomainAndRejectsConflicts(t *testing.T) {
	local, e := date.Local(date.Civil{Year: 2024, Month: 2, Day: 29, Hour: 9, Millisecond: 123})
	if e != nil {
		t.Fatal(e)
	}
	kind, offset, e := representation(Props{}, local)
	if e != nil || kind != date.KindLocalDateTime || offset != nil {
		t.Fatal(kind, offset, e)
	}
	for _, p := range []Props{{ValueKind: date.KindDateOnly}, {ValueOffsetSeconds: option.Some(0)}, {ValueKind: date.KindOffsetDateTime, ValueOffsetSeconds: option.Some(30)}} {
		if _, _, e := representation(p, local); e == nil {
			t.Fatal("incompatible policy accepted", p)
		}
	}
	if _, _, e := representation(Props{ValueKind: date.KindOffsetDateTime}, date.Null()); e == nil {
		t.Fatal("missing empty offset policy accepted")
	}
	kind, offset, e = representation(Props{ValueKind: date.KindOffsetDateTime, ValueOffsetSeconds: option.Some(0)}, date.Null())
	if e != nil || kind != date.KindOffsetDateTime || offset == nil || *offset != 0 {
		t.Fatal(kind, offset, e)
	}
}
func TestFiniteGoCellAndRendererOriginRenderOnce(t *testing.T) {
	n := day(t, 2024, 2, 15)
	calls := 0
	p := Props{ID: "picker-source", Value: n, Now: n, Cells: []Cell{{Value: day(t, 2024, 2, 20), Content: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		r := ContentRole(ctx)
		if r.Owner != "picker-source-root" || r.CellKey != "date:2024-02-20" {
			return fmt.Errorf("unexpected role %#v", r)
		}
		_, e := io.WriteString(w, "Go cell")
		return e
	}))}}}
	body, c, e := direct(t, p)
	if e != nil {
		t.Fatal(e)
	}
	if calls != 1 || len(c.Cells) != 1 || !strings.Contains(body, "Go cell") {
		t.Fatal(calls, c.Cells)
	}
	r, e := NewRenderer("/picker-source", Props{ID: "picker-renderer", Now: n, Value: n, Key: key.String("picker")}, RendererConfig{Version: "v1", CellRender: func(_ context.Context, _ date.Value, i CellInfo) (content.Node, error) {
		calls++
		return content.View(i.Origin()), nil
	}})
	if e != nil {
		t.Fatal(e)
	}
	calls = 0
	_, c, e = direct(t, r.props)
	if e != nil {
		t.Fatal(e)
	}
	if calls != 42 || c.Renderer == nil || len(c.Cells) != 42 {
		t.Fatal(calls, len(c.Cells))
	}
}
func TestPopupSemanticsReplacePartsAndKeepLegacyFinalOverrides(t *testing.T) {
	n := day(t, 2024, 2, 15)
	p := Props{ID: "picker-style", Value: n, Now: n, PopupClassName: "popup-new", DropdownClassName: "popup-old", PopupStyle: semantic.Style{"z-index": "0", "opacity": "0.8"}, Styles: semantic.Styles{"popup.root": {"opacity": "0.4"}, "root": {"color": "blue"}}}
	_, c, e := direct(t, p, config.Props{DatePicker: &config.DatePickerConfig{Config: semantic.Config{Style: semantic.Style{"border-width": "2px"}, Styles: semantic.Styles{"popup.root": {"outline-width": "3px", "opacity": "0.7"}, "root": {"color": "red"}}}}})
	if e != nil {
		t.Fatal(e)
	}
	for _, s := range c.Semantics {
		if !strings.Contains(s.ClassNames["popup.root"], "popup-new") || strings.Contains(s.ClassNames["popup.root"], "popup-old") {
			t.Fatal(s.ClassNames)
		}
		for _, style := range s.Styles {
			if style.Part == "popup.root" {
				if style.Properties["opacity"] != "0.8" || style.Properties["z-index"] != "0" || style.Properties["outline-width"] != "" {
					t.Fatal(style)
				}
			}
		}
	}
	p.PopupStyle = semantic.Style{"z-index": "var(--custom)"}
	if _, _, e = direct(t, p); e == nil {
		t.Fatal("unresolved popup z-index accepted")
	}
}
func TestDateStringPreservesNativeNullAndUndefined(t *testing.T) {
	for _, kind := range []string{"null", "undefined"} {
		var change Change
		e := json.Unmarshal([]byte(`{"value":{"kind":"null"},"dateString":{"kind":"`+kind+`"}}`), &change)
		if e != nil || change.DateString.Kind() != kind || !change.Value.IsNull() {
			t.Fatal(change, e)
		}
	}
}

func TestClearObjectPresenceShadowsTheDeprecatedProviderIcon(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name            string
		local, provider any
		legacy          content.Node
		want            string
		enabled         bool
	}{
		{"provider empty object", nil, ClearOptions{}, content.Text("X"), `data-icon="close-circle"`, true},
		{"provider boolean", nil, true, content.Text("X"), "X", true},
		{"local empty object retains provider object icon", ClearOptions{}, ClearOptions{ClearIcon: content.Text("P")}, content.Text("X"), "P", true},
		{"local object icon", ClearOptions{ClearIcon: content.Text("L")}, ClearOptions{}, content.Text("X"), "L", true},
		{"local false", false, ClearOptions{ClearIcon: content.Text("P")}, content.Text("X"), "", false},
	} {
		t.Run(test.name, func(t *testing.T) {
			enabled, icon, err := resolveClear(test.local, test.provider, test.legacy)
			if err != nil {
				t.Fatal(err)
			}
			if enabled != test.enabled {
				t.Fatal(enabled)
			}
			var b bytes.Buffer
			if err = icon.Render(ctx, &b); err != nil {
				t.Fatal(err)
			}
			if test.enabled && !strings.Contains(b.String(), test.want) {
				t.Fatal(b.String())
			}
		})
	}
}
func TestInputSuffixAndClearHaveNoInsertedWhitespaceNodes(t *testing.T) {
	v := view{ID: "picker", Root: "picker-root", Prefix: "ant-picker", State: protocol.SemanticState{ClassNames: map[string]string{}}, HasSuffix: true, AllowClear: true, ClearVisible: true, SuffixNode: templ.Raw("Suffix"), Feedback: templ.NopComponent, ClearIcon: templ.Raw("Clear")}
	var b bytes.Buffer
	if err := template(v).Render(t.Context(), &b); err != nil {
		t.Fatal(err)
	}
	body := b.String()
	input := regexp.MustCompile(`<input[^>]*>`).FindStringIndex(body)
	if input == nil || !strings.HasPrefix(body[input[1]:], "<span") {
		t.Fatal("input acquired a whitespace text sibling")
	}
	suffixEnd := strings.Index(body, "</span>") + len("</span>")
	if !strings.HasPrefix(body[suffixEnd:], "<button") {
		t.Fatal("suffix acquired a whitespace text sibling")
	}
}

func TestLegacyCellRendererReceivesTodayAndHonorsModernPrecedence(t *testing.T) {
	d := day(t, 2024, 3, 5)
	today := day(t, 2024, 3, 8)
	got := ""
	cfg := RendererConfig{DateRender: func(_ context.Context, current, now date.Value) (content.Node, error) {
		if current != d || now != today {
			t.Fatal("wrong date renderer arguments")
		}
		got = "date"
		return content.Text("date"), nil
	}}
	if _, err := cfg.cellRenderer()(t.Context(), d, CellInfo{Today: today, Type: Date}); err != nil || got != "date" {
		t.Fatalf("date render: %s %v", got, err)
	}
	cfg.CellRender = func(context.Context, date.Value, CellInfo) (content.Node, error) {
		got = "modern"
		return content.Text("modern"), nil
	}
	if _, err := cfg.cellRenderer()(t.Context(), d, CellInfo{Today: today, Type: Date}); err != nil || got != "modern" {
		t.Fatalf("cell render: %s %v", got, err)
	}
}
