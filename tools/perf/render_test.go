package main

import (
	"context"
	"io"
	"maps"
	"net/http"
	"slices"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/ssreval"
)

func BenchmarkRender(b *testing.B) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		b.Fatal(err)
	}
	pages, err := fixtures(app, http.NewServeMux())
	if err != nil {
		b.Fatal(err)
	}
	for _, id := range slices.Sorted(maps.Keys(pages)) {
		b.Run(id, func(b *testing.B) {
			page := app.Document(antgo.PageProps{Title: id}, pages[id])
			var metrics ssreval.Metrics
			ctx := ssreval.WithMetrics(context.Background(), &metrics)
			b.ReportAllocs()
			for b.Loop() {
				if err := page.Render(ctx, io.Discard); err != nil {
					b.Fatal(err)
				}
			}
			if metrics.Calls.Load() > 0 {
				b.ReportMetric(float64(metrics.VMs.Load())/float64(b.N), "ssreval-VMs/op")
				b.ReportMetric(float64(metrics.Calls.Load())/float64(b.N), "ssreval-calls/op")
				b.ReportMetric(float64(metrics.InputBytes.Load())/float64(b.N), "ssreval-input-B/op")
			}
		})
	}
}

func TestTransferEvaluationDoesNotScaleWithRows(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var calls uint64
	for _, count := range []int{10, 100, 1000} {
		var metrics ssreval.Metrics
		page := app.Document(antgo.PageProps{Title: "Transfer"}, transferRows(count))
		if err := page.Render(ssreval.WithMetrics(t.Context(), &metrics), io.Discard); err != nil {
			t.Fatal(err)
		}
		if vms := metrics.VMs.Load(); vms != 1 {
			t.Fatalf("%d rows created %d VMs, want 1", count, vms)
		}
		if n := metrics.Calls.Load(); n == 0 || calls != 0 && n != calls {
			t.Fatalf("%d rows made %d calls, initial count %d", count, n, calls)
		} else {
			calls = n
		}
	}
}

func TestPickerRenderReusesVMAndInputConfiguration(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, count := range []int{1, 10, 100} {
		var m ssreval.Metrics
		page := app.Document(antgo.PageProps{Title: "Pickers"}, repeatedPickers(count))
		if err := page.Render(ssreval.WithMetrics(t.Context(), &m), io.Discard); err != nil {
			t.Fatal(err)
		}
		if vms := m.VMs.Load(); vms != 1 {
			t.Fatalf("%d pickers created %d VMs, want 1", count, vms)
		}
		// One shared input configuration, one independent view per picker.
		if calls := m.Calls.Load(); calls != uint64(count+1) {
			t.Fatalf("%d pickers made %d calls, want %d", count, calls, count+1)
		}
	}
}
