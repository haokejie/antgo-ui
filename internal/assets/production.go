//go:build !antgo_dev

package assets

import "embed"

//go:embed dist/*
var files embed.FS

const production = true

func readAsset(name string) ([]byte, error) {
	return files.ReadFile("dist/" + name)
}
