//go:build !antgo_dev

package assets

import (
	"io/fs"
	"testing"
)

func TestEmbeddedFilesMatchManifest(t *testing.T) {
	b, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	src, err := source()
	if err != nil {
		t.Fatal(err)
	}
	entries, err := fs.ReadDir(src, ".")
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != len(b.manifest.Files)+1 {
		t.Fatal("unexpected files embedded outside the manifest")
	}
}
