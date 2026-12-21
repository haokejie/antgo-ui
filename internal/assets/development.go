//go:build antgo_dev

package assets

import (
	"embed"
	"io/fs"
	"os"
)

const production = false

// tools/dev always uses the unminified development build.
func Register(embed.FS, string, string) {}

func source() (fs.FS, error) {
	return os.DirFS(".tmp/antgo-assets"), nil
}
