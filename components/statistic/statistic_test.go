package statistic

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
	"time"
)

func prepareStatistic(t *testing.T, component templ.Component) (string, string, protocol.StatisticConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", "", protocol.StatisticConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", "", protocol.StatisticConfig{}, err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		return "", "", protocol.StatisticConfig{}, err
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		return "", "", protocol.StatisticConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="statistic"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Statistic wire")
	}
	wire, err := protocol.Decode[protocol.StatisticConfig]("StatisticConfig", []byte(html.UnescapeString(match[1])))
	return body.String(), head.String(), wire, err
}

func TestSSRZeroSlotsAndPreciseFormatting(t *testing.T) {
	body, _, _, err := prepareStatistic(t, New(Props{ID: "zero", Value: -112893.12345, Precision: option.Some(2.0), Title: content.Number(0), Prefix: content.Number(0), Suffix: content.Number(0)}))
	if err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{"ant-statistic-title", "ant-statistic-content-prefix", "ant-statistic-content-suffix", ">-112,893</span>", ">.12</span>"} {
		if !strings.Contains(body, text) {
			t.Fatalf("missing %q", text)
		}
	}
}

func TestFormatterAndValueRenderRespectLoadingAndLazyOrigin(t *testing.T) {
	for _, loading := range []bool{false, true} {
		t.Run(map[bool]string{false: "visible", true: "loading"}[loading], func(t *testing.T) {
			formatted, wrapped, rendered := 0, 0, 0
			p := Props{Loading: loading, Value: 8, Formatter: Formatter(func(v any) content.Node {
				formatted++
				if v != float64(8) {
					t.Fatalf("value=%#v", v)
				}
				return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
					rendered++
					_, err := io.WriteString(w, "actual-value")
					return err
				}))
			}), ValueRender: func(origin content.Node) content.Node { wrapped++; return origin }}
			body, _, _, err := prepareStatistic(t, New(p))
			if err != nil {
				t.Fatal(err)
			}
			want := 1
			if loading {
				want = 0
			}
			if formatted != want || rendered != want || wrapped != 1 {
				t.Fatalf("formatter=%d content=%d valueRender=%d", formatted, rendered, wrapped)
			}
			if strings.Contains(body, "actual-value") == loading {
				t.Fatal("loading content ownership")
			}
		})
	}
	calls := 0
	_, _, _, err := prepareStatistic(t, New(Props{Formatter: Formatter(func(any) content.Node { calls++; return content.Text("unused") }), ValueRender: func(content.Node) content.Node { return content.Text("replacement") }}))
	if err != nil || calls != 0 {
		t.Fatal(err, calls)
	}
	failure := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return io.ErrUnexpectedEOF }))
	_, _, _, err = prepareStatistic(t, New(Props{Formatter: Formatter(func(any) content.Node { return failure })}))
	if !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatal(err)
	}
}

func TestConstructorSnapshotsAndSemanticPrecedence(t *testing.T) {
	p := Props{ID: "semantic", ValueStyle: semantic.Style{"color": "red"}, Styles: semantic.Styles{"content": {"color": "green"}}, Style: semantic.Style{"padding": "3px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		merged := info.Props.(Props)
		if merged.Value != float64(0) || merged.DecimalSeparator.Or("") != "." || merged.GroupSeparator.Or("") != "," {
			t.Fatal("missing merged native defaults")
		}
		return semantic.Slots{Styles: semantic.Styles{"content": {"color": "blue"}}}
	}}
	component := New(p)
	p.Styles["content"]["color"] = "pink"
	p.Style["padding"] = "90px"
	body, head, wire, err := prepareStatistic(t, config.Provider(config.Props{Statistic: &semantic.Config{Styles: semantic.Styles{"content": {"color": "purple"}}}}, component))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(head, "blue") || !strings.Contains(head, "3px") || strings.Contains(head, "90px") || strings.Contains(body, ` style=`) {
		t.Fatal("semantic ownership or frozen styles")
	}
	if len(wire.Warnings) != 1 || len(wire.Semantics) != 1 {
		t.Fatal(wire.Warnings)
	}
}

func TestTimerSSRPreservesDateValueAndReplacesUserFormatters(t *testing.T) {
	calls := 0
	date := time.Date(2026, time.November, 6, 8, 40, 0, 0, time.UTC)
	body, _, wire, err := prepareStatistic(t, Timer(TimerProps{Props: Props{ID: "clock", Value: date, Formatter: Formatter(func(any) content.Node { calls++; return content.Text("wrong") }), ValueRender: func(content.Node) content.Node { calls++; return content.Text("wrong") }}, Type: CountDown}))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 0 || !strings.Contains(body, `>-</span>`) || wire.Timer == nil || wire.Timer.Value.Number == nil || *wire.Timer.Value.Number != "1793954400000" || wire.Timer.Format != "HH:mm:ss" {
		t.Fatal(calls, wire.Timer)
	}
	_, _, wire, err = prepareStatistic(t, Timer(TimerProps{Type: CountDown}))
	if err != nil || wire.Timer.Value.Kind != "undefined" {
		t.Fatal(err, wire.Timer)
	}
	endpoint, err := event.NewEndpoint[value.Value]("/events/statistic-test", func(context.Context, value.Value) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	_, _, wire, err = prepareStatistic(t, Countdown(CountdownProps{OnChangeValue: endpoint.Binding()}))
	if err != nil || wire.Timer.ChangeCodec.Kind != "value" || len(wire.Warnings) != 1 {
		t.Fatal(err, wire.Timer)
	}
}

func TestScalarPreservesNonfiniteValuesAndRejectsNonScalars(t *testing.T) {
	for _, input := range []any{math.NaN(), math.Inf(1), math.Copysign(0, -1)} {
		_, wire, err := scalar(input)
		if err != nil || wire.Kind != "number" || wire.Number == nil {
			t.Fatal(err, wire)
		}
		raw, err := json.Marshal(wire)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = protocol.Decode[protocol.ComputedValue]("ComputedValue", raw); err != nil {
			t.Fatal(err)
		}
	}
	for _, input := range []any{true, []int{1}, map[string]int{"x": 1}, time.Date(300000, time.January, 1, 0, 0, 0, 0, time.UTC)} {
		if _, _, err := scalar(input); err == nil {
			t.Fatalf("invalid value accepted: %T", input)
		}
	}
}
