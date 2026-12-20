package main

import (
	"context"
	"io"
	"maps"
	"net/http"
	"slices"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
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
			b.ReportAllocs()
			for b.Loop() {
				if err := page.Render(context.Background(), io.Discard); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}
