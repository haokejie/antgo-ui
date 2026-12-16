package main

import (
	"bytes"
	"os"
	"testing"
)

func TestSnapshotTracksGeneratedModulesAndDeclarations(t *testing.T) {
	t.Chdir(t.TempDir())
	for _, name := range []string{"native_gen.mjs", "native_gen.d.mts"} {
		if err := os.WriteFile(name, []byte("before"), 0o600); err != nil {
			t.Fatal(err)
		}
		before, err := snapshot()
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte("after"), 0o600); err != nil {
			t.Fatal(err)
		}
		after, err := snapshot()
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Equal(before, after) {
			t.Errorf("snapshot missed a change to %s", name)
		}
	}
}
