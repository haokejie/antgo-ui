//go:build antgo_dev

package assets

import (
	"os"
	"path/filepath"
)

const production = false

// tools/dev starts the docs process from the repository root after each build.
func readAsset(name string) ([]byte, error) {
	return os.ReadFile(filepath.Join(".tmp", "antgo-assets", name))
}
