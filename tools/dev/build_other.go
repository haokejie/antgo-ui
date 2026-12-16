//go:build !unix

package main

import (
	"context"
	"os/exec"
)

// Keep CommandContext's native cancellation on platforms without Unix groups.
func buildCommand(ctx context.Context, name string, args ...string) *exec.Cmd {
	return exec.CommandContext(ctx, name, args...)
}
