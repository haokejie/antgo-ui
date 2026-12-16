package datepicker

import (
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestMaskFormatPreservesSSRAndDateValues(t *testing.T) {
	now := day(t, 2026, 11, 12)
	end := day(t, 2026, 11, 16)
	clock, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 9, Minute: 30, Second: 45, Millisecond: 123})
	if err != nil {
		t.Fatal(err)
	}
	pair := RangeValue{now, end}
	const pattern = MaskFormat("YYYY/MM/DD")
	const dateTimePattern = MaskFormat("YYYY-MM-DD HH:mm:ss.SSS")
	for _, tc := range []struct {
		name      string
		picker    templ.Component
		format    MaskFormat
		valueAttr string
		kind      string
	}{
		{"empty", New(Props{ID: "mask-empty", Now: now, Format: pattern}), pattern, `value=""`, "date-only"},
		{"date", New(Props{ID: "mask-single", Now: now, Value: now, Format: pattern}), pattern, `value="2026/11/12"`, "date-only"},
		{"showTime", New(Props{ID: "mask-time", Now: clock, Value: clock, Format: dateTimePattern, ShowTime: true}), dateTimePattern, `value="2026-11-12 09:30:45.123"`, "local-datetime"},
		{"range", Range(RangeProps{ID: "mask-range", Now: now, Value: option.Some(&pair), Format: pattern}), pattern, `value="2026/11/16"`, "date-only"},
		{"multiple", Multiple(MultipleProps{ID: "mask-multiple", Now: now, Value: option.Some([]date.Value{now, end}), Format: pattern}), pattern, `value="2026/11/12,2026/11/16"`, "date-only"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body, config, err := directComponent(t, tc.picker)
			if err != nil {
				t.Fatal(err)
			}
			live, _, _ := strings.Cut(body, `<template data-antgo-datepicker-sources=`)
			if config.FormatMask == nil || !*config.FormatMask || len(config.Formats) != 1 || config.Formats[0] != string(tc.format) || config.ValueKind != tc.kind {
				t.Fatalf("mask format or value kind differs: %v, %s, %v", config.Formats, config.ValueKind, config.FormatMask)
			}
			if !strings.Contains(live, tc.valueAttr) {
				t.Errorf("SSR input lacks %s", tc.valueAttr)
			}
		})
	}
}

func TestMaskFormatRejectsEmptyAndNonEditableFormats(t *testing.T) {
	now := day(t, 2026, 11, 12)
	for _, test := range []struct {
		format MaskFormat
		error  string
	}{
		{"", "Format cannot contain an empty string"},
		{"M-D", "mask requires an editable date or time segment"},
	} {
		_, _, err := direct(t, Props{ID: "bad-mask", Now: now, Format: test.format})
		if err == nil || !strings.Contains(err.Error(), test.error) {
			t.Errorf("MaskFormat(%q) returned %v", test.format, err)
		}
	}
}
