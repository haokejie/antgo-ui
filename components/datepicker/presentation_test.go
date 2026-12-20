package datepicker

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
)

func TestWeekNumberColumnAndPreviewAreIndependentOfPicker(t *testing.T) {
	now := day(t, 2026, 11, 12)
	off, on := option.Some(false), option.Some(true)
	for _, test := range []struct {
		component templ.Component
		weeks     int
		show      bool
	}{
		{New(Props{RenderMode: rendering.Server, ID: "single", Now: now, ShowWeek: on, PreviewValue: off}), 6, true},
		{New(Props{RenderMode: rendering.Server, ID: "week", Now: now, Picker: Week, ShowWeek: off, PreviewValue: off}), 0, false},
		{Range(RangeProps{RenderMode: rendering.Server, ID: "range", Now: now, ShowWeek: on, PreviewValue: off}), 12, true},
		{Multiple(MultipleProps{RenderMode: rendering.Server, ID: "multiple", Now: now, ShowWeek: on, PreviewValue: off}), 6, true},
	} {
		body, c, err := directComponent(t, test.component)
		if err != nil {
			t.Fatal(err)
		}
		if c.PreviewValue == nil || *c.PreviewValue || c.ShowWeek == nil || *c.ShowWeek != test.show || strings.Count(body, `ant-picker-cell-week`) != test.weeks {
			t.Errorf("bad week presentation picker=%s, weeks=%d", c.Picker, strings.Count(body, `ant-picker-cell-week`))
		}
	}
	for _, p := range []Props{{ShowWeek: option.Null[bool]()}, {PreviewValue: option.Null[bool]()}} {
		if _, _, err := direct(t, p); err == nil {
			t.Error("accepted null")
		}
	}
}

func TestRangeNavigationIconsAreCapturedPerPhysicalPanel(t *testing.T) {
	var seen []string
	icon := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := ContentRole(ctx)
		label := fmt.Sprintf("%s/%d", role.Part, role.PanelIndex)
		seen = append(seen, label)
		_, err := io.WriteString(w, label)
		return err
	}))
	body, _, err := directComponent(t, Range(RangeProps{RenderMode: rendering.Server, ID: "navigation", Now: day(t, 2026, 11, 12), PrevIcon: icon, NextIcon: icon, SuperPrevIcon: icon, SuperNextIcon: icon}))
	if err != nil {
		t.Fatal(err)
	}
	if len(seen) != 8 {
		t.Fatal("each physical slot must render once", seen)
	}
	for _, name := range []string{"super-prev-icon", "prev-icon", "next-icon", "super-next-icon"} {
		for i := 0; i < 2; i++ {
			label := fmt.Sprintf(">%s/%d<", name, i)
			if strings.Count(body, label) != 2 {
				t.Error("missing header and source", label)
			}
		}
	}
}

func TestBrowserClockPreservesSelectedAndExplicitCursors(t *testing.T) {
	clock := ClockPolicy{Domain: ClockBrowser}
	v := day(t, 2026, 11, 12)
	for _, test := range []struct {
		p        Props
		implicit bool
	}{
		{Props{Clock: clock}, true}, {Props{Clock: clock, DefaultValue: v}, false}, {Props{Clock: clock, PickerValue: v}, false}, {Props{Clock: clock, DefaultPickerValue: v}, false},
	} {
		_, cfg, err := direct(t, test.p)
		if err != nil {
			t.Fatal(err)
		}
		if len(cfg.ClockCursors) != 1 || cfg.ClockCursors[0] != test.implicit {
			t.Fatalf("browser clock lost value source %v", cfg.ClockCursors)
		}
	}
}
