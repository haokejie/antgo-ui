// Package assetbuild compiles AntGo browser sources for both the CLI and the development server.
package assetbuild

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/evanw/esbuild/pkg/api"
)

const (
	sourceDir      = "internal/assetbuild/sources"
	themeSourceDir = "internal/schema/theme/source"
)

type component struct {
	id, client, style string
}

type builder struct {
	root       string
	dev        bool
	components []component
	static     []string
	files      map[string][]byte
	manifest   assets.Manifest
}

func newBuilder(root string, dev bool) (*builder, error) {
	root, err := filepath.EvalSymlinks(root)
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(filepath.Join(root, "components"))
	if err != nil {
		return nil, err
	}
	b := &builder{root: root, dev: dev, files: make(map[string][]byte)}
	b.manifest.Resources = make(map[string]assets.Resource)
	b.components = append(b.components, component{id: "base", style: "internal/browser/base.css"})
	ids := map[string]bool{}
	for _, d := range entries {
		if !d.IsDir() {
			continue
		}
		id := d.Name()
		ids[id] = true
		dir := "components/" + id
		list, err := os.ReadDir(filepath.Join(root, dir))
		if err != nil {
			return nil, err
		}
		c := component{id: id}
		for _, f := range list {
			switch f.Name() {
			case "client.ts":
				c.client = dir + "/client.ts"
			case "style.css":
				c.style = dir + "/style.css"
			}
		}
		b.components = append(b.components, c)
	}
	b.components = append(b.components, component{id: "modal-service", client: "components/modal/service-client.ts"})
	for _, id := range staticIDs {
		if ids[id] {
			b.static = append(b.static, id)
		}
	}
	return b, nil
}

func digest(data []byte) string { return fmt.Sprintf("%x", sha256.Sum256(data)) }

func (b *builder) read(name string) ([]byte, error) { return os.ReadFile(filepath.Join(b.root, name)) }

