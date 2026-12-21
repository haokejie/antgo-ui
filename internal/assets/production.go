//go:build !antgo_dev

package assets

import "io/fs"

const production = true

func source() (fs.FS, error) { return fs.Sub(local, "antgo_assets") }
