// Package assets serves only files listed in the generated, content-addressed manifest.
package assets

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"sync"
	"time"
)

type Resource struct {
	JS      []string `json:"js"`
	CSS     []string `json:"css"`
	Imports []string `json:"imports"`
}
type Manifest struct {
	Build          string              `json:"build"`
	Protocol       int                 `json:"protocol"`
	Runtime        string              `json:"runtime"`
	CSPDiagnostics string              `json:"cspDiagnostics"`
	Resources      map[string]Resource `json:"resources"`
	Files          map[string]string   `json:"files"`
}
type Bundle struct {
	manifest  Manifest
	files     map[string][]byte
	integrity map[string]string
	gzip      map[string]func() []byte
}

func Load() (*Bundle, error) {
	files, err := source()
	if err != nil {
		return nil, err
	}
	return load(files)
}

func load(files fs.FS) (*Bundle, error) {
	raw, err := fs.ReadFile(files, "manifest.json")
	if err != nil {
		return nil, fmt.Errorf("antgo manifest: %w", err)
	}
	var m Manifest
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&m); err != nil {
		return nil, fmt.Errorf("antgo manifest: %w", err)
	}
	if m.Protocol != protocol.Version || len(m.Build) != 16 || m.Runtime == "" {
		return nil, fmt.Errorf("antgo: unsupported asset manifest")
	}
	b := &Bundle{manifest: m, files: make(map[string][]byte), integrity: make(map[string]string), gzip: make(map[string]func() []byte)}
	for name, digest := range m.Files {
		if !fs.ValidPath(name) || path.Base(name) != name {
			return nil, fmt.Errorf("antgo: invalid manifest path %q", name)
		}
		data, err := fs.ReadFile(files, name)
		if err != nil {
			return nil, err
		}
		hash := sha256.Sum256(data)
		if hex.EncodeToString(hash[:]) != digest {
			return nil, fmt.Errorf("antgo: asset checksum mismatch: %s", name)
		}
		b.files[name] = data
		b.integrity[name] = "sha256-" + base64.StdEncoding.EncodeToString(hash[:])
		if production && len(data) >= 1024 {
			b.gzip[name] = sync.OnceValue(func() []byte { return compressed(data) })
		}
	}
	if _, ok := b.files[m.Runtime]; !ok {
		return nil, fmt.Errorf("antgo: missing runtime")
	}
	if _, ok := b.files[m.CSPDiagnostics]; !ok {
		return nil, fmt.Errorf("antgo: missing CSP diagnostics")
	}
	for id, resource := range m.Resources {
		for _, name := range append(append([]string{}, resource.JS...), resource.CSS...) {
			if _, ok := b.files[name]; !ok {
				return nil, fmt.Errorf("antgo: missing asset %q for %s", name, id)
			}
		}
		for _, dependency := range resource.Imports {
			if _, ok := m.Resources[dependency]; !ok {
				return nil, fmt.Errorf("antgo: missing resource dependency %s", dependency)
			}
		}
	}
	if _, err := b.Resolve(allResourceIDs(m)); err != nil {
		return nil, err
	}
	return b, nil
}
func allResourceIDs(m Manifest) []string {
	ids := make([]string, 0, len(m.Resources))
	for id := range m.Resources {
		ids = append(ids, id)
	}
	return ids
}
func (b *Bundle) Build() string          { return b.manifest.Build }
func (b *Bundle) Runtime() string        { return b.manifest.Runtime }
func (b *Bundle) CSPDiagnostics() string { return b.manifest.CSPDiagnostics }
func (b *Bundle) Resolve(ids []string) ([]string, error) {
	var ordered []string
	seen := map[string]bool{}
	visiting := map[string]bool{}
	var visit func(string) error
	visit = func(id string) error {
		if visiting[id] {
			return fmt.Errorf("antgo: resource cycle at %q", id)
		}
		if seen[id] {
			return nil
		}
		r, ok := b.manifest.Resources[id]
		if !ok {
			return fmt.Errorf("antgo: unknown resource %q", id)
		}
		visiting[id] = true
		for _, d := range r.Imports {
			if err := visit(d); err != nil {
				return err
			}
		}
		delete(visiting, id)
		seen[id] = true
		ordered = append(ordered, id)
		return nil
	}
	for _, id := range ids {
		if err := visit(id); err != nil {
			return nil, err
		}
	}
	return ordered, nil
}
func (b *Bundle) Resource(id string) Resource {
	r := b.manifest.Resources[id]
	return Resource{JS: append([]string{}, r.JS...), CSS: append([]string{}, r.CSS...), Imports: append([]string{}, r.Imports...)}
}
func (b *Bundle) URL(prefix, name string) string { return prefix + b.manifest.Build + "/" + name }
func (b *Bundle) Integrity(name string) string {
	return b.integrity[name]
}
func (b *Bundle) Describe(prefix string, ids []string) ([]protocol.Resource, error) {
	ordered, err := b.Resolve(ids)
	if err != nil {
		return nil, err
	}
	resources := make([]protocol.Resource, 0, len(ordered))
	for _, id := range ordered {
		source := b.Resource(id)
		resource := protocol.Resource{Id: id, Build: b.Build(), Imports: source.Imports, Js: []protocol.Asset{}, Css: []protocol.Asset{}}
		for _, name := range source.JS {
			resource.Js = append(resource.Js, protocol.Asset{Url: b.URL(prefix, name), Sha256: b.manifest.Files[name]})
		}
		for _, name := range source.CSS {
			resource.Css = append(resource.Css, protocol.Asset{Url: b.URL(prefix, name), Sha256: b.manifest.Files[name]})
		}
		resources = append(resources, resource)
	}
	return resources, nil
}
func (b *Bundle) Handler(prefix string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		base := prefix + b.manifest.Build + "/"
		if !strings.HasPrefix(r.URL.Path, base) {
			http.NotFound(w, r)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, base)
		data, ok := b.files[name]
		if !ok {
			http.NotFound(w, r)
			return
		}
		// nosniff 要求脚本和样式使用正确的 MIME 类型，宿主系统的扩展名表可能缺失或被覆盖。
		switch path.Ext(name) {
		case ".js":
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case ".css":
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case ".md":
			w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
		}
		tag := b.manifest.Files[name]
		if encoded := b.gzip[name]; encoded != nil {
			w.Header().Add("Vary", "Accept-Encoding")
			if r.Header.Get("Range") == "" && acceptsGzip(r.Header.Values("Accept-Encoding")) {
				data = encoded()
				tag += "-gzip"
				w.Header().Set("Content-Encoding", "gzip")
			}
		}
		w.Header().Set("ETag", `"`+tag+`"`)
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
	})
}
