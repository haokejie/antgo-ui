package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestGenerationReuseRequiresMatchingSourcesAndOutputs(t *testing.T) {
	t.Chdir(t.TempDir())
	write := func(path, contents string) {
		t.Helper()
		if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(contents), 0644); err != nil {
			t.Fatal(err)
		}
	}
	scan := func() sourceDigest {
		t.Helper()
		digest, err := sourceHash()
		if err != nil {
			t.Fatal(err)
		}
		return digest
	}
	inputs := []string{"internal/docsite/components/button/index.templ", "internal/webdeps/lock.json", "components/button/style.css"}
	outputs := []string{
		"internal/docsite/components/button/index_templ.go", "internal/docsite/components/button/reference_gen.json", "internal/docsite/content/catalog.json",
		"internal/browser/generated/runtime.ts", "components/button/program_gen.go",
		".tmp/antgo-assets/manifest.json", ".tmp/antgo-assets/button.js",
	}
	for _, name := range append(inputs, outputs...) {
		write(name, "original")
	}
	original := scan()
	if canReuseGeneration(original) {
		t.Fatal("reused files before the first successful generation")
	}
	write(inputs[0], "changed during build")
	if err := recordGeneration(original); err != nil {
		t.Fatal(err)
	}
	write(inputs[0], "original")
	if canReuseGeneration(original) {
		t.Fatal("recorded a generation while source files were changing")
	}
	if err := recordGeneration(original); err != nil {
		t.Fatal(err)
	}
	write(".tmp/antgo-docs", "binary rebuilt by Go")
	write("internal/assets/antgo_assets/runtime.js", "production only")
	if !canReuseGeneration(scan()) {
		t.Fatal("unchanged development files should be reused")
	}
	for _, name := range inputs {
		write(name, "modified")
		if canReuseGeneration(scan()) {
			t.Errorf("missed changed input %s", name)
		}
		write(name, "original")
	}
	for _, name := range outputs {
		write(name, "modified")
		if canReuseGeneration(scan()) {
			t.Errorf("missed changed output %s", name)
		}
		if err := os.Remove(name); err != nil {
			t.Fatal(err)
		}
		if canReuseGeneration(scan()) {
			t.Errorf("missed deleted output %s", name)
		}
		write(name, "original")
	}
	write(generationStamp, "incomplete")
	if canReuseGeneration(scan()) {
		t.Fatal("reused files with an incomplete stamp")
	}
}