// Include SSR and protocol changes even when their JavaScript is unchanged.
func (b *builder) fingerprint() (string, error) {
	var names []string
	err := fs.WalkDir(os.DirFS(b.root), ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			switch name {
			case themeSourceDir:
				// tools/web/theme.mjs emits both runtime implementations, which are hashed below.
				return fs.SkipDir
			case "tests", "examples", "cmd", "internal/docsite", "internal/assets/antgo_assets", "tools/web/node_modules", "tools/web/test-results", "tools/web/playwright-report":
				return fs.SkipDir
			}
			if name != "." && strings.HasPrefix(d.Name(), ".") {
				return fs.SkipDir
			}
			if strings.HasPrefix(name, "tools/") && name != "tools/web" {
				return fs.SkipDir
			}
			return nil
		}
		if strings.HasSuffix(name, "_test.go") || name == "internal/assets/antgo_assets_gen.go" {
			return nil
		}
		ext := path.Ext(name)
		if strings.HasSuffix(name, ".test"+ext) {
			return nil
		}
		include := false
		switch {
		case strings.HasPrefix(name, sourceDir+"/"):
			include = true
		case strings.HasPrefix(name, "tools/"):
			include = name == "tools/web/package-lock.json"
		case ext == ".go" || ext == ".templ" || name == "go.mod" || name == "go.sum" || name == "THIRD_PARTY_NOTICES.md":
			include = true
		case strings.HasPrefix(name, "internal/") || strings.HasPrefix(name, "components/"):
			switch ext {
			case ".css", ".ts", ".mts", ".mjs", ".js":
				include = true
			case ".json":
				include = strings.HasPrefix(name, "internal/schema/")
			}
		}
		if include {
			names = append(names, name)
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	slices.Sort(names)
	h := sha256.New()
	fmt.Fprintf(h, "development=%t\n", b.dev)
	for _, n := range names {
		data, err := b.read(n)
		if err != nil {
			return "", err
		}
		fmt.Fprintf(h, "%s\x00%d\x00", n, len(data))
		h.Write(data)
	}
	return fmt.Sprintf("%x", h.Sum(nil))[:16], nil
}

func compileErrors(messages []api.Message) error {
	if len(messages) == 0 {
		return nil
	}
	return fmt.Errorf("esbuild: %s", strings.Join(api.FormatMessages(messages, api.FormatMessagesOptions{Kind: api.ErrorMessage}), "\n"))
}

func (b *builder) transform(name string, src []byte, loader api.Loader) ([]byte, error) {
	opts := api.TransformOptions{Loader: loader, Sourcefile: name, LegalComments: api.LegalCommentsInline, MinifyWhitespace: !b.dev, MinifySyntax: !b.dev, MinifyIdentifiers: !b.dev}
	if loader == api.LoaderTS {
		opts.Target = api.ES2022
		opts.Format = api.FormatIIFE
		if b.dev {
			opts.Sourcemap = api.SourceMapInline
		}
	}
	result := api.Transform(string(src), opts)
	return result.Code, compileErrors(result.Errors)
}

func (b *builder) entry() string {
	var imports []string
	plain := []string{"base"}
	for _, c := range b.components {
		if c.id == "form" {
			plain = append(plain, "form-carrier-static")
		}
	}
	for _, c := range b.components[1:] {
		if c.client == "" {
			plain = append(plain, c.id)
			continue
		}
		imports = append(imports, fmt.Sprintf("%q:()=>import(%q)", c.id, "./"+c.client))
	}
	for _, id := range b.static {
		plain = append(plain, id+"-static")
	}
	ids, _ := json.Marshal(plain)
	return fmt.Sprintf(`import {boot} from "./internal/browser/runtime/index.ts"; export {mount,destroy} from "./internal/browser/runtime/index.ts"; await boot(%q,{%s},%s);`, b.manifest.Build, strings.Join(imports, ","), ids)
}

type metadata struct {
	Inputs  map[string]json.RawMessage
	Outputs map[string]struct {
		EntryPoint string
		Imports    []struct {
			Path, Kind string
			External   bool
		}
	}
}

func (b *builder) bundle(deps string) (metadata, error) {
	opts := api.BuildOptions{
		AbsWorkingDir: b.root, PreserveSymlinks: true, NodePaths: []string{filepath.Join(b.root, deps)},
		Stdin:  &api.StdinOptions{Contents: b.entry(), ResolveDir: b.root, Sourcefile: "antgo-runtime.ts", Loader: api.LoaderTS},
		Outdir: "dist", EntryNames: "runtime-[hash]", ChunkNames: "chunk-[hash]",
		Bundle: true, Splitting: true, Format: api.FormatESModule, Target: api.ES2022, LegalComments: api.LegalCommentsInline,
		MinifyWhitespace: !b.dev, MinifySyntax: !b.dev, MinifyIdentifiers: !b.dev, Metafile: true,
	}
	if b.dev {
		opts.Sourcemap = api.SourceMapInline
	}
	result := api.Build(opts)
	if err := compileErrors(result.Errors); err != nil {
		return metadata{}, err
	}
	var meta metadata
	if err := json.Unmarshal([]byte(result.Metafile), &meta); err != nil {
		return meta, err
	}
	for n := range meta.Inputs {
		if strings.HasPrefix(n, themeSourceDir+"/") {
			return meta, fmt.Errorf("browser import %s must use the generated theme module", n)
		}
		if n == "antgo-runtime.ts" || strings.HasPrefix(n, "components/") || strings.HasPrefix(n, "internal/") || strings.HasPrefix(n, deps+"/") {
			continue
		}
		return meta, fmt.Errorf("browser import outside AntGo sources: %s", n)
	}
	for _, f := range result.OutputFiles {
		b.files[filepath.Base(f.Path)] = f.Contents
	}
	return meta, nil
}

func (m metadata) entry(name string) (string, error) {
	for file, output := range m.Outputs {
		if output.EntryPoint == name {
			return file, nil
		}
	}
	return "", fmt.Errorf("missing browser entry %q", name)
}

func (m metadata) imports(name string) ([]string, error) {
	file, err := m.entry(name)
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	var files []string
	var visit func(string) error
	visit = func(file string) error {
		if seen[file] {
			return nil
		}
		seen[file] = true
		out, ok := m.Outputs[file]
		if !ok {
			return fmt.Errorf("missing output metadata: %s", file)
		}
		for _, dep := range out.Imports {
			if dep.External {
				return fmt.Errorf("external browser dependency: %s", dep.Path)
			}
			if dep.Kind != "dynamic-import" {
				if err := visit(dep.Path); err != nil {
					return err
				}
			}
		}
		files = append(files, path.Base(file))
		return nil
	}
	if err := visit(file); err != nil {
		return nil, err
	}
	return files, nil
}

func (b *builder) compile() error {
	build, err := b.fingerprint()
	if err != nil {
		return err
	}
	b.manifest.Build = build
	protocol, err := b.read("internal/schema/protocol.json")
	if err != nil {
		return err
	}
	var schema struct{ Version int }
	if err := json.Unmarshal(protocol, &schema); err != nil {
		return err
	}
	if schema.Version <= 0 {
		return fmt.Errorf("missing protocol version")
	}
	b.manifest.Protocol = schema.Version
	meta, err := b.bundle(sourceDir)
	if err != nil {
		return err
	}
	runtime, err := meta.entry("antgo-runtime.ts")
	if err != nil {
		return err
	}
	b.manifest.Runtime = path.Base(runtime)
	const diag = "internal/browser/runtime/csp-diagnostics.ts"
	src, err := b.read(diag)
	if err != nil {
		return err
	}
	js, err := b.transform(diag, src, api.LoaderTS)
	if err != nil {
		return err
	}
	b.manifest.CSPDiagnostics = "csp-diagnostics-" + digest(js)[:12] + ".js"
	b.files[b.manifest.CSPDiagnostics] = js
	for _, c := range b.components {
		r := assets.Resource{JS: []string{}, CSS: []string{}, Imports: []string{}}
		if c.id != "base" {
			r.Imports = []string{"base"}
		}
		if c.style != "" {
			src, err := b.read(c.style)
			if err != nil {
				return err
			}
			css, err := b.style(c.id, c.style, string(src))
			if err != nil {
				return err
			}
			r.CSS = []string{css}
		}
		if c.client != "" {
			r.JS, err = meta.imports(c.client)
			if err != nil {
				return err
			}
		}
		b.manifest.Resources[c.id] = r
	}
	if err := b.staticStyles(); err != nil {
		return err
	}
	const notice = "THIRD_PARTY_NOTICES.md"
	b.files[notice], err = b.read(notice)
	if err != nil {
		return err
	}
	b.manifest.Files = make(map[string]string, len(b.files))
	for n, data := range b.files {
		b.manifest.Files[n] = digest(data)
	}
	data, err := json.MarshalIndent(b.manifest, "", "  ")
	if err != nil {
		return err
	}
	b.files["manifest.json"] = append(data, '\n')
	return nil
}
