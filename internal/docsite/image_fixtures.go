package docsite

import (
	"fmt"
	"net/http"
)

// 图片保持同源，以真实 load/error 事件验证加载、回退和预览。
func registerImageFixtures(mux *http.ServeMux) {
	type fixture struct {
		width, height int
		color         string
	}
	images := map[string]fixture{
		"blue120x80.svg":  {120, 80, "#1677ff"},
		"green80x120.svg": {80, 120, "#52c41a"},
		"red160x90.svg":   {160, 90, "#ff4d4f"},
		"slow120x80.svg":  {120, 80, "#1677ff"},
	}
	mux.HandleFunc("GET /fixtures/image-audit/{name}", func(w http.ResponseWriter, r *http.Request) {
		image, ok := images[r.PathValue("name")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/svg+xml")
		w.Header().Set("Cache-Control", "no-cache")
		if r.Method != http.MethodHead {
			fmt.Fprintf(w, `<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d"><rect width="%d" height="%d" fill="%s"/></svg>`, image.width, image.height, image.width, image.height, image.width, image.height, image.color)
		}
	})
}
