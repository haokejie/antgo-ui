package codegen

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestApplicationOwnership(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "antgo")
	const file = "components/button/button.go"
	old := []byte("package button\n")
	put := func(name string, data []byte) {
		t.Helper()
		if err := write(dir, name, data); err != nil {
			t.Fatal(err)
		}
	}
	put(file, old)
	if err := checkOwned(dir); err == nil {
		t.Fatal("unmarked directory accepted")
	}
	hashes, err := fileHashes(dir)
	if err != nil {
		t.Fatal(err)
	}
	state, err := json.Marshal(inventory{Format: 1, Module: "example.org/shop/internal/antgo", Build: "one", Files: hashes})
	if err != nil {
		t.Fatal(err)
	}
	put(marker, state)
	if err := checkOwned(dir); err != nil {
		t.Fatal(err)
	}
	// Simulate a failed rename after backing up the current generation.
	if err := installDirectory(dir, filepath.Join(root, "missing")); err == nil {
		t.Fatal("missing staging directory accepted")
	}
	if err := checkOwned(dir); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, file))
	if err != nil || string(data) != string(old) {
		t.Fatalf("existing generation lost: %q %v", data, err)
	}
	put(file, []byte("edited"))
	if err := checkOwned(dir); err == nil {
		t.Fatal("modified source accepted")
	}
	put(file, old)
	put("custom.go", []byte("package antgo"))
	if err := checkOwned(dir); err == nil {
		t.Fatal("unmanaged source accepted")
	}
	if err := os.Remove(filepath.Join(dir, "custom.go")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(root, filepath.Join(dir, "link")); err != nil {
		t.Skipf("cannot make symlink: %v", err)
	}
	if err := checkOwned(dir); err == nil {
		t.Fatal("symlink accepted")
	}
}

func TestImportRewriting(t *testing.T) {
	const src = `package example
// example.org/ui is also mentioned outside imports.
import (
 antgo "example.org/ui"
 b "example.org/ui/components/button"
 "example.org/ui-old"
)
const example="example.org/ui/components/button"`
	got, err := rewriteImports("example.go", []byte(src), "example.org/ui", "demo.local/shop/internal/antgo")
	if err != nil {
		t.Fatal(err)
	}
	want := strings.Replace(strings.Replace(src, `antgo "example.org/ui"`, `antgo "demo.local/shop/internal/antgo"`, 1), `b "example.org/ui/`, `b "demo.local/shop/internal/antgo/`, 1)
	if string(got) != want {
		t.Fatalf("rewritten file:\n%s", got)
	}
}
