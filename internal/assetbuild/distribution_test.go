package assetbuild

import (
	"bytes"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestThemeFingerprint(t *testing.T) {
	root := t.TempDir()
	write := func(name, data string) {
		t.Helper()
		dst := filepath.Join(root, name)
		if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(dst, []byte(data), 0644); err != nil {
			t.Fatal(err)
		}
	}
	write("components/modal/service-client.ts", "export {}")
	b, err := newBuilder(root, false)
	if err != nil {
		t.Fatal(err)
	}
	buildID := func() string {
		t.Helper()
		id, err := b.fingerprint()
		if err != nil {
			t.Fatal(err)
		}
		return id
	}

	const browser = "internal/browser/generated/theme.mjs"
	const server = "internal/themeengine/program_gen.go"
	write(browser, "browser")
	write(server, "server")
	initial := buildID()
	write(themeSourceDir+"/third_party/color/FastColor.js", "source")
	write(themeSourceDir+"/deprecated-tokens.ts", "console.log(1)")
	if buildID() != initial {
		t.Fatal("generator inputs changed the build ID without changing either runtime")
	}
	for _, name := range []string{browser, server} {
		before := buildID()
		write(name, "updated")
		if buildID() == before {
			t.Fatalf("build ID ignored %s", name)
		}
	}

	// Direct imports would let browser code change without changing the build ID.
	write("internal/browser/runtime/index.ts", `import "../../schema/theme/source/deprecated-tokens";
export function boot() {}
export function mount() {}
export function destroy() {}`)
	if _, err := b.bundle(sourceDir); err == nil || !strings.Contains(err.Error(), themeSourceDir+"/deprecated-tokens.ts") {
		t.Fatalf("expected a diagnostic for a direct theme source import, got %v", err)
	}
}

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

	// Maintenance sources must ship even though the application builds from generated code.
	checkout := os.DirFS(root)
	err = fs.WalkDir(checkout, themeSourceDir, func(name string, d fs.DirEntry, err error) error {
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

	compile := func(dir string) *builder {
		t.Helper()
		b, err := newBuilder(dir, false)
		if err != nil {
			t.Fatal(err)
		}
		if err = b.compile(); err != nil {
			t.Fatal(err)
		}
		return b
	}
	want, got := compile(root), compile(module)
	if got.manifest.Build != want.manifest.Build || len(got.files) != len(want.files) {
		t.Fatalf("module build %s (%d files), checkout %s (%d files)", got.manifest.Build, len(got.files), want.manifest.Build, len(want.files))
	}
	for name, data := range want.files {
		if other, ok := got.files[name]; !ok || !bytes.Equal(data, other) {
			t.Errorf("missing or different module asset: %s", name)
		}
	}
}
