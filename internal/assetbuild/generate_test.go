package assetbuild

import (
	"os"
	"path/filepath"
	"testing"
)

func TestInstallOnlyReplacesGeneratedFiles(t *testing.T) {
	dir := t.TempDir()
	output := filepath.Join(dir, dirName)
	install := func(file string) error {
		return installFiles(output, map[string][]byte{"manifest.json": []byte(`{"files":{"` + file + `":"digest"}}`), file: []byte("data")})
	}
	if err := install("old.js"); err != nil {
		t.Fatal(err)
	}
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
	if err := install("new.js"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(output, "old.js")); !os.IsNotExist(err) {
		t.Fatalf("obsolete file: %v", err)
	}
	if err := install("new.js"); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(output, "other.go"), []byte("unmanaged"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := install("next.js"); err == nil {
		t.Fatal("unexpected file allowed")
	}
}
