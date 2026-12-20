package datepicker

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestPickerModesUseNativeFormatsPlaceholdersAndValueDomain(t *testing.T) {
	now := day(t, 2026, 10, 26)
	zh, err := locale.Load("zh_CN")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		picker                    PanelMode
		format, text, placeholder string
	}{
		{Month, "YYYY-MM", "2026-10", "请选择月份"},
		{Quarter, "YYYY-[Q]Q", "2026-Q4", "请选择季度"},
		{Year, "YYYY", "2026", "请选择年份"},
		{Week, "gggg-wo", "2026-44周", "请选择周"},
	} {
		t.Run(string(tc.picker), func(t *testing.T) {
			body, c, err := direct(t, Props{ID: "picker-mode", Now: now, Picker: tc.picker, Locale: zh, Bind: state.Bind(state.New("picker-mode-value", now)), ShowTime: true})
			if err != nil {
				t.Fatal(err)
			}
			if c.Picker != string(tc.picker) || c.Mode == nil || *c.Mode != string(tc.picker) || len(c.Formats) != 1 || c.Formats[0] != tc.format || c.Placeholder != tc.placeholder {
				t.Fatalf("picker/default panel/format/placeholder diverged: %+v", c)
			}
			if !c.Controlled || c.Binding == nil || c.Value == nil || c.Value.Kind != "date-only" || c.ValueKind != "date-only" || c.ShowTime != nil || c.NeedConfirm || c.ShowNow != nil {
				t.Fatalf("non-date picker changed its binding or datetime policy: %+v", c)
			}
			if !strings.Contains(body, `value="`+tc.text+`"`) || !strings.Contains(body, `placeholder="`+tc.placeholder+`"`) || strings.Contains(body, `data-antgo-part="datepicker-now"`) {
				t.Fatal("native formatted input/default footer was not preserved")
			}
		})
	}
	_, c, err := direct(t, Props{ID: "picker-layer", Now: now, Picker: Month, BindMode: state.Bind(state.New("picker-layer-mode", Year)), Value: date.Null(), Placeholder: "报告月份", ShowNow: option.Some(false)})
	if err != nil {
		t.Fatal(err)
	}
	if c.Picker != "month" || c.Mode == nil || *c.Mode != "year" || c.ModeBinding == nil || !c.ModeControlled || c.Value == nil || c.Value.Kind != "null" || c.Placeholder != "报告月份" || c.ShowNow == nil || *c.ShowNow {
		t.Fatal("final picker, panel mode, explicit empty value or overrides were conflated")
	}
	for _, invalid := range []PanelMode{Decade, Time, "unknown"} {
		if _, _, err := direct(t, Props{ID: "invalid-picker", Now: now, Picker: invalid}); err == nil {
			t.Fatalf("unsupported final picker %q accepted", invalid)
		}
	}
	if _, _, err := directMultiple(t, MultipleProps{ID: "multiple-mode", Now: now, Picker: Decade}); err == nil {
		t.Fatal("a temporary panel mode was accepted as the final multiple picker")
	}
}

func TestPickerWeekSSRUsesOriginalRowsAndNonceHeaderStyle(t *testing.T) {
	now := day(t, 2026, 10, 26)
	zh, err := locale.Load("zh_CN")
	if err != nil {
		t.Fatal(err)
	}
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err := New(Props{RenderMode: rendering.Server, ID: "fiscal-week", PrefixCls: "fiscal", Picker: Week, Now: now, Value: now, Locale: zh}).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	html := body.String()
	if !strings.Contains(html, `class="fiscal-week-panel"`) || strings.Count(html, `class="fiscal-cell fiscal-cell-week" data-antgo-datepicker-cell="week:`) != 6 || strings.Count(html, `fiscal-week-panel-row-selected`) != 1 || strings.Contains(html, `fiscal-cell-selected`) {
		t.Fatalf("week panel/prefix column/row selection differs: panel=%t, weeks=%d, selectedRows=%d, selectedCells=%t", strings.Contains(html, `class="fiscal-week-panel"`), strings.Count(html, `class="fiscal-cell fiscal-cell-week" data-antgo-datepicker-cell="week:`), strings.Count(html, `fiscal-week-panel-row-selected`), strings.Contains(html, `fiscal-cell-selected`))
	}
	if strings.Count(html, `data-antgo-datepicker-header-label=`) != 1 || strings.Contains(html, ` style=`) {
		t.Fatal("week heading gained inline styles or lost the original hidden label")
	}
	styles := string(scope.StyleElements("week-nonce"))
	if !strings.Contains(styles, `nonce="week-nonce"`) || !strings.Contains(styles, `data-antgo-datepicker-header-label=`) || !strings.Contains(styles, `position:absolute`) || !strings.Contains(styles, `opacity:0`) || !strings.Contains(styles, `overflow:hidden`) {
		t.Fatal("original week heading declarations did not enter the nonce stylesheet")
	}
}

