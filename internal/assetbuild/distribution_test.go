package assetbuild

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/webdeps"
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
	write(themeSourceDir+"/primitives/color.ts", "source")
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
	if _, err := b.bundle(&webdeps.Sources{}); err == nil || !strings.Contains(err.Error(), themeSourceDir+"/deprecated-tokens.ts") {
		t.Fatalf("expected a diagnostic for a direct theme source import, got %v", err)
	}
}
