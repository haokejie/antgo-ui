package timepicker

import (
	"bytes"
	"encoding/json"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"regexp"
	"strings"
	"testing"
)

func TestTimeRangeKeepsSharedResourcesAndUncontrolledDefaultModes(t *testing.T) {
	now, e := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 10, Minute: 25, Second: 35})
	if e != nil {
		t.Fatal(e)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var out bytes.Buffer
	if e = Range(RangeProps{ID: "time-range", Now: now}).Render(ctx, &out); e != nil {
		t.Fatal(e)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(out.String())
	if len(match) != 2 {
		t.Fatal("missing picker descriptor")
	}
	var c protocol.DatePickerConfig
	if e = json.Unmarshal([]byte(html.UnescapeString(match[1])), &c); e != nil {
		t.Fatal(e)
	}
	if c.Range == nil || !*c.Range || c.Picker != "time" || c.Time == nil || c.ShowTime != nil || c.ModeControlled || c.ValueKind != "local-datetime" || len(c.RangeModes) != 2 || c.RangeModes[0] != "time" || c.RangeModes[1] != "time" {
		t.Fatal("TimePicker.Range must use the shared range host and natural default modes")
	}
	if strings.Count(out.String(), `data-antgo-datepicker-range-input=`) != 2 || !strings.Contains(out.String(), `data-icon="clock-circle"`) {
		t.Fatal("time range needs two real inputs and its native clock icon")
	}
}