func TestPickerModesRendererAndFiniteCellsUseActualPanelMode(t *testing.T) {
	now := day(t, 2026, 10, 26)
	for _, tc := range []struct {
		picker PanelMode
		cells  int
	}{{Month, 12}, {Quarter, 4}, {Year, 12}, {Week, 42}} {
		t.Run(string(tc.picker), func(t *testing.T) {
			calls, renders, probes := 0, 0, 0
			r, err := NewRenderer("/picker-modes/"+string(tc.picker), Props{ID: "picker-render-mode", Picker: tc.picker, Now: now, Value: now}, RendererConfig{
				Version: "v1",
				DisabledDate: func(_ context.Context, _ date.Value, mode PanelMode) (bool, error) {
					probes++
					if mode != tc.picker {
						return false, fmt.Errorf("disabled-date mode=%s, want %s", mode, tc.picker)
					}
					return false, nil
				},
				CellRender: func(ctx context.Context, _ date.Value, info CellInfo) (content.Node, error) {
					calls++
					role := ContentRole(ctx)
					if info.Type != tc.picker || role.Type != string(tc.picker) || role.Part != "cell" || role.SubType != "" {
						return content.Node{}, fmt.Errorf("unexpected cell mode/role: %s %+v", info.Type, role)
					}
					return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						renders++
						if current := ContentRole(ctx); current != role {
							return fmt.Errorf("render-time role changed: %+v", current)
						}
						return info.Origin().Render(ctx, w)
					})), nil
				},
			})
			if err != nil {
				t.Fatal(err)
			}
			// HTTP Renderer 重放使用请求给出的真实面板游标和模式。
			r.source.request = &rendererRequest{Version: "v1", Value: now, PickerValue: day(t, 2027, 1, 4), Mode: tc.picker, Now: now}
			_, c, err := direct(t, r.props)
			if err != nil {
				t.Fatal(err)
			}
			if calls != tc.cells || renders != tc.cells || probes == 0 || len(c.Cells) != tc.cells || c.Renderer == nil || len(c.DisabledDates) == 0 || c.PickerValue.Civil.Year != 2027 {
				t.Fatalf("renderer cells=%d/renders=%d/probes=%d, want %d", calls, renders, probes, tc.cells)
			}
			for _, cell := range c.Cells {
				if cell.Mode != string(tc.picker) || !strings.HasPrefix(cell.Key, string(tc.picker)+":") {
					t.Fatal("Go source key was reduced to date mode", cell)
				}
			}
			_, finite, err := direct(t, Props{ID: "picker-finite-mode", Picker: tc.picker, Now: now, Cells: []Cell{{Value: now, Content: content.Text("本期")}, {Value: now, Mode: Date, Content: content.Text("指定日期面板")}}})
			if err != nil {
				t.Fatal(err)
			}
			if len(finite.Cells) != 2 || finite.Cells[0].Mode != string(tc.picker) || finite.Cells[1].Mode != "date" || finite.Cells[0].Key == finite.Cells[1].Key {
				t.Fatal("finite cells conflated omitted and explicit date modes", finite.Cells)
			}
		})
	}
}
