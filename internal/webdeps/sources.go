package webdeps

import (
	"fmt"
	"path"
	"slices"
	"strings"

	"github.com/evanw/esbuild/pkg/api"
)

// Sources contains only in-memory JavaScript modules from verified archives.
type Sources struct{ files map[string]string }

const namespace = "antgo-dep"

func IsInput(name string) bool { return strings.HasPrefix(name, namespace+":") }

func (s *Sources) CalendarLocales() []string {
	var names []string
	for item := range s.files {
		if path.Dir(item) == "dayjs/esm/locale" {
			names = append(names, path.Base(item))
		}
	}
	slices.Sort(names)
	return names
}

// Keep the import surface explicit. In particular, resolving a bare import
// must never fall through to a local or ancestor node_modules directory.
func (s *Sources) resolve(specifier, importer string) (string, error) {
	var key string
	switch {
	case strings.HasPrefix(specifier, "./") || strings.HasPrefix(specifier, "../"):
		pkg, _, _ := strings.Cut(importer, "/")
		key = path.Join(path.Dir(importer), specifier)
		if !strings.HasPrefix(key, pkg+"/") {
			return "", fmt.Errorf("import %q leaves package %s", specifier, pkg)
		}
	case specifier == "scroll-into-view-if-needed" || specifier == "compute-scroll-into-view":
		key = specifier + "/dist/index.js"
	case specifier == "unicode-segmenter/grapheme":
		key = specifier + ".js"
	case strings.HasPrefix(specifier, "dayjs/esm/"):
		key = specifier
	default:
		return "", fmt.Errorf("undeclared browser import %q", specifier)
	}
	for _, candidate := range []string{key, key + ".js", key + "/index.js"} {
		if _, ok := s.files[candidate]; ok {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("missing locked web module %q (from %s)", specifier, importer)
}

// Virtual paths keep both source maps and content hashes independent of the
// user's cache directory. Relative application imports use esbuild as usual.
func (s *Sources) Plugin() api.Plugin {
	return api.Plugin{Name: namespace, Setup: func(b api.PluginBuild) {
		resolve := func(a api.OnResolveArgs) (api.OnResolveResult, error) {
			if a.Kind == api.ResolveEntryPoint {
				return api.OnResolveResult{}, nil
			}
			key, err := s.resolve(a.Path, a.Importer)
			if err != nil {
				return api.OnResolveResult{}, err
			}
			return api.OnResolveResult{Path: key, Namespace: namespace}, nil
		}
		b.OnResolve(api.OnResolveOptions{Filter: ".*", Namespace: namespace}, resolve)
		b.OnResolve(api.OnResolveOptions{Filter: "^[^./]"}, resolve)
		b.OnLoad(api.OnLoadOptions{Filter: ".*", Namespace: namespace}, func(a api.OnLoadArgs) (api.OnLoadResult, error) {
			data := s.files[a.Path]
			return api.OnLoadResult{Contents: &data, Loader: api.LoaderJS}, nil
		})
	}}
}
