module github.com/haokejie/antgo-ui

go 1.26.0

// Git checkouts and module downloads produce different asset build IDs. Use v1.0.1 or later.
retract v1.0.0

require (
	github.com/a-h/templ v0.3.1070
	github.com/dop251/goja v0.0.0-20261028213108-85be1416108e
	github.com/evanw/esbuild v0.28.2
	golang.org/x/net v0.62.0
	golang.org/x/text v0.43.0
)

require (
	github.com/a-h/parse v0.0.0-20250122154542-74294addb73e // indirect
	github.com/dlclark/regexp2/v2 v2.11.0 // indirect
	github.com/go-sourcemap/sourcemap v2.1.3+incompatible // indirect
	github.com/google/pprof v0.0.0-20230207041349-798e818bf904 // indirect
	golang.org/x/sys v0.49.0 // indirect
)

tool github.com/haokejie/antgo-ui/cmd/antgo
