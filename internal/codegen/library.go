package codegen

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"go/format"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/a-h/templ"
	"github.com/a-h/templ/generator"
	parser "github.com/a-h/templ/parser/v2"

	"github.com/haokejie/antgo-ui/internal/assetbuild"
	"github.com/haokejie/antgo-ui/internal/gendocs"
	"github.com/haokejie/antgo-ui/internal/webdeps"
)

// Generator reads a complete source module. The source can be a read-only module cache entry.
type Generator struct {
	Root   string
	Module string
	Force  bool
}

// Checkout emits the runtime plus examples and reference pages into the maintainer checkout.
// The API source reader uses paths relative to that checkout.
func (g Generator) Checkout(dev bool) (string, error) {
	here, err := os.Getwd()
	if err != nil {
		return "", err
	}
	root, err := g.sourceDir()
	if err != nil {
		return "", err
	}
	current, err := filepath.EvalSymlinks(here)
	if err != nil {
		return "", err
	}
	if current != root {
		return "", fmt.Errorf("run checkout generation from %s", g.Root)
	}
	return generate(root, g.Module, true, dev, g.Force)
}

// esbuild resolves its working directory physically. Use the same spelling
// for package search paths so emitted source comments are module-relative.
func (g Generator) sourceDir() (string, error) { return filepath.EvalSymlinks(g.Root) }

func generate(root, module string, checkout, dev, force bool) (string, error) {
	deps, err := webdeps.Load()
	if err != nil {
		return "", fmt.Errorf("web dependencies: %w", err)
	}
	if err := Protocol(root); err != nil {
		return "", fmt.Errorf("protocol: %w", err)
	}
	if err := styleRules(func(name string, data []byte) error { return write(root, name, data) }); err != nil {
		return "", fmt.Errorf("structural styles: %w", err)
	}
	if err := generateRules(root, module, deps); err != nil {
		return "", fmt.Errorf("component rules: %w", err)
	}
	if checkout {
		if err := Documents(root, force); err != nil {
			return "", err
		}
	}
	if err := templates(root, ".", nil); err != nil {
		return "", err
	}
	if dev {
		return "", assetbuild.Development(root, deps)
	}
	return assetbuild.Generate(root, deps)
}

// Documents only reads documentation inputs and the Go API. It does not
// generate runtime code or load web dependencies.
func Documents(root string, force bool) error {
	cache, err := gendocs.NewCache(force)
	if err != nil {
		return err
	}
	if err := gendocs.Generate(cache); err != nil {
		return err
	}
	catalog, err := os.ReadFile(filepath.Join(root, "tests/conformance/coverage.json"))
	if err != nil {
		return err
	}
	if err = write(root, "internal/docsite/content/catalog.json", catalog); err != nil {
		return err
	}
	if err = templates(root, "internal/docsite", cache); err != nil {
		return err
	}
	return cache.Save()
}

func templates(root, dir string, cache *gendocs.Cache) error {
	return fs.WalkDir(os.DirFS(root), dir, func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if name != "." && (strings.HasPrefix(d.Name(), ".") || name == "tools" || (name == "internal/docsite" && cache == nil) || d.Name() == "node_modules") {
				return fs.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(name, ".templ") {
			return nil
		}
		output := strings.TrimSuffix(name, ".templ") + "_templ.go"
		generate := func() ([]byte, error) {
			t, err := parser.Parse(filepath.Join(root, name))
			if err != nil {
				return nil, err
			}
			var b bytes.Buffer
			if _, err := generator.Generate(t, &b, generator.WithFileName(name), generator.WithVersion(templ.Version())); err != nil {
				return nil, fmt.Errorf("%s: %w", name, err)
			}
			goFile, err := format.Source(b.Bytes())
			if err != nil {
				return nil, fmt.Errorf("%s: %w", name, err)
			}
			return goFile, nil
		}
		if cache != nil {
			input, err := os.ReadFile(filepath.Join(root, name))
			if err != nil {
				return err
			}
			_, err = cache.Build(output, fmt.Sprintf("%s:%x", name, sha256.Sum256(input)), generate)
			return err
		}
		goFile, err := generate()
		if err != nil {
			return err
		}
		return write(root, output, goFile)
	})
}
