package assetbuild

import (
	"os"
	"path/filepath"
	"testing"
)

func TestInstallOnlyReplacesGeneratedFiles(t *testing.T) {
	dir := t.TempDir()
	target := Target{Dir: dir, Package: "main", ImportPath: "example.org/web", Module: "example.org/antgo", Version: "v0.0.1"}
	install := func(file string) error {
		files := map[string][]byte{
			"manifest.json": []byte(`{"files":{"` + file + `":"digest"}}`),
			file:            []byte("data"),
		}
		code, err := target.code(files)
		if err != nil {
			return err
		}
		return target.install(files, code)
	}
	if err := install("old.js"); err != nil {
		t.Fatal(err)
	}
	output := filepath.Join(dir, dirName)
	local := filepath.Join(output, "local.js")
	if err := os.WriteFile(local, []byte("user"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := install("new.js"); err == nil {
		t.Fatal("unmanaged file accepted")
	}
	for _, name := range []string{"old.js", "local.js"} {
		if _, err := os.Stat(filepath.Join(output, name)); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Remove(local); err != nil {
		t.Fatal(err)
	}
	target.Version = "v0.0.2"
	if err := install("new.js"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(output, "old.js")); !os.IsNotExist(err) {
		t.Fatalf("obsolete file: %v", err)
	}
	if err := install("new.js"); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{filepath.Join(output, fileName), filepath.Join(dir, fileName)} {
		old, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte("hand-written"), 0644); err != nil {
			t.Fatal(err)
		}
		if err := install("next.js"); err == nil {
			t.Fatalf("overwrote %s", name)
		}
		if err := os.WriteFile(name, old, 0644); err != nil {
			t.Fatal(err)
		}
	}
}
