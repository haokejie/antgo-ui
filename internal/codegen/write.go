// Package codegen builds the application library without importing any generated packages.
package codegen

import (
	"bytes"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func write(root, name string, data []byte) error {
	if !fs.ValidPath(name) || strings.Contains(name, "\\") {
		return fmt.Errorf("invalid generator output %q", name)
	}
	p := filepath.Join(root, name)
	if err := os.MkdirAll(filepath.Dir(p), 0755); err != nil {
		return err
	}
	if info, err := os.Lstat(p); err == nil {
		if !info.Mode().IsRegular() {
			return fmt.Errorf("not a regular file: %s", p)
		}
		old, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		if bytes.Equal(old, data) {
			return nil
		}
	} else if !os.IsNotExist(err) {
		return err
	}
	return os.WriteFile(p, data, 0644)
}
