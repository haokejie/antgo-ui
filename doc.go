// Package antgo provides framework-independent, server-rendered Go and templ UI.
// Mount App.Assets explicitly, then render App.Document or use App.Prepare in an existing layout.
// Install or upgrade the AntGo generator with
//
//	go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest
//
// Run go tool antgo generate in the application module before the first build
// and after upgrades. Import <module>/internal/antgo and its component packages.
package antgo
