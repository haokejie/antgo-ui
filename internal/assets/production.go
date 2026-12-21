//go:build !antgo_dev

package assets

import (
	"embed"
	"fmt"
	"io/fs"
	"runtime/debug"
	"sync/atomic"
)

const production = true

// Only a maintainer checkout generates local resources inside this package.
// Applications embed their own copy and register it during initialization.
var local embed.FS

type registration struct {
	files embed.FS
	err   error
}

var registered atomic.Pointer[registration]

func Register(files embed.FS, module, version string) {
	r := &registration{files: files}
	if info, ok := debug.ReadBuildInfo(); ok {
		r.err = checkVersion(info, module, version)
	}
	if !registered.CompareAndSwap(nil, r) {
		registered.Store(&registration{err: fmt.Errorf("antgo: multiple generated asset packages registered, generate in a single shared package")})
	}
}

func checkVersion(info *debug.BuildInfo, module, generated string) error {
	for _, dep := range info.Deps {
		if dep.Path != module {
			continue
		}
		if dep.Replace != nil {
			dep = dep.Replace
		}
		if dep.Version != generated {
			return fmt.Errorf("antgo: assets generated for %q, application uses %q, run go tool antgo generate", generated, dep.Version)
		}
		break
	}
	return nil
}

func source() (fs.FS, error) {
	if r := registered.Load(); r != nil {
		if r.err != nil {
			return nil, r.err
		}
		return r.files, nil
	}
	if _, err := fs.Stat(local, "antgo_assets/manifest.json"); err != nil {
		return nil, fmt.Errorf("antgo: missing embedded assets, run go tool antgo generate in the application package before building: %w", err)
	}
	return fs.Sub(local, "antgo_assets")
}
