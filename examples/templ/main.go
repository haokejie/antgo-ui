package main

import (
	"log"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
)

func main() {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.Handle(app.AssetPrefix(), app.Assets())
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { templ.Handler(Page(app)).ServeHTTP(w, r) })
	log.Print("templ example: http://127.0.0.1:8081")
	log.Fatal(http.ListenAndServe("127.0.0.1:8081", mux))
}
