//go:build antgo_dev

package assets

import (
	"io/fs"
	"os"
)

const production = false

// tools/dev always uses the unminified development build.
func source() (fs.FS, error) {
	return os.DirFS(".tmp/antgo-assets"), nil
}
