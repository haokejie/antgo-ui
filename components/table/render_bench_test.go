package table

import (
	"io"
	"strconv"
	"testing"

	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/theme"
)

// Rebuild the declaration for every render. Unlike the reusable tools/perf
// fixture, this also accounts for the cost of a freshly queried data set.
func BenchmarkFreshTable(b *testing.B) {
	type row struct {
		Key  string `json:"key"`
		Name string `json:"name"`
		Team int    `json:"team"`
	}
	props := Props[row]{ID: "new-data", Pagination: false, Columns: []Column[row]{
		{Key: "key", DataIndex: "key", Title: content.Text("ID")},
		{Key: "name", DataIndex: "name", Title: content.Text("Name")},
		{Key: "team", DataIndex: "team", Title: content.Text("Team")},
	}}
	for _, tc := range []struct {
		mode  rendering.Mode
		count int
	}{{rendering.Server, 150}, {rendering.Browser, 10000}} {
		b.Run(string(tc.mode), func(b *testing.B) {
			props.RenderMode = tc.mode
			props.DataSource = make([]row, tc.count)
			for i := range props.DataSource {
				key := strconv.Itoa(i)
				props.DataSource[i] = row{key, "Member " + key, i % 8}
			}
			b.ReportAllocs()
			for b.Loop() {
				ctx, _, err := configuration.Initialize(render.WithScope(b.Context(), render.NewScope()), theme.Config{}, protocol.ConfigSpec{})
				if err != nil {
					b.Fatal(err)
				}
				if err := New(props).Render(ctx, io.Discard); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}
