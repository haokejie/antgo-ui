// Package antgo provides server-rendered UI components for Go and templ.
// Run these commands in the application module to install or upgrade AntGo UI.
//
//	go get -tool github.com/haokejie/antgo-ui/cmd/antgo@latest
//	go tool antgo generate
//
// Import <module>/internal/antgo and its component packages. Mount App.Assets,
// then render App.Document or use App.Prepare in an existing layout.
//
// Projects using v1.0.x or earlier should migrate to the latest release promptly.
// Since v1.1.0, applications import the generated packages under internal/antgo.
// See https://github.com/haokejie/antgo-ui#从旧版迁移 for the migration steps.
package antgo
