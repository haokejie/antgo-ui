//go:build !antgo_dev

package assets

import (
	"runtime/debug"
	"strings"
	"testing"
)

func TestAssetVersionFollowsLinkedModule(t *testing.T) {
	const module = "example.org/ui"
	dep := &debug.Module{Path: module, Version: "v0.0.1"}
	info := &debug.BuildInfo{Deps: []*debug.Module{dep}}
	if err := checkVersion(info, module, "v0.0.1"); err != nil {
		t.Fatal(err)
	}
	dep.Version = "v0.0.2"
	if err := checkVersion(info, module, "v0.0.1"); err == nil || !strings.Contains(err.Error(), "go tool antgo generate") {
		t.Fatalf("missing regeneration instruction: %v", err)
	}
	dep.Replace = &debug.Module{Path: "example.org/fork", Version: "v0.0.3"}
	if err := checkVersion(info, module, "v0.0.3"); err != nil {
		t.Fatal(err)
	}
}
