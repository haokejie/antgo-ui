package antgo

import (
	"embed"
	"reflect"

	"github.com/haokejie/antgo-ui/internal/assets"
)

// RegisterAssets is called by the code produced by go tool antgo generate.
// Generate once in a package initialized before the first call to New.
func RegisterAssets(files embed.FS, version string) {
	assets.Register(files, reflect.TypeFor[App]().PkgPath(), version)
}
