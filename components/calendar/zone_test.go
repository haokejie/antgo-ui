package calendar

import (
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/rendering"
	"strings"
	"testing"
	"time"
)

func TestNamedZoneCalendarAcrossSpringBoundary(t *testing.T) {
	const zone = "America/New_York"
	value, err := date.Zoned(time.Date(2024, 3, 9, 14, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
	if err != nil {
		t.Fatal(err)
	}
	body, c, err := direct(t, Props{RenderMode: rendering.Server, ID: "calendar-named-zone", Now: day(t, 2024, 3, 9), Value: value})
	if err != nil {
		t.Fatal(err)
	}
	if c.Value.Zone == nil || *c.Value.Zone != zone || strings.Count(body, `data-antgo-calendar-cell=`) != 42 {
		t.Fatal("calendar lost named zone or cells")
	}
}
