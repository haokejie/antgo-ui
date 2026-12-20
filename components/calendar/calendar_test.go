package calendar

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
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
func direct(t *testing.T, p Props, providers ...config.Props) (string, protocol.CalendarConfig, error) {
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
		return b.String(), protocol.CalendarConfig{}, e
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing descriptor")
	}
	var c protocol.CalendarConfig
	e = json.Unmarshal([]byte(html.UnescapeString(m[1])), &c)
	return b.String(), c, e
}
func TestPanelAndRealHeaderShareExplicitSnapshot(t *testing.T) {
	p := Props{RenderMode: rendering.Server, ID: "calendar-initial", Value: day(t, 2024, 2, 29), Now: day(t, 2024, 2, 29), Locale: locale.ZhCN(), Fullscreen: option.Some(false), ShowWeek: true}
	body, c, e := direct(t, p, config.Props{Direction: config.RTL})
	if e != nil {
		t.Fatal(e)
	}
	live := strings.Split(body, `<template data-antgo-calendar-sources=`)[0]
	if strings.Count(live, `data-antgo-calendar-cell=`) != 42 || strings.Count(live, `data-antgo-calendar-week `) != 6 {
		t.Fatal("date/week grid differs")
	}
	if strings.Count(live, `data-antgo-component="selectbox"`) != 2 || strings.Count(live, `data-antgo-radio-kind="group"`) != 1 {
		t.Fatal("header must use real Select and Radio.Group")
	}
	if c.Clock.Domain != "snapshot" || c.Now.Kind != "date-only" || c.Value.Civil.Day != 29 || c.Mode != "month" || c.Fullscreen {
		t.Fatal(c)
	}
	if !strings.Contains(live, "ant-picker-calendar-rtl") || strings.Contains(live, "ant-picker-panel-rtl") || strings.Contains(live, "</thead> ") {
		t.Fatal("Calendar RTL or table text boundary differs")
	}
	p.Mode = option.Some(Year)
	body, _, e = direct(t, p)
	if e != nil {
		t.Fatal(e)
	}
	live = strings.Split(body, `<template data-antgo-calendar-sources=`)[0]
	if strings.Count(live, `data-antgo-calendar-cell=`) != 12 || strings.Count(live, `data-antgo-component="selectbox"`) != 1 || strings.Contains(live, "<thead>") {
		t.Fatal("year panel is not 12 months with one Select")
	}
}
func TestFiniteGoCellsPrepareOnceAndKeepRealSources(t *testing.T) {
	calls := 0
	var role Role
	p := Props{ID: "calendar-content", Value: day(t, 2024, 2, 15), Now: day(t, 2024, 2, 15), Cells: []Cell{{Value: day(t, 2024, 2, 20), Content: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		role = ContentRole(ctx)
		id := fmt.Sprintf("%s-%s-input", role.Owner, role.CellKey)
		return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("draft")}).Render(ctx, w)
	}))}}}
	body, c, e := direct(t, p)
	if e != nil {
		t.Fatal(e)
	}
	if calls != 1 || role.Owner != p.ID || role.CellKey != "date:2024-02-20" || len(c.Cells) != 1 {
		t.Fatal(calls, role, c.Cells)
	}
	if strings.Count(body, `data-antgo-component="input"`) != 2 {
		t.Fatal("live/pristine source must reuse one real Go render")
	}
}
func TestRendererCallbacksRunForActualPanelAndRejectOpaqueTimeDomain(t *testing.T) {
	calls := 0
	r, e := NewRenderer("/calendar-source", Props{ID: "calendar-renderer", Value: day(t, 2024, 2, 15), Now: day(t, 2024, 2, 15)}, RendererConfig{Version: "v1", CellRender: func(ctx context.Context, v date.Value, info CellInfo) (content.Node, error) {
		calls++
		if ContentRole(ctx).CellKey == "" || info.Type != "date" {
			return content.Node{}, fmt.Errorf("missing actual cell info")
		}
		return content.View(info.Origin()), nil
	}, DisabledDate: func(_ context.Context, v date.Value) (bool, error) { c, _ := v.Civil(); return c.Day == 20, nil }})
	if e != nil {
		t.Fatal(e)
	}
	_, c, e := direct(t, r.props)
	if e != nil {
		t.Fatal(e)
	}
	if calls != 42 || c.Renderer == nil || len(c.DisabledDates) == 0 || len(c.Cells) != 42 {
		t.Fatal(calls, len(c.DisabledDates), len(c.Cells))
	}
	var unknown date.Value
	if e = json.Unmarshal([]byte(`{"kind":"null"}`), &unknown); e != nil {
		t.Fatal(e)
	}
	if _, _, e = direct(t, Props{Value: unknown, Now: day(t, 2024, 1, 1)}); e == nil {
		t.Fatal("null was used as a valid calendar date")
	}
}
func TestClockDefaultsAreExplicitAndSnapshotRequiresNow(t *testing.T) {
	_, c, e := direct(t, Props{ID: "calendar-default"})
	if e != nil {
		t.Fatal(e)
	}
	if c.Clock.Domain != "utc" || c.Now.Kind != "local-datetime" || c.Now.EpochMs != nil {
		t.Fatal(c.Clock, c.Now)
	}
	if _, _, e = direct(t, Props{Clock: ClockPolicy{Domain: ClockSnapshot}}); e == nil {
		t.Fatal("snapshot without Now accepted")
	}
	if _, _, e = direct(t, Props{Clock: ClockPolicy{Domain: ClockFixedOffset, OffsetSeconds: 13}}); e == nil {
		t.Fatal("second-precision clock was rounded")
	}
}

