package codegen

import (
	"bytes"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// TestModuleDistribution compares a checkout with the directory extracted by go mod download.
func TestModuleDistribution(t *testing.T) {
	module := os.Getenv("ANTGO_MODULE_DIR")
	if module == "" {
		t.Skip("set ANTGO_MODULE_DIR to the extracted release module")
	}
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	if !filepath.IsAbs(module) || filepath.Clean(module) == root {
		t.Fatal("ANTGO_MODULE_DIR must be an independent, absolute module directory")
	}

	for _, name := range []string{"internal/schema/theme/source", "internal/webdeps", "internal/codegen", "icons/svg", "locale/messages"} {
		compareSources(t, root, module, name)
	}
	name := strings.TrimSuffix(reflect.TypeFor[Generator]().PkgPath(), "/internal/codegen")
	compile := func(dir string) (string, map[string]string) {
		t.Helper()
		app := t.TempDir()
		id, err := (Generator{Root: dir, Module: name}).Application(app, "example.org/consumer")
		if err != nil {
			t.Fatal(err)
		}
		files, err := fileHashes(filepath.Join(app, "internal/antgo"))
		if err != nil {
			t.Fatal(err)
		}
		return id, files
	}
	want, checkout := compile(root)
	// Also verify the actual in-place output, not just two temporary builds.
	const assets = "internal/assets/antgo_assets"
	files, err := fileHashes(filepath.Join(root, assets))
	if err != nil {
		t.Fatal(err)
	}
	match := 0
	for name, hash := range checkout {
		if item, ok := strings.CutPrefix(name, assets+"/"); ok {
			match++
			if files[item] != hash {
				t.Errorf("checkout and application assets differ: %s", item)
			}
		}
	}
	if len(files) != match || match == 0 {
		t.Errorf("checkout contains %d assets, generated module contains %d", len(files), match)
	}
	got, download := compile(module)
	if want != got || !maps.Equal(checkout, download) {
		t.Errorf("module build %s (%d files), checkout %s (%d files)", got, len(download), want, len(checkout))
		for name, hash := range checkout {
			if download[name] != hash {
				t.Errorf("missing or different module output: %s", name)
			}
		}
	}
}

func compareSources(t *testing.T, root, module, dir string) {
	t.Helper()
	checkout := os.DirFS(root)
	err := fs.WalkDir(checkout, dir, func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		want, err := fs.ReadFile(checkout, name)
		if err != nil {
			return err
		}
		got, err := os.ReadFile(filepath.Join(module, name))
		if err != nil {
			return err
		}
		if !bytes.Equal(got, want) {
			t.Errorf("module source differs: %s", name)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

}
