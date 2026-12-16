package main

import (
	"log"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
)

func main() {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.Handle(app.AssetPrefix(), app.Assets())
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		templ.Handler(app.Document(antgo.PageProps{Title: "AntGo UI"}, button.New(button.Props{Type: button.Primary}, antgo.Text("保存")))).ServeHTTP(w, r)
	})
	log.Print("Go example: http://127.0.0.1:8080")
	log.Fatal(http.ListenAndServe("127.0.0.1:8080", mux))
}
