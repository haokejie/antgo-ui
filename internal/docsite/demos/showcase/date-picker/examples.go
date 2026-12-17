package datepickerdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"
)

func day(year, month, d int) date.Value {
	v, err := date.Date(year, month, d)
	if err != nil {
		panic(err)
	}
	return v
}
func relative(offset int) date.Value {
	t := time.Now().AddDate(0, 0, offset)
	return day(t.Year(), int(t.Month()), t.Day())
}

// Demo: basic
func Basic() templ.Component {
	return row(
		datepicker.New(datepicker.Props{}),
		datepicker.New(datepicker.Props{Picker: datepicker.Week}),
		datepicker.New(datepicker.Props{Picker: datepicker.Month}),
		datepicker.New(datepicker.Props{Picker: datepicker.Quarter}),
		datepicker.New(datepicker.Props{Picker: datepicker.Year}),
	)
}

// Demo: range-picker
func RangePicker() templ.Component {
	return stack(
		datepicker.Range(datepicker.RangeProps{}),
		datepicker.Range(datepicker.RangeProps{ShowTime: true}),
		datepicker.Range(datepicker.RangeProps{Picker: datepicker.Week}),
		datepicker.Range(datepicker.RangeProps{Picker: datepicker.Month}),
		datepicker.Range(datepicker.RangeProps{Picker: datepicker.Quarter}),
		datepicker.Range(datepicker.RangeProps{Picker: datepicker.Year}),
	)
}

// Demo: multiple
func Multiple() templ.Component {
	field := func(size config.Size) templ.Component {
		return datepicker.Multiple(datepicker.MultipleProps{
			Size:         size,
			MaxTagCount:  "responsive",
			DefaultValue: option.Some([]date.Value{day(2000, 1, 1), day(2000, 1, 3), day(2000, 1, 5)}),
		})
	}
	return column(field(config.Small), field(""), field(config.Large))
}

// Demo: needConfirm
func NeedConfirm() templ.Component {
	return datepicker.New(datepicker.Props{NeedConfirm: option.Some(true)})
}

// Demo: switchable
func Switchable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "type", "date", []string{"time", "date", "week", "month", "quarter", "year"}, func(kind string) templ.Component {
		if kind == "time" {
			return timepicker.New(timepicker.Props{})
		}
		return datepicker.New(datepicker.Props{Picker: datepicker.PanelMode(kind)})
	})
}

// Demo: format
func Format() templ.Component {
	first := day(2015, 1, 1)
	return stack(datepicker.New(datepicker.Props{Format: "YYYY/MM/DD", DefaultValue: first}), datepicker.New(datepicker.Props{Format: []string{"DD/MM/YYYY", "DD/MM/YY", "DD-MM-YYYY", "DD-MM-YY"}, DefaultValue: first}),
		datepicker.New(datepicker.Props{Format: "YYYY/MM", Picker: datepicker.Month, DefaultValue: first}), datepicker.New(datepicker.Props{Format: "MM/DD", Picker: datepicker.Week, DefaultValue: relative(0)}),
		datepicker.Range(datepicker.RangeProps{Format: "YYYY/MM/DD", DefaultValue: option.Some(&datepicker.RangeValue{first, first})}), datepicker.New(datepicker.Props{Format: "[custom format: ]YYYY/MM/DD", DefaultValue: first}))
}

// Demo: time
func Time() templ.Component {
	return stack(
		datepicker.New(datepicker.Props{ShowTime: true}),
		datepicker.Range(datepicker.RangeProps{ShowTime: datepicker.TimeOptions{Format: "HH:mm"}, Format: "YYYY-MM-DD HH:mm"}),
	)
}

// Demo: mask
func Mask() templ.Component {
	return stack(
		datepicker.New(datepicker.Props{Format: datepicker.MaskFormat("YYYY-MM-DD")}),
		datepicker.New(datepicker.Props{Format: datepicker.MaskFormat("YYYY-MM-DD HH:mm:ss"), ShowTime: true}),
	)
}

// Demo: date-range
func DateRange() templ.Component {
	return datepicker.New(datepicker.Props{DefaultValue: day(2019, 9, 3), MinDate: day(2019, 8, 1), MaxDate: day(2020, 10, 31)})
}

// Demo: disabled
func Disabled() templ.Component {
	fixed := day(2015, 6, 6)
	return stack(datepicker.New(datepicker.Props{DefaultValue: fixed, Disabled: option.Some(true)}), datepicker.New(datepicker.Props{Picker: datepicker.Month, DefaultValue: fixed, Disabled: option.Some(true)}),
		datepicker.Range(datepicker.RangeProps{DefaultValue: option.Some(&datepicker.RangeValue{fixed, fixed}), Disabled: true}), datepicker.Range(datepicker.RangeProps{
			DefaultValue: option.Some(&datepicker.RangeValue{day(2019, 9, 3), day(2019, 11, 22)}),
			Disabled:     [2]bool{false, true},
		}))
}

