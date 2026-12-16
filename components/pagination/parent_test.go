package pagination

import (
	"bytes"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"html"
	"strings"
	"testing"
)

func TestPaginationParentWireKeepsDeclaredDefaults(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name              string
		current, pageSize option.Value[float64]
		currentKind       string
		currentNumber     string
		sizeKind          string
		sizeNumber        string
	}{
		{"explicit defaults", option.Some(2.0), option.Some(7.0), "number", "2", "number", "7"},
		{"null defaults", option.Null[float64](), option.Null[float64](), "null", "", "null", ""},
		{"omitted defaults", option.Value[float64]{}, option.Value[float64]{}, "number", "1", "number", "10"},
		{"zero defaults", option.Some(0.0), option.Some(0.0), "number", "0", "number", "0"},
	} {
		t.Run(test.name, func(t *testing.T) {
			page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(Props{
				ID: "pagination-parent-defaults", Current: option.Some(5.0), DefaultCurrent: test.current,
				PageSize: option.Some(20.0), DefaultPageSize: test.pageSize, Total: 150, ShowSizeChanger: false,
			}))
			if err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			if err := page.Body().Render(t.Context(), &out); err != nil {
				t.Fatal(err)
			}
			const attribute = `data-antgo-props="`
			start := strings.Index(out.String(), attribute)
			if start < 0 {
				t.Fatal("missing actual Pagination source config")
			}
			text := out.String()[start+len(attribute):]
			end := strings.IndexByte(text, '"')
			if end < 0 {
				t.Fatal("unterminated Pagination source config")
			}
			wire, err := protocol.Decode[protocol.PaginationConfig]("PaginationConfig", []byte(html.UnescapeString(text[:end])))
			if err != nil {
				t.Fatal(err)
			}
			check := func(name string, value protocol.ComputedValue, kind, number string) {
				t.Helper()
				if value.Kind != kind || (kind == "number" && (value.Number == nil || *value.Number != number)) || (kind == "null" && value.Number != nil) {
					t.Fatalf("%s lost its independent declared value: %#v", name, value)
				}
			}
			check("current", wire.Current, "number", "5")
			check("pageSize", wire.PageSize, "number", "20")
			check("defaultCurrent", wire.DefaultCurrent, test.currentKind, test.currentNumber)
			check("defaultPageSize", wire.DefaultPageSize, test.sizeKind, test.sizeNumber)
			if !wire.Controlled || !wire.PageSizeControlled {
				t.Fatal("preserving defaults changed the explicit current/pageSize presence")
			}
		})
	}
}
