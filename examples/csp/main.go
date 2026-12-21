// Run go tool antgo generate at the repository root, then go run ./examples/csp.
// Open http://127.0.0.1:8082.
package main

import (
	"context"
	"crypto/rand"
	"log"
	"net/http"
	"time"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/semantic"
)

func main() {
	handler, err := newHandler()
	if err != nil {
		log.Fatal(err)
	}
	log.Print("CSP example: http://127.0.0.1:8082")
	log.Fatal(http.ListenAndServe("127.0.0.1:8082", handler))
}

func newHandler() (http.Handler, error) {
	app, err := antgo.New(antgo.Options{Development: true})
	if err != nil {
		return nil, err
	}
	// Alert and its resources are requested only after the first click.
	refresh, err := event.NewEndpoint[button.Click]("/refresh", func(context.Context, button.Click) (event.Result, error) {
		result := alert.New(alert.Props{
			Type:        alert.Success,
			Title:       content.Text("局部更新成功"),
			Description: content.Text("服务器时间 " + time.Now().Format("15:04:05")),
		})
		return event.Result{Fragments: []event.Fragment{event.Replace("result", result)}}, nil
	}, event.WithRegions("result"))
	if err != nil {
		return nil, err
	}
	body := element.New("main", element.Props{
		Style: semantic.Style{"max-width": "600px", "margin": "48px auto", "padding": "0 20px"},
	},
		element.New("h1", element.Props{}, antgo.Text("严格 CSP 接入")),
		element.New("p", element.Props{}, antgo.Text("点击按钮向 Go 请求服务器时间，首次更新时按需加载 Alert 和样式。")),
		button.New(button.Props{Type: button.Primary, OnClick: refresh.Binding()}, antgo.Text("获取服务器时间")),
		element.New("div", element.Props{Attrs: templ.Attributes{"aria-live": "polite"}, Style: semantic.Style{"margin-top": "20px"}},
			antgo.Region("result", antgo.Text("等待请求"))),
	)

	mux := http.NewServeMux()
	mux.Handle(app.AssetPrefix(), app.Assets())
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		// Generate once per HTML response. Never reuse a cached nonce-bearing page.
		nonce := rand.Text()
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Security-Policy",
			"default-src 'none'; base-uri 'none'; object-src 'none'; "+
				"script-src 'nonce-"+nonce+"' 'strict-dynamic'; "+
				"style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; "+
				"connect-src 'self'; img-src 'self'")
		props := antgo.PageProps{Title: "严格 CSP 接入 · AntGo UI", Lang: "zh-CN", Nonce: nonce}
		templ.Handler(app.Document(props, body)).ServeHTTP(w, r)
	})
	return mux, nil
}
