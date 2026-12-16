package timepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func local(t *testing.T) date.Value {
	t.Helper()
	v, e := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 9, Minute: 30, Second: 45, Millisecond: 123})
	if e != nil {
		t.Fatal(e)
	}
	return v
}
func direct(t *testing.T, p Props, provider config.Props) (string, protocol.DatePickerConfig, error) {
	t.Helper()
	return renderPicker(t, New(p), provider)
}

func renderPicker(t *testing.T, picker templ.Component, provider config.Props) (string, protocol.DatePickerConfig, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var b bytes.Buffer
	e = config.Provider(provider, picker).Render(ctx, &b)
	if e != nil {
		return b.String(), protocol.DatePickerConfig{}, e
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing shared descriptor")
	}
	var c protocol.DatePickerConfig
	e = json.Unmarshal([]byte(html.UnescapeString(m[1])), &c)
	return b.String(), c, e
}

func TestMultipleTimeKeepsClockInSharedPicker(t *testing.T) {
	now := local(t)
	body, c, err := renderPicker(t, Multiple(MultipleProps{
		MultipleProps: datepicker.MultipleProps{ID: "times", Now: now, DefaultValue: option.Some([]date.Value{now}), Format: "HH:mm"},
		Time:          TimeOptions{MinuteStep: option.Some(15)},
	}), config.Props{})
	if err != nil {
		t.Fatal(err)
	}
	if c.Picker != "time" || c.Multiple == nil || !*c.Multiple || c.Time == nil || c.Time.MinuteStep == nil || *c.Time.MinuteStep != 15 || c.ShowTime != nil {
		t.Fatal("multiple time picker lost its standalone clock or enabled date ShowTime")
	}
	if !strings.Contains(body, "09:30") || !strings.Contains(body, `data-antgo-datepicker-time-column="minute"`) {
		t.Fatal("missing selected time or minute column")
	}
}

func TestTimeEntryUsesSharedResourceAndKeepsNeedConfirmPresence(t *testing.T) {
	for _, tc := range []struct {
		confirm  option.Value[bool]
		expected bool
	}{{option.Value[bool]{}, true}, {option.Some(false), false}} {
		body, c, e := direct(t, Props{ID: "time", Now: local(t), NeedConfirm: tc.confirm}, config.Props{})
		if e != nil {
			t.Fatal(e)
		}
		live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
		if c.Picker != "time" || (c.Mode == nil || *c.Mode != "time") || c.NeedConfirm != tc.expected || c.Value.Kind != "null" || c.ValueKind != "local-datetime" || strings.Count(live, "<input ") != 1 || strings.Contains(body, `data-antgo-component="timepicker"`) || !strings.Contains(body, `data-antgo-datepicker-time-column="hour"`) {
			t.Fatalf("invalid shared time entry: %+v", c)
		}
		if strings.Contains(body, `data-antgo-datepicker-header=`) {
			t.Fatal("standalone time must have no date header")
		}
	}
}
func TestTimeInputSizeUsesTheFirstFormatAndNativeTimeBase(t *testing.T) {
	for _, tc := range []struct {
		format any
		size   string
	}{{"HH:mm:ss", "10"}, {"HH:mm", "10"}, {[]string{"HH:mm:ss.SSS A", "HH:mm"}, "16"}} {
		body, _, e := direct(t, Props{ID: "time-size", Now: local(t), Format: tc.format}, config.Props{})
		if e != nil {
			t.Fatal(e)
		}
		live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
		if !strings.Contains(live, `size="`+tc.size+`"`) {
			t.Fatalf("input size for %v differs: %s", tc.format, live)
		}
	}
}
func TestTimeProviderIsolationAndPrimitiveGoCells(t *testing.T) {
	count := 0
	cell := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		count++
		r := ContentRole(ctx)
		if r.SubType != Hour || r.Unit.Kind() != "number" {
			t.Fatal("time role lost primitive")
		}
		_, e := io.WriteString(w, "Go hour")
		return e
	}))
	body, c, e := direct(t, Props{ID: "time-content", Now: local(t), Cells: []TimeCell{{SubType: Hour, Value: 9, Content: cell}}, Styles: semantic.Styles{"popup.root": {"color": "blue"}}}, config.Props{DatePicker: &config.DatePickerConfig{Config: semantic.Config{Class: "date-only"}}, TimePicker: &config.TimePickerConfig{Config: semantic.Config{Class: "time-only", ClassNames: semantic.ClassNames{"root": "provider-root"}, Styles: semantic.Styles{"popup.root": {"color": "red", "border-width": "3px"}}}}})
	if e != nil {
		t.Fatal(e)
	}
	if count != 1 || len(c.TimeCells) != 1 || !strings.Contains(body, "Go hour") || strings.Contains(c.CallerClass, "date-only") || !strings.Contains(c.CallerClass, "time-only") {
		t.Fatal("time content/provider contract")
	}
	for _, s := range c.Semantics {
		for _, style := range s.Styles {
			if style.Part == "popup.root" && (style.Properties["color"] != "blue" || style.Properties["border-width"] != "") {
				t.Fatal("popup part was deep merged")
			}
		}
	}
}
func TestTimeRejectsDateOnlyAndUnsupportedSemanticParts(t *testing.T) {
	d, _ := date.Date(2026, 11, 12)
	for _, p := range []Props{{ID: "wrong-kind", Now: local(t), Value: d}, {ID: "wrong-semantic", Now: local(t), ClassNames: semantic.ClassNames{"popup.header": "no"}}} {
		if _, _, e := direct(t, p, config.Props{}); e == nil {
			t.Fatal("invalid time declaration accepted")
		}
	}
}

func TestTimePickerForwardsPreviewValueIncludingFalse(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		for _, child := range []templ.Component{New(Props{ID: "time", Now: local(t), PreviewValue: option.Some(enabled)}), Range(RangeProps{ID: "times", Now: local(t), PreviewValue: option.Some(enabled)})} {
			_, cfg, err := renderPicker(t, child, config.Props{})
			if err != nil {
				t.Fatal(err)
			}
			if cfg.PreviewValue == nil || *cfg.PreviewValue != enabled {
				t.Error("lost preview option", enabled)
			}
		}
	}
}
