package assetbuild

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// SyncSources runs only in the maintainer checkout. Preserve package boundaries
// and export maps so the Go CLI resolves the same imports without npm.
func SyncSources(root string) error {
	const modules = "tools/web/node_modules"
	b, err := newBuilder(root, false)
	if err != nil {
		return err
	}
	meta, err := b.bundle(modules)
	if err != nil {
		return err
	}
	raw, err := b.read("tools/web/package-lock.json")
	if err != nil {
		return err
	}
	var lock struct {
		Packages map[string]struct{ Version string }
	}
	if err := json.Unmarshal(raw, &lock); err != nil {
		return err
	}
	sources := map[string][]byte{}
	for name := range meta.Inputs {
		rel, ok := strings.CutPrefix(name, modules+"/")
		if !ok {
			continue
		}
		data, err := b.read(name)
		if err != nil {
			return err
		}
		sources[rel] = data
		for dir := path.Dir(rel); dir != "."; dir = path.Dir(dir) {
			key := dir + "/package.json"
			if _, done := sources[key]; done {
				continue
			}
			info, err := b.read(modules + "/" + key)
			if os.IsNotExist(err) {
				continue
			}
			if err != nil {
				return err
			}
			var pkg struct{ Name, Version string }
			if err := json.Unmarshal(info, &pkg); err != nil {
				return err
			}
			if pkg.Name != "" {
				expected := lock.Packages["node_modules/"+dir].Version
				if expected == "" || pkg.Version != expected {
					return fmt.Errorf("unexpected %s version %q (lock: %q)", pkg.Name, pkg.Version, expected)
				}
			}
			sources[key] = info
		}
	}
	dest := filepath.Join(root, sourceDir)
	if err := os.MkdirAll(dest, 0755); err != nil {
		return err
	}
	for name, data := range sources {
		file := filepath.Join(dest, name)
		if err := os.MkdirAll(filepath.Dir(file), 0755); err != nil {
			return err
		}
		if err := writeChanged(file, data); err != nil {
			return err
		}
	}
	return fs.WalkDir(os.DirFS(dest), ".", func(n string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		if _, ok := sources[n]; ok {
			return nil
		}
		return os.Remove(filepath.Join(dest, n))
	})
}

func writeChanged(file string, data []byte) error {
	previous, err := os.ReadFile(file)
	if err == nil && bytes.Equal(previous, data) {
		return nil
	}
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	return os.WriteFile(file, data, 0644)
}