// Demo: disabled-date
func DisabledDate() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		today := time.Now()
		dateIndex := expr.Get(expr.Get(expr.Value(), expr.Literal("date")), expr.Literal("civil"))
		part := func(name string) expr.Expression { return expr.Get(dateIndex, expr.Literal(name)) }
		year := expr.Call("multiply", part("year"), expr.Literal(10000))
		month := expr.Call("multiply", part("month"), expr.Literal(100))
		index := expr.Call("add", year, expr.Call("add", month, part("day")))
		first := today.Year()*10000 + int(today.Month())*100 + 1
		past := expr.Call("less", index, expr.Literal(first+today.Day()))
		previousMonths := expr.Call("less", index, expr.Literal(first))
		sequence := func(start, end int) expr.Expression {
			var values []int
			for i := start; i < end; i++ {
				values = append(values, i)
			}
			return expr.Literal(values)
		}
		options := datepicker.TimeOptions{DisabledTime: datepicker.DisabledTime{Hours: sequence(4, 24), Minutes: sequence(30, 60), Seconds: sequence(55, 57)}}
		single := datepicker.New(datepicker.Props{DisabledDate: past, ShowTime: options, Format: "YYYY-MM-DD HH:mm:ss"})
		months := datepicker.New(datepicker.Props{Picker: datepicker.Month, DisabledDate: previousMonths})
		options.HideDisabledOptions = true
		return stack(
			single,
			months,
			datepicker.Range(datepicker.RangeProps{DisabledDate: past}),
			datepicker.Range(datepicker.RangeProps{DisabledDate: past, ShowTime: options}),
		).Render(ctx, w)
	})
}

// Demo: allow-empty
func AllowEmpty() templ.Component {
	return datepicker.Range(datepicker.RangeProps{Placeholder: option.Some([2]string{"Start Date", "Till Now"}), AllowEmpty: [2]bool{false, true}})
}

// Demo: select-in-range
func SelectInRange(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	limit := func(mode datepicker.PanelMode) (templ.Component, error) {
		name := "picker-limit-" + string(mode)
		disabled := func(_ context.Context, v date.Value, info datepicker.RangeDateInfo) (bool, error) {
			from, ok := info.From.Civil()
			if !ok {
				return false, nil
			}
			current, _ := v.Civil()
			origin := time.Date(from.Year, time.Month(from.Month), from.Day, 0, 0, 0, 0, time.UTC)
			lower, upper := origin.AddDate(0, 0, -6), origin.AddDate(0, 0, 6)
			if mode == datepicker.Month {
				lower, upper = origin.AddDate(0, -5, 0), origin.AddDate(0, 5, 0)
			}
			index := func(t time.Time) int {
				if info.Type == datepicker.Year {
					return t.Year()
				}
				if info.Type == datepicker.Month {
					return t.Year()*12 + int(t.Month())
				}
				return t.Year()*10000 + int(t.Month())*100 + t.Day()
			}
			value := index(time.Date(current.Year, time.Month(current.Month), current.Day, 0, 0, 0, 0, time.UTC))
			return value < index(lower) || value > index(upper), nil
		}
		renderer, err := datepicker.NewRangeRenderer(
			"/queries/"+name,
			datepicker.RangeProps{ID: name, Picker: mode},
			datepicker.RangeRendererConfig{Version: name + "@1", DisabledDate: disabled},
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(renderer.Path(), app.EventHandler(renderer))
		return renderer.Range(), nil
	}
	days, err := limit(datepicker.Date)
	if err != nil {
		return nil, err
	}
	months, err := limit(datepicker.Month)
	if err != nil {
		return nil, err
	}
	return stack(antgo.Text("7 days"), days, antgo.Text("6 months"), months), nil
}

// Demo: preset-ranges
func PresetRanges() templ.Component {
	presets := []datepicker.Preset{
		{Label: content.Text("Yesterday"), Value: datepicker.PresetDays(-1)},
		{Label: content.Text("Last Week"), Value: datepicker.PresetDays(-7)},
		{Label: content.Text("Last Month"), Value: datepicker.PresetDays(-30)},
	}
	var ranges []datepicker.RangePreset
	for _, days := range []int{7, 14, 30, 90} {
		ranges = append(
			ranges,
			datepicker.RangePreset{
				Label: content.Text(fmt.Sprintf("Last %d Days", days)),
				Value: [2]any{datepicker.PresetDays(-days), datepicker.PresetDays(0)},
			},
		)
	}
	return stack(
		datepicker.New(datepicker.Props{Presets: presets}),
		datepicker.Range(datepicker.RangeProps{Presets: ranges}),
		datepicker.Range(datepicker.RangeProps{Presets: ranges, ShowTime: true, Format: "YYYY/MM/DD HH:mm:ss"}),
	)
}

// Demo: extra-footer
func ExtraFooter() templ.Component {
	footer := content.Text("extra footer")
	return stack(
		datepicker.New(datepicker.Props{ExtraFooter: footer}),
		datepicker.New(datepicker.Props{ShowTime: true, ExtraFooter: footer}),
		datepicker.Range(datepicker.RangeProps{ExtraFooter: footer}),
		datepicker.Range(datepicker.RangeProps{ShowTime: true, ExtraFooter: footer}),
		datepicker.New(datepicker.Props{Picker: datepicker.Month, ExtraFooter: footer}),
	)
}

// Demo: size
func Size() templ.Component {
	selected := state.New("showcase-date-picker-size", "medium")
	var options []radio.GroupOption[string]
	for _, label := range []string{"large", "medium", "small"} {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	action := state.Update(selected, expr.Get(expr.Values(), expr.Literal("value")))
	controls := radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, Options: options, DefaultValue: option.Some(new("medium")), OnChange: event.Do[radio.GroupChange[string]](action)})
	return column(controls, stack(
		datepicker.New(datepicker.Props{BindSize: state.Bind(selected)}),
		datepicker.New(datepicker.Props{BindSize: state.Bind(selected), Picker: datepicker.Month}),
		datepicker.Range(datepicker.RangeProps{BindSize: state.Bind(selected)}),
		datepicker.New(datepicker.Props{BindSize: state.Bind(selected), Picker: datepicker.Week}),
	))
}

