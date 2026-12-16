package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	parsehtml "golang.org/x/net/html"
)

func TestPeriodRangeSSRRetainsAtomicBindingAndNativeDefaults(t *testing.T) {
	now := day(t, 2026, 10, 26)
	pair := RangeValue{now, day(t, 2027, 2, 1)}
	zh, err := locale.Load("zh_CN")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		picker      PanelMode
		format      string
		placeholder [2]string
	}{
		{Month, "YYYY-MM", [2]string{"开始月份", "结束月份"}},
		{Quarter, "YYYY-[Q]Q", [2]string{"开始季度", "结束季度"}},
		{Year, "YYYY", [2]string{"开始年份", "结束年份"}},
		{Week, "gggg-wo", [2]string{"开始周", "结束周"}},
	} {
		t.Run(string(tc.picker), func(t *testing.T) {
			body, c, err := directComponent(t, Range(RangeProps{ID: "period-range", Picker: tc.picker, Locale: zh, Now: now, Bind: state.Bind(state.New("period-range-model", &pair)), ShowTime: RangeTimeOptions{DefaultOpenValue: pair}, Cells: []Cell{{Value: now, Content: content.Text("本期")}}}))
			if err != nil {
				t.Fatal(err)
			}
			if c.Picker != string(tc.picker) || len(c.RangeModes) != 2 || c.RangeModes[0] != string(tc.picker) || c.RangeModes[1] != string(tc.picker) || len(c.Formats) != 1 || c.Formats[0] != tc.format {
				t.Fatal("range picker/default panel/format diverged", c.Picker, c.RangeModes, c.Formats)
			}
			if !c.Controlled || c.Binding == nil || !bytes.Equal(c.RangeValues, mustJSON(t, &pair)) || c.ValueKind != "date-only" || c.ShowTime != nil || len(c.RangeDefaultOpenValues) != 0 || c.NeedConfirm {
				t.Fatal("period selection changed atomic values or adopted a datetime policy")
			}
			if len(c.RangePlaceholders) != 2 || c.RangePlaceholders[0] != tc.placeholder[0] || c.RangePlaceholders[1] != tc.placeholder[1] || strings.Count(body, `data-antgo-datepicker-panel-index=`) != 2 || strings.Count(body, `data-antgo-datepicker-range-input=`) != 2 {
				t.Fatal("original range placeholder or two-panel structure was lost", c.RangePlaceholders)
			}
			if len(c.Cells) != 2 || c.Cells[0].Mode != string(tc.picker) || c.Cells[1].Mode != string(tc.picker) || !strings.HasPrefix(c.Cells[0].Key, "left:"+string(tc.picker)+":") || !strings.HasPrefix(c.Cells[1].Key, "right:"+string(tc.picker)+":") {
				t.Fatal("finite range sources did not follow the final picker", c.Cells)
			}
		})
	}
	_, c, err := directComponent(t, Range(RangeProps{ID: "period-range-layer", Picker: Month, Now: now, Value: option.Null[*RangeValue](), BindMode: state.Bind(state.New("period-modes", [2]PanelMode{Year, Month})), Placeholder: option.Some([2]string{"", "终期"})}))
	if err != nil {
		t.Fatal(err)
	}
	if c.Picker != "month" || c.RangeModes[0] != "year" || c.RangeModes[1] != "month" || c.ModeBinding == nil || !c.ModeControlled || string(c.RangeValues) != "null" || c.RangePlaceholders[0] != "" || c.RangePlaceholders[1] != "终期" {
		t.Fatal("temporary panel pair or explicit empty placeholder was conflated with picker defaults")
	}
}

func TestPeriodMultipleSSRPreservesOriginalDatesAndDuplicates(t *testing.T) {
	now := day(t, 2026, 10, 26)
	values := []date.Value{now, day(t, 2026, 10, 27), now}
	zh, err := locale.Load("zh_CN")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		picker PanelMode
		format string
	}{{Month, "YYYY-MM"}, {Quarter, "YYYY-[Q]Q"}, {Year, "YYYY"}, {Week, "gggg-wo"}} {
		t.Run(string(tc.picker), func(t *testing.T) {
			body, c, err := directMultiple(t, MultipleProps{ID: "period-multiple", Picker: tc.picker, Locale: zh, Now: now, Bind: state.Bind(state.New("period-multiple-model", values)), Cells: []Cell{{Value: now, Content: content.Text("周期")}}})
			if err != nil {
				t.Fatal(err)
			}
			live := strings.Split(body, `<template data-antgo-datepicker-sources=`)[0]
			if c.Picker != string(tc.picker) || c.Mode == nil || *c.Mode != string(tc.picker) || len(c.Formats) != 1 || c.Formats[0] != tc.format || c.NeedConfirm || c.Multiple == nil || !*c.Multiple || c.Binding == nil || !c.Controlled {
				t.Fatal("multiple picker/default mode/format/binding changed")
			}
			if !bytes.Equal(c.Values, mustJSON(t, values)) || strings.Count(live, `class="ant-picker-selection-item-content"`) != len(values) {
				t.Fatal("same-period or identical dates were normalized/deduplicated at the Go boundary", string(c.Values))
			}
			if len(c.Cells) != 1 || c.Cells[0].Mode != string(tc.picker) || !strings.HasPrefix(c.Cells[0].Key, string(tc.picker)+":") {
				t.Fatal("multiple finite cell lost the actual picker", c.Cells)
			}
		})
	}
}

