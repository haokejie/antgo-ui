package codegen

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
)

const marker = ".antgo.json"

type inventory struct {
	Format int               `json:"format"`
	Module string            `json:"module"`
	Build  string            `json:"build"`
	Files  map[string]string `json:"files"`
}

// Application stages the complete library away from the module cache. Install only
// runtime Go files, their embedded data, assets and notices into the application.
func (g Generator) Application(appDir, appModule string) (string, error) {
	parent := filepath.Join(appDir, "internal")
	if err := os.MkdirAll(parent, 0755); err != nil {
		return "", err
	}
	if err := directory(parent); err != nil {
		return "", err
	}
	target := filepath.Join(parent, "antgo")
	lock := filepath.Join(parent, ".antgo-generate.lock")
	if err := os.Mkdir(lock, 0700); err != nil {
		return "", fmt.Errorf("acquire generator lock %s: %w", lock, err)
	}
	defer os.Remove(lock)
	if err := checkOwned(target); err != nil {
		return "", err
	}
	root, err := os.MkdirTemp("", "antgo-source-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(root)
	root, err = filepath.EvalSymlinks(root)
	if err != nil {
		return "", err
	}
	if err = copyInputs(g.Root, root); err != nil {
		return "", err
	}
	build, err := generate(root, g.Module, false, false, false)
	if err != nil {
		return "", err
	}
	next, err := os.MkdirTemp(parent, ".antgo-stage-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(next)
	local := appModule + "/internal/antgo"
	if err = exportRuntime(root, next, g.Module, local); err != nil {
		return "", err
	}
	listing, err := fileHashes(next)
	if err != nil {
		return "", err
	}
	data, err := json.MarshalIndent(inventory{1, local, build, listing}, "", "  ")
	if err != nil {
		return "", err
	}
	if err = write(next, marker, append(data, '\n')); err != nil {
		return "", err
	}
	if err = installDirectory(target, next); err != nil {
		return "", err
	}
	return build, nil
}

func directory(dir string) error {
	info, err := os.Lstat(dir)
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return fmt.Errorf("expected a directory, refusing to replace %s", dir)
	}
	return nil
}

func fileHashes(dir string) (map[string]string, error) {
	files := make(map[string]string)
	err := fs.WalkDir(os.DirFS(dir), ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		if !d.Type().IsRegular() {
			return fmt.Errorf("unexpected entry %s in %s", name, dir)
		}
		if name == marker {
			return nil
		}
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		files[name] = fmt.Sprintf("%x", sha256.Sum256(data))
		return nil
	})
	return files, err
}

func checkOwned(dir string) error {
	if err := directory(dir); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		return err
	}
	state := filepath.Join(dir, marker)
	info, err := os.Lstat(state)
	if err != nil || !info.Mode().IsRegular() {
		return fmt.Errorf("refusing to replace %s without a regular %s", dir, marker)
	}
	data, err := os.ReadFile(state)
	if err != nil {
		return err
	}
	var prev inventory
	if err = json.Unmarshal(data, &prev); err != nil || prev.Format != 1 || prev.Build == "" || len(prev.Files) == 0 {
		return fmt.Errorf("invalid generator manifest %s", state)
	}
	actual, err := fileHashes(dir)
	if err != nil {
		return err
	}
	for name, hash := range actual {
		if prev.Files[name] != hash {
			return fmt.Errorf("refusing to overwrite modified or unowned file %s", filepath.Join(dir, name))
		}
	}
	return nil
}

func installDirectory(dir, next string) error {
	if err := checkOwned(dir); err != nil {
		return err
	}
	if _, err := os.Lstat(dir); errors.Is(err, fs.ErrNotExist) {
		return os.Rename(next, dir)
	} else if err != nil {
		return err
	}
	backup := next + ".previous"
	if err := os.Rename(dir, backup); err != nil {
		return err
	}
	if err := os.Rename(next, dir); err != nil {
		if restore := os.Rename(backup, dir); restore != nil {
			return fmt.Errorf("install: %w; restore %s: %w", err, backup, restore)
		}
		return err
	}
	return os.RemoveAll(backup)
}

