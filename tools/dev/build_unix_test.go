//go:build unix

package main

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"testing"
	"time"
)

// A pipe shared with the generator stays open if only the go run wrapper dies.
func TestBuildCancellationClosesDescendants(t *testing.T) {
	const test = "-test.run=^TestBuildCancellationClosesDescendants$"
	const role = "ANTGO_TEST_BUILD_ROLE"
	switch os.Getenv(role) {
	case "wrapper":
		leaf := exec.Command(os.Args[0], test)
		leaf.Env = append(os.Environ(), role+"=generator")
		leaf.Stdin, leaf.Stdout = os.Stdin, os.Stdout
		if err := leaf.Run(); err != nil {
			t.Fatal(err)
		}
		return
	case "generator":
		fmt.Println("started")
		if _, err := io.Copy(io.Discard, os.Stdin); err != nil {
			t.Fatal(err)
		}
		return
	}

	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	if err := r.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	// The test holds stdin open while waiting for EOF on stdout. Closing it
	// releases any surviving helper even when a regression fails the test.
	input, hold, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	defer input.Close()
	defer hold.Close()
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	cmd := buildCommand(ctx, os.Args[0], test)
	cmd.Env = append(os.Environ(), role+"=wrapper")
	cmd.Stdin, cmd.Stdout = input, w
	err = cmd.Start()
	_ = w.Close()
	if err != nil {
		t.Fatal(err)
	}
	defer cmd.Wait()
	reader := bufio.NewReader(r)
	line, err := reader.ReadString('\n')
	cancel()
	if err != nil || line != "started\n" {
		t.Fatalf("generator startup got %q, %v", line, err)
	}
	if _, err := reader.ReadByte(); err != io.EOF {
		t.Fatalf("generator still holds its output pipe after cancellation: %v", err)
	}
}