func periodRendererResponse(t *testing.T, app *antgo.App, r *Renderer, data map[string]any) protocol.Response {
	t.Helper()
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	bindingRaw, err := r.source.binding.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingRaw)
	if err != nil {
		t.Fatal(err)
	}
	bank := r.source.bank
	envelope := protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page-period", Request: "request-1", Instance: r.props.ID + "-root", Event: "datepicker.render", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{bank: 1}, Data: mustJSON(t, data)}
	envelope.Context = &protocol.ThemeContext{Layouts: map[string]protocol.LayoutContext{bank: {}}, Registry: (*theme.Registry)(nil).Stamp(), Origin: "antgo-theme-root", Regions: map[string]string{bank: "antgo-theme-root"}, Revisions: map[string]int{"antgo-theme-root": 1}, Scopes: []protocol.ThemeDefinition{{Id: "antgo-theme-root", Spec: protocol.ThemeSpec{}}}}
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest("POST", r.Path(), bytes.NewReader(mustJSON(t, envelope)))
	request.Header.Set("Content-Type", "application/json")
	app.EventHandler(r).ServeHTTP(recorder, request)
	if recorder.Code != 200 {
		t.Fatalf("renderer HTTP %d: %s", recorder.Code, recorder.Body.String())
	}
	response, err := protocol.Decode[protocol.Response]("Response", recorder.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func periodFragmentConfig(t *testing.T, response protocol.Response) (string, protocol.DatePickerConfig) {
	t.Helper()
	if len(response.Fragments) != 1 {
		t.Fatal("renderer did not return one actual region fragment")
	}
	body := response.Fragments[0].Html
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing rendered picker descriptor")
	}
	var config protocol.DatePickerConfig
	if err := json.Unmarshal([]byte(html.UnescapeString(match[1])), &config); err != nil {
		t.Fatal(err)
	}
	return body, config
}

func periodPanelInputCount(t *testing.T, body, value string) int {
	t.Helper()
	root, err := parsehtml.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	var walk func(*parsehtml.Node, bool) int
	walk = func(node *parsehtml.Node, inPanel bool) int {
		count := 0
		for _, attr := range node.Attr {
			if node.Data == "template" && attr.Key == "data-antgo-datepicker-source" && attr.Val == "panel" {
				inPanel = true
			}
			if inPanel && node.Data == "input" && attr.Key == "value" && attr.Val == value {
				count++
			}
		}
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			count += walk(child, inPanel)
		}
		return count
	}
	return walk(root, false)
}

