// Package antgo provides framework-independent, server-rendered Go and templ UI.
// Mount App.Assets explicitly, then render App.Document or use App.Prepare in an existing layout.
// Install or upgrade AntGo and its resource generator with
//
//	go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest
//
// Run go tool antgo generate in the application package before the first build and after upgrades.
package antgo