// IsGenerated classifies files owned by checkout generation. Only styles with
// local CSS templates are outputs. The remaining schema files are source data.
func IsGenerated(f string) bool {
	if strings.HasPrefix(f, "internal/schema/") && strings.HasSuffix(f, "styles/rules.json") {
		name := strings.TrimSuffix(strings.TrimPrefix(f, "internal/schema/"), "styles/rules.json")
		_, err := fs.Stat(styles, "styles/"+name)
		return err == nil
	}
	if strings.HasPrefix(f, "internal/assets/antgo_assets/") || strings.HasPrefix(f, "internal/browser/generated/") ||
		f == "internal/docsite/content/catalog.json" || (strings.HasPrefix(f, "internal/docsite/components/") && strings.HasSuffix(f, "/reference_gen.json")) {
		return true
	}
	return strings.HasSuffix(f, "_gen.go") || strings.HasSuffix(f, "_templ.go") || strings.HasSuffix(f, "_gen.mjs") || strings.HasSuffix(f, "_gen.d.mts")
}

func copyInputs(src, dst string) error {
	return fs.WalkDir(os.DirFS(src), ".", func(f string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			switch f {
			case "tools", "tests", "examples", "cmd", "internal/assets/antgo_assets", "internal/docsite", "internal/codegen", "internal/gendocs", "internal/assetbuild", "internal/webdeps", "internal/browser/generated":
				return fs.SkipDir
			}
			if f != "." && (strings.HasPrefix(d.Name(), ".") || d.Name() == "node_modules") {
				return fs.SkipDir
			}
			return nil
		}
		if !d.Type().IsRegular() || strings.HasSuffix(f, "_test.go") || IsGenerated(f) {
			return nil
		}
		if f != "go.mod" && f != "go.sum" && f != "LICENSE" && f != "THIRD_PARTY_NOTICES.md" {
			switch path.Ext(f) {
			case ".templ", ".go", ".ts", ".mts", ".mjs", ".js", ".json", ".svg", ".css", ".in":
			default:
				return nil
			}
		}
		data, err := os.ReadFile(filepath.Join(src, f))
		if err != nil {
			return err
		}
		return write(dst, f, data)
	})
}

func exportRuntime(src, dst, from, to string) error {
	return fs.WalkDir(os.DirFS(src), ".", func(f string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if f == "tools" || f == "internal/browser" || f == "internal/schema/theme/source" {
				return fs.SkipDir
			}
			return nil
		}
		switch {
		case strings.HasSuffix(f, ".go"):
			data, err := os.ReadFile(filepath.Join(src, f))
			if err != nil {
				return err
			}
			out, err := rewriteImports(f, data, from, to)
			if err != nil {
				return err
			}
			return write(dst, f, out)
		case strings.HasPrefix(f, "internal/assets/antgo_assets/"), strings.HasPrefix(f, "internal/schema/") && strings.HasSuffix(f, ".json"), strings.HasPrefix(f, "components/result/images/"), f == "components/breadcrumb/logic.js", f == "components/pagination/logic.js", f == "LICENSE", f == "THIRD_PARTY_NOTICES.md":
			data, err := os.ReadFile(filepath.Join(src, f))
			if err != nil {
				return err
			}
			return write(dst, f, data)
		}
		return nil
	})
}

// Rewrite import literals only. Examples in comments, raw strings and embedded
// programs may mention the distribution module and must stay byte-identical.
func rewriteImports(name string, data []byte, from, to string) ([]byte, error) {
	files := token.NewFileSet()
	file, err := parser.ParseFile(files, name, data, parser.ImportsOnly)
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	start := 0
	for _, imp := range file.Imports {
		pkg, err := strconv.Unquote(imp.Path.Value)
		if err != nil {
			return nil, err
		}
		if pkg != from && !strings.HasPrefix(pkg, from+"/") {
			continue
		}
		out.Write(data[start:files.PositionFor(imp.Path.Pos(), false).Offset])
		out.WriteString(strconv.Quote(to + strings.TrimPrefix(pkg, from)))
		start = files.PositionFor(imp.Path.End(), false).Offset
	}
	if start == 0 {
		return data, nil
	}
	out.Write(data[start:])
	return out.Bytes(), nil
}