func TestPeriodRenderersReplayActualValuesModesAndGoContent(t *testing.T) {
	now := day(t, 2026, 10, 26)
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	t.Run("range-quarter", func(t *testing.T) {
		pair := RangeValue{day(t, 2027, 1, 4), day(t, 2027, 7, 5)}
		calls, rendered, probes, semantics := 0, 0, 0, 0
		p := RangeProps{ID: "period-range-render", Picker: Quarter, Now: now, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			props, ok := info.Props.(RangeProps)
			if !ok || props.Picker != Quarter {
				t.Fatalf("unexpected range semantic props %T", info.Props)
			}
			actual, _ := props.Value.Get()
			if actual == nil || !bytes.Equal(mustJSON(t, actual), mustJSON(t, &pair)) {
				t.Fatal("range semantic resolver saw stale values")
			}
			modes, _ := props.Mode.Get()
			if modes[0] != Quarter || modes[1] == "" {
				t.Fatal("range semantic resolver lost the inactive panel mode", modes)
			}
			semantics++
			return semantic.Slots{}
		}}
		r, err := NewRangeRenderer("/period-range-render", p, RangeRendererConfig{Version: "v1", DisabledDate: func(_ context.Context, _ date.Value, info RangeDateInfo) (bool, error) {
			if info.Type != Quarter {
				return false, fmt.Errorf("unexpected disabled-date mode %s", info.Type)
			}
			probes++
			return false, nil
		}, CellRender: func(ctx context.Context, _ date.Value, info CellInfo) (content.Node, error) {
			role := ContentRole(ctx)
			if info.Type != Quarter || role.Type != "quarter" || role.RangePart != "end" || role.Part != "cell" || (role.PanelIndex != 0 && role.PanelIndex != 1) {
				return content.Node{}, fmt.Errorf("unexpected range cell role %+v", role)
			}
			calls++
			return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				rendered++
				if err := info.Origin().Render(ctx, w); err != nil {
					return err
				}
				return input.New(input.Props{ID: fmt.Sprintf("period-quarter-%d-%s", role.PanelIndex, role.CellKey), DefaultValue: option.Some("季度备注")}).Render(ctx, w)
			})), nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		data := map[string]any{"version": "v1", "rangeValues": &pair, "rangePickerValues": &pair, "rangeModes": [2]PanelMode{Quarter, Quarter}, "activeIndex": 1, "renderContext": map[string]any{"triggeredFields": []any{map[string]any{"index": 0, "modified": true}}}, "valueKind": "date-only", "now": now}
		body, c := periodFragmentConfig(t, periodRendererResponse(t, app, r.inner, data))
		inputs := periodPanelInputCount(t, body, "季度备注")
		if calls != 8 || rendered != 8 || probes == 0 || semantics == 0 || len(c.Cells) != 8 || len(c.DisabledDates) == 0 || c.RangeModes[1] != "quarter" || !bytes.Equal(c.RangeValues, mustJSON(t, &pair)) || inputs != 8 {
			t.Fatalf("range Go replay cells=%d renders=%d probes=%d semantic=%d sources=%d disabled=%d modes=%v inputs=%d values=%s expected=%s", calls, rendered, probes, semantics, len(c.Cells), len(c.DisabledDates), c.RangeModes, inputs, c.RangeValues, mustJSON(t, &pair))
		}
	})
	t.Run("multiple-week", func(t *testing.T) {
		values := []date.Value{now, day(t, 2026, 10, 27), day(t, 2026, 11, 9)}
		cells, tags, probes, semantics := 0, 0, 0, 0
		p := MultipleProps{ID: "period-multiple-render", Picker: Week, Now: now, NeedConfirm: option.Some(true), DefaultValue: option.Some([]date.Value{}), ResolveSemantic: func(info semantic.Info) semantic.Slots {
			props, ok := info.Props.(MultipleProps)
			if !ok || props.Picker != Week {
				t.Fatalf("unexpected multiple semantic props %T", info.Props)
			}
			actual, _ := props.Value.Get()
			if !bytes.Equal(mustJSON(t, actual), mustJSON(t, values)) || props.Mode.Or("") == "" {
				t.Fatal("multiple semantic resolver saw stale values/mode")
			}
			semantics++
			return semantic.Slots{}
		}}
		r, err := NewMultipleRenderer("/period-multiple-render", p, MultipleRendererConfig{Version: "v1", DisabledDate: func(_ context.Context, _ date.Value, mode PanelMode) (bool, error) {
			if mode != Week {
				return false, fmt.Errorf("unexpected disabled-date mode %s", mode)
			}
			probes++
			return false, nil
		}, CellRender: func(ctx context.Context, _ date.Value, info CellInfo) (content.Node, error) {
			if info.Type != Week || ContentRole(ctx).Type != "week" {
				return content.Node{}, fmt.Errorf("multiple cell lost week mode")
			}
			cells++
			return content.View(info.Origin()), nil
		}, TagRender: func(ctx context.Context, info TagInfo) (content.Node, error) {
			if ContentRole(ctx).Part != "tag" || !bytes.Equal(mustJSON(t, info.Value), mustJSON(t, values[info.Index])) {
				return content.Node{}, fmt.Errorf("multiple tag lost its actual date")
			}
			tags++
			return content.View(info.Origin()), nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		data := map[string]any{"version": "v1", "values": values, "pickerValue": now, "mode": Week, "valueKind": "date-only", "now": now}
		_, c := periodFragmentConfig(t, periodRendererResponse(t, app, r.inner, data))
		if cells != 42 || tags != len(values) || probes == 0 || semantics == 0 || !c.NeedConfirm || !bytes.Equal(c.Values, mustJSON(t, values)) || len(c.Cells) != 42 || len(c.Tags) != len(values) || len(c.DisabledDates) == 0 {
			t.Fatalf("multiple Go replay cells=%d tags=%d probes=%d semantic=%d", cells, tags, probes, semantics)
		}
	})
}
