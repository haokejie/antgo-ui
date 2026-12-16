package main

import (
	"flag"
	"log"
	"net/http"
	"time"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "listen address")
	dev := flag.String("dev-script", "", "development refresh script URL")
	flag.Parse()
	options, err := docsite.AppOptions()
	if err != nil {
		log.Fatal(err)
	}
	app, err := antgo.New(options)
	if err != nil {
		log.Fatal(err)
	}
	handler, err := docsite.New(app, *dev)
	if err != nil {
		log.Fatal(err)
	}
	server := &http.Server{Addr: *addr, Handler: handler, ReadHeaderTimeout: 5 * time.Second}
	log.Printf("AntGo UI docs: http://%s", *addr)
	log.Fatal(server.ListenAndServe())
}
