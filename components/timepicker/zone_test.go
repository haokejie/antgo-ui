package timepicker

import (
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/date"
	"strings"
	"testing"
	"time"
)

func TestNamedZoneTimePickerFold(t *testing.T) {
	const zone = "America/New_York"
	value, err := date.Zoned(time.Date(2024, 11, 3, 6, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
	if err != nil {
		t.Fatal(err)
	}
	body, c, err := direct(t, Props{ID: "clock-fold", Now: local(t), Value: value, Format: "HH:mm Z"}, config.Props{})
	if err != nil || c.ValueKind != "zoned-instant" || !strings.Contains(body, `value="01:30 -05:00"`) {
		t.Fatalf("later offset lost: %v, kind=%s", err, c.ValueKind)
	}
	_, c, err = direct(t, Props{ID: "clock-blank", Now: local(t), ValueKind: date.KindZonedInstant, ValueZone: zone}, config.Props{})
	if err != nil || c.ValueZone == nil || *c.ValueZone != zone {
		t.Fatalf("missing named empty policy: %v", err)
	}
}
