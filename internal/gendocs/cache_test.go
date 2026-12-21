package gendocs

import (
	"os"
	"path/filepath"
	"testing"
)

func TestIncrementalOutputs(t *testing.T) {
	t.Chdir(t.TempDir())
	const a = docsDir + "/components/button/index_templ.go"
	const b = docsDir + "/components/table/reference_gen.json"
	const input = docsDir + "/components/button/index.templ"
	for _, name := range []string{a, b} {
		if err := os.MkdirAll(filepath.Dir(name), 0755); err != nil {
			t.Fatal(err)
		}
	}
	write := func(name, value string) {
		t.Helper()
		if err := os.WriteFile(name, []byte(value), 0644); err != nil {
			t.Fatal(err)
		}
	}
	write(input, "source")
	build := func(key string, skipTable, force bool, want string) {
		t.Helper()
		c, err := NewCache(force)
		if err != nil {
			t.Fatal(err)
		}
		var rebuilt string
		for _, file := range []struct{ output, key, label string }{{a, key, "a"}, {b, "table", "b"}} {
			if file.output == b && skipTable {
				continue
			}
			data, err := c.Build(file.output, file.key, func() ([]byte, error) {
				rebuilt += file.label
				return []byte(file.key), nil
			})
			if err != nil || string(data) != file.key {
				t.Fatalf("%s: %q %v", file.output, data, err)
			}
		}
		if rebuilt != want {
			t.Fatalf("rebuilt %q, want %q", rebuilt, want)
		}
		if err = c.Save(); err != nil {
			t.Fatal(err)
		}
	}
	build("first", false, false, "ab")
	build("first", false, false, "")
	build("changed", false, false, "a")
	write(b, "damaged")
	build("changed", false, false, "b")
	if err := os.Remove(a); err != nil {
		t.Fatal(err)
	}
	build("changed", false, false, "a")
	build("changed", false, true, "ab")
	build("changed", true, false, "")
	if _, err := os.Stat(b); !os.IsNotExist(err) {
		t.Fatalf("obsolete output remains: %v", err)
	}
	if got, err := os.ReadFile(input); err != nil || string(got) != "source" {
		t.Fatal("modified template source")
	}
}