// Demo: cell-render
func CellRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cell := func(_ context.Context, v date.Value, info datepicker.CellInfo) (content.Node, error) {
		civil, ok := v.Civil()
		if !ok || info.Type != datepicker.Date || civil.Day != 1 {
			return content.View(info.Origin()), nil
		}
		return content.View(element.New(
			"div",
			element.Props{Style: semantic.Style{"border": "1px solid #1677ff", "border-radius": "50%"}},
			info.Origin(),
		)), nil
	}
	single, err := datepicker.NewRenderer(
		"/queries/date-cell",
		datepicker.Props{ID: "date-cell"},
		datepicker.RendererConfig{Version: "first@1", CellRender: cell},
	)
	if err != nil {
		return nil, err
	}
	pair, err := datepicker.NewRangeRenderer(
		"/queries/range-cell",
		datepicker.RangeProps{ID: "range-cell"},
		datepicker.RangeRendererConfig{Version: "first@1", CellRender: cell},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(single.Path(), app.EventHandler(single))
	mux.Handle(pair.Path(), app.EventHandler(pair))
	return stack(single.DatePicker(), pair.Range()), nil
}

// Demo: components
func Components(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	panel := func(attrs templ.Attributes, child templ.Component) templ.Component {
		return element.HTML("section")(
			attrs,
			column(
				element.New("strong", element.Props{Style: semantic.Style{"padding": "8px 12px"}}, antgo.Text("The BEST Picker Panel")),
				child,
			),
		)
	}
	p := datepicker.Props{
		ID:         "custom-date-panel",
		Components: datepicker.Components{Panels: map[datepicker.PanelMode]element.Renderer{datepicker.Date: panel}},
	}
	renderer, err := datepicker.NewRenderer("/queries/custom-date-panel", p, datepicker.RendererConfig{Version: "panel@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return renderer.DatePicker(), nil
}

// Demo: external-panel
func ExternalPanel() templ.Component {
	selected := state.New("custom-day", relative(0))
	period := state.New("custom-period", &datepicker.RangeValue{relative(0), relative(1)})
	pick := func(label string, action event.Action) templ.Component {
		return button.New(button.Props{OnClick: event.Do[button.Click](action)}, antgo.Text(label))
	}
	span := func(days int) templ.Component {
		return pick(fmt.Sprintf("%d days", days), state.Set(period, &datepicker.RangeValue{relative(0), relative(days)}))
	}
	return column(
		antgo.Text("DatePicker"),
		row(
			pick("Today", state.Set(selected, relative(0))),
			pick("Tomorrow", state.Set(selected, relative(1))),
			datepicker.New(datepicker.Props{Bind: state.Bind(selected), ValueKind: date.KindDateOnly}),
		),
		antgo.Text("RangePicker"),
		row(
			span(7),
			span(30),
			datepicker.Range(datepicker.RangeProps{Bind: state.Bind(period), ValueKind: date.KindDateOnly}),
		),
	)
}

// Demo: buddhist-era
func BuddhistEra() templ.Component {
	today := relative(0)
	v, _ := today.Civil()
	single := state.New("buddhist-day", fmt.Sprintf("%04d-%02d-%02d", v.Year+543, v.Month, v.Day))
	pair := state.New("buddhist-period", "")
	format := func(value expr.Expression) expr.Expression {
		civil := expr.Get(value, expr.Literal("civil"))
		part := func(key string) expr.Expression { return expr.Get(civil, expr.Literal(key)) }
		two := func(key string) expr.Expression {
			return expr.Call("slice", expr.Call("concat", expr.Literal("0"), expr.String(part(key))), expr.Literal(-2))
		}
		year := expr.String(expr.Call("add", part("year"), expr.Literal(543)))
		year = expr.If(expr.Call("less", expr.Call("length", year), expr.Literal(4)), expr.Call("concat", expr.Literal("0"), year), year)
		text := expr.Call("concat", year, expr.Literal("-"), two("month"), expr.Literal("-"), two("day"))
		return expr.If(expr.Call("and", value, civil), text, expr.Literal(""))
	}
	value := expr.Get(expr.Values(), expr.Literal("value"))
	period := expr.Call("concat", format(expr.Get(value, expr.Literal(0))), expr.Literal(" ~ "), format(expr.Get(value, expr.Literal(1))))
	return column(antgo.Text("Buddhist Era"),
		row(datepicker.New(datepicker.Props{DefaultValue: today, OnChange: event.Do[datepicker.Change](state.Update(single, format(value)))}), antgo.TextBind(state.Bind(single))),
		row(datepicker.Range(datepicker.RangeProps{OnChange: event.Do[datepicker.RangeChange](state.Update(pair, expr.If(value, period, expr.Literal(""))))}), antgo.TextBind(state.Bind(pair))))
}

// Demo: status
func Status() templ.Component {
	return stack(
		datepicker.New(datepicker.Props{Status: "error"}),
		datepicker.New(datepicker.Props{Status: "warning"}),
		datepicker.Range(datepicker.RangeProps{Status: "error"}),
		datepicker.Range(datepicker.RangeProps{Status: "warning"}),
	)
}

// Demo: variant
func Variant() templ.Component {
	pair := func(name string) templ.Component {
		v := config.Variant(strings.ToLower(name))
		return row(
			datepicker.New(datepicker.Props{Placeholder: name, Variant: v}),
			datepicker.Range(datepicker.RangeProps{Placeholder: option.Some([2]string{name + " Start", name + " End"}), Variant: v}),
		)
	}
	return column(pair("Outlined"), pair("Filled"), pair("Borderless"), pair("Underlined"))
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(datepicker.Props).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#722ed1", "background-color": "rgba(250,250,250,0.5)"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		datepicker.New(datepicker.Props{
			Placeholder: "Object",
			Style:       width("200px"),
			Styles:      semantic.Styles{"root": {"border": "1px solid #1677ff", "border-radius": "8px"}},
		}),
		datepicker.New(datepicker.Props{Placeholder: "Function", Size: config.Large, Style: width("200px"), ResolveSemantic: resolve}),
	)
}

