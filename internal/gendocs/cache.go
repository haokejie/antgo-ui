package gendocs

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// Cache belongs to one checkout. Verify both sides of a generation step so
// deleted or edited outputs are rebuilt even when the sources are unchanged.
type Cache struct {
	compiler       string
	force          bool
	previous, next map[string]stamp
}

type stamp struct{ Input, Output string }

const cachePath = ".tmp/antgo-docs.json"

func NewCache(force bool) (*Cache, error) {
	c := &Cache{next: map[string]stamp{}, force: force}
	data, err := os.ReadFile(cachePath)
	if err == nil {
		if err = json.Unmarshal(data, &c.previous); err != nil {
			return nil, fmt.Errorf("%s: %w", cachePath, err)
		}
	} else if !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	c.compiler, err = fingerprint(runtime.Version(), "go.mod", "go.sum", "internal/codegen/library.go", "internal/gendocs/*.go", docsDir+"/reference/*.go")
	return c, err
}

func fingerprint(seed string, patterns ...string) (string, error) {
	h := sha256.New()
	fmt.Fprintln(h, seed)
	for _, pattern := range patterns {
		paths, err := filepath.Glob(pattern)
		if err != nil {
			return "", err
		}
		for _, name := range paths {
			if strings.HasSuffix(name, "_templ.go") || strings.HasSuffix(name, "_test.go") {
				continue
			}
			data, err := os.ReadFile(name)
			if err != nil {
				return "", err
			}
			fmt.Fprintf(h, "%q %x\n", filepath.ToSlash(name), sha256.Sum256(data))
		}
	}
	return fmt.Sprintf("%x", h.Sum(nil)), nil
}

// Build runs only for a changed input set. The return value also allows the
// caller to register a component from an already generated page.
func (c *Cache) Build(name, key string, run func() ([]byte, error)) ([]byte, error) {
	info, err := os.Lstat(name)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	var old []byte
	if info != nil {
		if !info.Mode().IsRegular() {
			return nil, fmt.Errorf("invalid output %s", name)
		}
		old, err = os.ReadFile(name)
		if err != nil {
			return nil, err
		}
	}
	input := fmt.Sprintf("%x", sha256.Sum256([]byte(c.compiler+key)))
	if last := c.previous[name]; !c.force && old != nil && last.Input == input && last.Output == fmt.Sprintf("%x", sha256.Sum256(old)) {
		c.next[name] = last
		return old, nil
	}
	data, err := run()
	if err != nil {
		return nil, err
	}
	if !bytes.Equal(data, old) {
		if err = os.WriteFile(name, data, 0644); err != nil {
			return nil, err
		}
	}
	c.next[name] = stamp{input, fmt.Sprintf("%x", sha256.Sum256(data))}
	return data, nil
}

// Save is called after all components and templates have been visited.
// Clean only unchanged files previously owned by this compiler.
func (c *Cache) Save() error {
	if maps.Equal(c.next, c.previous) {
		return nil
	}
	for name, prev := range c.previous {
		if _, ok := c.next[name]; ok {
			continue
		}
		if !fs.ValidPath(name) || !strings.HasPrefix(name, docsDir+"/") || !(strings.HasSuffix(name, "_templ.go") || strings.HasSuffix(name, "/reference_gen.json")) {
			continue
		}
		b, err := os.ReadFile(name)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return err
		}
		if fmt.Sprintf("%x", sha256.Sum256(b)) != prev.Output {
			return fmt.Errorf("modified obsolete generated file %s", name)
		}
		if err = os.Remove(name); err != nil {
			return err
		}
	}
	data, err := json.Marshal(c.next)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(".tmp", 0755); err != nil {
		return err
	}
	f, err := os.CreateTemp(".tmp", "docs-*.json")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), cachePath)
}
