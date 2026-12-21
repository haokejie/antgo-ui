package main

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/haokejie/antgo-ui/internal/codegen"
)

const generationStamp = ".tmp/antgo-dev.sha256"

// Check outputs on restart, not on every watcher tick. The source watcher
// deliberately ignores generated files, including the development assets.
func generationKey(inputs sourceDigest) ([]byte, error) {
	h := sha256.New()
	fmt.Fprintf(h, "%s\n%x\n%x\n%x\n", runtime.Version(), inputs.backend, inputs.browser, inputs.docs)
	err := filepath.WalkDir(".", func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		name := filepath.ToSlash(path)
		if entry.IsDir() {
			switch {
			case name == ".tmp", name == ".tmp/antgo-assets":
				return nil
			case strings.HasPrefix(name, ".tmp/"), name == "internal/assets/antgo_assets",
				entry.Name() == "node_modules", name != "." && strings.HasPrefix(entry.Name(), "."):
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasPrefix(name, ".tmp/antgo-assets/") && !codegen.IsGenerated(name) {
			return nil
		}
		if !entry.Type().IsRegular() {
			return fmt.Errorf("unexpected generated file %s", name)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		fmt.Fprintf(h, "%q %x\n", name, sha256.Sum256(data))
		return nil
	})
	if err != nil {
		return nil, err
	}
	return fmt.Appendf(nil, "%x\n", h.Sum(nil)), nil
}

func canReuseGeneration(inputs sourceDigest) bool {
	previous, err := os.ReadFile(generationStamp)
	if errors.Is(err, fs.ErrNotExist) {
		return false
	}
	if err != nil {
		log.Printf("Read development generation stamp: %v", err)
		return false
	}
	current, err := generationKey(inputs)
	if err != nil {
		log.Printf("Check development outputs: %v", err)
		return false
	}
	return bytes.Equal(current, previous)
}

func recordGeneration(inputs sourceDigest) error {
	key, err := generationKey(inputs)
	if err != nil {
		return err
	}
	// Do not associate an in-flight edit with the previous set of inputs.
	current, err := sourceHash()
	if err != nil {
		return err
	}
	if current != inputs {
		return nil
	}
	file, err := os.CreateTemp(".tmp", "antgo-dev-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(key)
	closeErr := file.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(file.Name(), generationStamp)
}