// Demo: placement
func Placement() templ.Component {
	selected := state.New("showcase-date-picker-placement", "topLeft")
	var options []radio.GroupOption[string]
	for _, label := range []string{"topLeft", "topRight", "bottomLeft", "bottomRight"} {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	action := state.Update(selected, expr.Get(expr.Values(), expr.Literal("value")))
	controls := radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, Options: options, DefaultValue: option.Some(new("topLeft")), OnChange: event.Do[radio.GroupChange[string]](action)})
	return column(controls, stack(datepicker.New(datepicker.Props{BindPlacement: state.Bind(selected)}), datepicker.Range(datepicker.RangeProps{BindPlacement: state.Bind(selected)})))
}

// Demo: suffix
func Suffix() templ.Component {
	return stack(
		datepicker.New(datepicker.Props{Suffix: content.View(smileIcon())}),
		datepicker.New(datepicker.Props{Prefix: content.View(smileIcon())}),
		datepicker.Range(datepicker.RangeProps{Prefix: content.View(smileIcon())}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func choose(mux *http.ServeMux, app *antgo.App, name, current string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "showcase-date-picker-" + name
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]]("/actions/"+id, func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
		if e.Value == nil || !slices.Contains(labels, *e.Value) {
			return event.Result{}, errors.New("invalid option")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return column(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			Options:      options,
			DefaultValue: option.Some(&current),
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(current)),
	), nil
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
