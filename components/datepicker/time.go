package datepicker

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"strconv"

	"github.com/a-h/templ"
)

type TimeUnit string

const (
	Hour        TimeUnit = "hour"
	Minute      TimeUnit = "minute"
	Second      TimeUnit = "second"
	Millisecond TimeUnit = "millisecond"
	Meridiem    TimeUnit = "meridiem"
)

// DisabledTime expressions return number arrays. Value is {date,hour?,minute?,second?}.
type DisabledTime struct{ Hours, Minutes, Seconds, Milliseconds expr.Expression }
type TimeOptions struct {
	Format                                                        string
	ShowHour, ShowMinute, ShowSecond, ShowMillisecond, Use12Hours option.Value[bool]
	HourStep, MinuteStep, SecondStep, MillisecondStep             option.Value[int]
	HideDisabledOptions, ChangeOnScroll                           bool
	DefaultOpenValue                                              date.Value
	DisabledTime                                                  DisabledTime
}
type TimeCell struct {
	SubType TimeUnit
	Value   any
	Content content.Node
}
type TimeCellInfo struct {
	Today   date.Value
	Type    PanelMode
	SubType TimeUnit
	Locale  locale.Locale
	origin  templ.Component
}

func (i TimeCellInfo) Origin() templ.Component { return i.origin }

// timeOptionsWire validates both public entries through one description.
func timeOptionsWire(o TimeOptions) (*protocol.DatePickerTimeOptions, error) {
	out := &protocol.DatePickerTimeOptions{}
	if o.Format != "" {
		out.Format = &o.Format
	}
	for _, field := range []struct {
		v      option.Value[bool]
		target **bool
	}{{o.ShowHour, &out.ShowHour}, {o.ShowMinute, &out.ShowMinute}, {o.ShowSecond, &out.ShowSecond}, {o.ShowMillisecond, &out.ShowMillisecond}, {o.Use12Hours, &out.Use12Hours}} {
		if field.v.IsNull() {
			return nil, fmt.Errorf("datepicker: time booleans cannot be null")
		}
		if v, ok := field.v.Get(); ok {
			*field.target = &v
		}
	}
	for _, field := range []struct {
		v      option.Value[int]
		target **float64
	}{{o.HourStep, &out.HourStep}, {o.MinuteStep, &out.MinuteStep}, {o.SecondStep, &out.SecondStep}, {o.MillisecondStep, &out.MillisecondStep}} {
		if field.v.IsNull() {
			return nil, fmt.Errorf("datepicker: time steps cannot be null")
		}
		if v, ok := field.v.Get(); ok {
			if v <= 0 || int64(v) > 9007199254740991 {
				return nil, fmt.Errorf("datepicker: time steps must be positive safe integers")
			}
			n := float64(v)
			*field.target = &n
		}
	}
	if o.HideDisabledOptions {
		v := true
		out.HideDisabledOptions = &v
	}
	if o.ChangeOnScroll {
		v := true
		out.ChangeOnScroll = &v
	}
	if !o.DefaultOpenValue.IsUndefined() {
		if e := accepted(o.DefaultOpenValue, false); e != nil {
			return nil, e
		}
		if o.DefaultOpenValue.Kind() == date.KindDateOnly {
			return nil, fmt.Errorf("datepicker: DefaultOpenValue must contain a clock")
		}
		v, e := wireDate(o.DefaultOpenValue)
		if e != nil {
			return nil, e
		}
		out.DefaultOpenValue = &v
	}
	d := &protocol.DatePickerDisabledTime{}
	for _, f := range []struct {
		v      expr.Expression
		target **protocol.Expression
	}{{o.DisabledTime.Hours, &d.Hours}, {o.DisabledTime.Minutes, &d.Minutes}, {o.DisabledTime.Seconds, &d.Seconds}, {o.DisabledTime.Milliseconds, &d.Milliseconds}} {
		raw, e := f.v.JSON(false)
		if e != nil {
			return nil, e
		}
		if raw != nil {
			var v protocol.Expression
			if e = json.Unmarshal(raw, &v); e != nil {
				return nil, e
			}
			*f.target = &v
		}
	}
	if d.Hours != nil || d.Minutes != nil || d.Seconds != nil || d.Milliseconds != nil {
		out.DisabledTime = d
	}
	return out, nil
}
func showTime(raw any) (*protocol.DatePickerTimeOptions, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		if !v {
			return nil, nil
		}
		return timeOptionsWire(TimeOptions{})
	case TimeOptions:
		return timeOptionsWire(v)
	case *TimeOptions:
		if v == nil {
			return nil, nil
		}
		return timeOptionsWire(*v)
	default:
		return nil, fmt.Errorf("datepicker: ShowTime requires bool or TimeOptions")
	}
}
func timeCellValue(cell TimeCell) (value.Value, error) {
	raw, e := json.Marshal(cell.Value)
	if e != nil {
		return value.Value{}, e
	}
	var v any
	if e = json.Unmarshal(raw, &v); e != nil {
		return value.Value{}, e
	}
	if cell.SubType == Meridiem {
		if v != "am" && v != "pm" {
			return value.Value{}, fmt.Errorf("datepicker: meridiem cell requires am or pm")
		}
	} else {
		if cell.SubType != Hour && cell.SubType != Minute && cell.SubType != Second && cell.SubType != Millisecond {
			return value.Value{}, fmt.Errorf("datepicker: invalid time cell subtype")
		}
		n, ok := v.(float64)
		if !ok || math.IsNaN(n) || math.IsInf(n, 0) || math.Trunc(n) != n || math.Abs(n) > 9007199254740991 {
			return value.Value{}, fmt.Errorf("datepicker: time cell requires a safe integer")
		}
		raw = []byte(strconv.FormatInt(int64(n), 10))
	}
	envelope := map[string]any{"kind": "number", "number": string(raw)}
	if cell.SubType == Meridiem {
		envelope = map[string]any{"kind": "string", "scalar": v}
	}
	b, e := json.Marshal(envelope)
	if e != nil {
		return value.Value{}, e
	}
	var out value.Value
	e = json.Unmarshal(b, &out)
	return out, e
}
