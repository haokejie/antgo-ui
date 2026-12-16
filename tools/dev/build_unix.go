//go:build unix

package main

import (
	"context"
	"os"
	"os/exec"
	"syscall"
)

// The generator starts other programs through go run. Keep each build in its
// own group so a canceled build cannot keep writing after dev has exited.
func buildCommand(ctx context.Context, name string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		if err == syscall.ESRCH {
			return os.ErrProcessDone
		}
		return err
	}
	return cmd
}
