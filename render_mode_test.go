package antgo_test

import (
	"fmt"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/calendar"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/list"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/components/watermark"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
)

func TestRenderModeInheritance(t *testing.T) {
	app, err := antgo.New(antgo.Options{RenderMode: antgo.Server})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name                            string
		page, provider, component, want antgo.RenderMode
	}{
		{"app", "", "", "", antgo.Server},
		{"page", antgo.Browser, "", "", antgo.Browser},
		{"provider", antgo.Browser, antgo.Server, "", antgo.Server},
		{"auto resets app", "", antgo.Auto, "", antgo.Browser},
		{"component", antgo.Server, antgo.Browser, antgo.Server, antgo.Server},
		{"auto resets provider", "", antgo.Server, antgo.Auto, antgo.Browser},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body := config.Provider(config.Props{RenderMode: tc.provider}, slider.New(slider.Props[float64]{ID: "price", RenderMode: tc.component}))
			doc := html(t, app.Document(antgo.PageProps{Config: config.Props{RenderMode: tc.page}}, body))
			if !strings.Contains(doc, `data-antgo-render-mode="`+string(tc.want)+`"`) || strings.Contains(doc, `data-antgo-slider-handle=`) != (tc.want == antgo.Server) {
				t.Fatalf("expected %s slider", tc.want)
			}
		})
	}
}

type modeRow struct {
	Key string `json:"key"`
}

func modeTable(n int, mode antgo.RenderMode) table.Props[modeRow] {
	rows := make([]modeRow, n)
	for i := range rows {
		rows[i].Key = fmt.Sprintf("row-%d", i)
	}
	return table.Props[modeRow]{ID: "orders", RenderMode: mode, DataSource: rows, Columns: []table.Column[modeRow]{{Key: "key", DataIndex: "key", Title: content.Text("订单")}}}
}

func TestRenderModeFirstView(t *testing.T) {
	app := newApp(t)
	blue, err := colorpicker.Parse("#1677ff")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name        string
		view        templ.Component
		token       string
		autoBrowser bool
	}{
		{"small", table.New(modeTable(99, "")), `data-antgo-table-row=`, false},
		{"large", table.New(modeTable(100, "")), `data-antgo-table-row=`, true},
		{"calendar", calendar.New(calendar.Props{ID: "calendar"}), `data-antgo-calendar-cell=`, true},
		{"date", datepicker.New(datepicker.Props{ID: "date"}), `data-antgo-datepicker-cell=`, true},
		{"range", datepicker.Range(datepicker.RangeProps{ID: "period"}), `data-antgo-datepicker-cell=`, true},
		{"color", colorpicker.New(colorpicker.Props{ID: "color", ShowText: true, DefaultValue: option.Some(blue)}), `>#1677FF<`, true},
		{"select", selectbox.New(selectbox.Props[string]{ID: "city", DefaultValue: option.Some("bj"),
			Options: []selectbox.Option{{Value: "bj", Label: content.Text("Beijing")}}}), `>Beijing<`, false},
		{"cascader", cascader.New(cascader.Props[string]{ID: "path", DefaultValue: option.Some([]string{"bj"}),
			Options: []cascader.Option{{Value: "bj", Label: content.Text("Beijing")}}}), `>Beijing<`, true},
		{"tree", tree.New(tree.Props[string]{ID: "tree", TreeData: []tree.Node{{Key: "x", Title: content.Text("x")}}, Height: option.Some(160.)}), `data-antgo-tree-node=`, true},
		{"list", list.New(list.Props[string]{ID: "text", DataSource: []string{"<one>", "two"}}), `&lt;one&gt;`, true},
		{"watermark", watermark.New(watermark.Props{ID: "mark", Content: "Example"}), `data-antgo-watermark-preview`, true},
		{"qr", qrcode.New(qrcode.Props{ID: "qr", Value: "Example"}), `data-antgo-qrcode-code="svg"`, true},
		{"modal", modal.New(modal.Props{ID: "notice", Open: option.Some(true)}, antgo.Text("Modal body")), `data-antgo-initial-overlay="notice"`, true},
		{"drawer", drawer.New(drawer.Props{ID: "details", Open: option.Some(true)}, antgo.Text("Drawer body")), `data-antgo-initial-overlay="details"`, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, m := range []antgo.RenderMode{antgo.Auto, antgo.Server, antgo.Browser} {
				doc := html(t, app.Document(antgo.PageProps{Config: config.Props{RenderMode: m}}, tc.view))
				want := m == antgo.Server || m == antgo.Auto && !tc.autoBrowser
				if strings.Contains(doc, tc.token) != want {
					t.Errorf("mode %q: expected presence of %q to be %t", m, tc.token, want)
				}
			}
		})
	}
}

func TestRenderModeRejectsIncompatibleOverrides(t *testing.T) {
	if _, err := antgo.New(antgo.Options{RenderMode: "invalid"}); err == nil {
		t.Fatal("accepted invalid default")
	}
	app := newApp(t)
	data := modeTable(100, antgo.Browser)
	data.RowSelection = table.Selection[string]{}
	for _, view := range []templ.Component{
		table.New(data),
		config.Provider(config.Props{RenderMode: "invalid"}, antgo.Text("x")),
		qrcode.New(qrcode.Props{Value: "abc", Type: qrcode.Canvas, RenderMode: antgo.Server}),
		slider.New(slider.Props[float64]{RenderMode: "invalid"}),
	} {
		if _, err := app.Prepare(t.Context(), antgo.PageProps{}, view); err == nil || !strings.Contains(err.Error(), "RenderMode") {
			t.Errorf("expected RenderMode error, got %v", err)
		}
	}
	data.RenderMode = ""
	body := config.Provider(config.Props{RenderMode: antgo.Browser}, table.New(data))
	if !strings.Contains(html(t, app.Document(antgo.PageProps{}, body)), `data-antgo-table-row=`) {
		t.Fatal("inherited preference lost Go row controls")
	}
}