func TestLegacyCellRenderersFollowPanelAndPrecedence(t *testing.T) {
	called := ""
	legacy := func(name string) func(context.Context, date.Value) (content.Node, error) {
		return func(context.Context, date.Value) (content.Node, error) {
			called = name
			return content.Text(name), nil
		}
	}
	modern := func(_ context.Context, _ date.Value, info CellInfo) (content.Node, error) {
		called = "modern-" + info.Type
		return content.Text(called), nil
	}
	cfg := RendererConfig{DateCellRender: legacy("date"), MonthCellRender: legacy("month")}
	check := func(panel, want string, whole bool) {
		t.Helper()
		cb, full := cfg.cellRenderer(panel)
		if cb == nil || full != whole {
			t.Fatalf("%s: wrong callback mode %v", panel, full)
		}
		called = ""
		_, err := cb(t.Context(), day(t, 2024, 3, 3), CellInfo{Type: panel})
		if err != nil || called != want {
			t.Fatalf("%s: got %q, %v", panel, called, err)
		}
	}
	check("date", "date", false)
	check("month", "month", false)
	cfg.CellRender = modern
	check("date", "modern-date", false)
	cfg.DateFullCellRender = legacy("full-date")
	check("date", "full-date", true)
	check("month", "modern-month", false)
	cfg.MonthFullCellRender = legacy("full-month")
	check("month", "full-month", true)
	cfg.FullCellRender = modern
	check("date", "modern-date", true)
	check("month", "modern-month", true)
}

func TestValidRangeIncludesBothCalendarDaysRegardlessOfTime(t *testing.T) {
	at := func(day, hour int) date.Value {
		t.Helper()
		v, err := date.Local(date.Civil{Year: 2026, Month: 12, Day: day, Hour: hour})
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	for _, hour := range []int{0, 23} {
		now := at(16, hour)
		body, _, err := direct(t, Props{RenderMode: rendering.Server, ID: "range", Now: now, Value: now, ValidRange: &[2]date.Value{at(10, 12), at(25, 12)}})
		if err != nil {
			t.Fatal(err)
		}
		for _, d := range []int{9, 10, 11, 24, 25, 26} {
			cell := regexp.MustCompile(fmt.Sprintf(`<td [^>]*data-antgo-calendar-cell="date:2026-12-%02d"[^>]*>`, d)).FindString(body)
			if cell == "" || strings.Contains(cell, "ant-picker-cell-disabled") != (d < 10 || d > 25) {
				t.Fatalf("calendar hour %d day %d: %s", hour, d, cell)
			}
		}
	}
}
