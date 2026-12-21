package gendocs

import (
	"bytes"
	"cmp"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/format"
	"go/parser"
	"go/token"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/reference"
)

const docsDir = "internal/docsite"

type referenceSpec struct {
	Primary string
	reference.Page
	Fields, Defaults, Anchors map[string]string
	First                     []string
}

func readJSON(path string, dst any) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err = dec.Decode(dst); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	if dec.Decode(new(any)) != io.EOF {
		return fmt.Errorf("%s: unexpected trailing data", path)
	}
	return nil
}

var groups = []string{"通用", "布局", "导航", "数据录入", "数据展示", "反馈", "其他"}
var slugPattern = regexp.MustCompile(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)

// The directory owns its examples, prose and API metadata. Only the imports,
// ordered navigation and typed functions are shared between component pages.
func Generate(c *Cache) error {
	var common map[string]string
	const commonFile = docsDir + "/reference/common.json"
	if err := readJSON(commonFile, &common); err != nil {
		return err
	}
	mod, err := os.ReadFile("go.mod")
	if err != nil {
		return err
	}
	module := strings.Fields(string(mod))[1]
	entries, err := os.ReadDir(docsDir + "/components")
	if err != nil {
		return err
	}
	var pages []reference.Page
	for _, dir := range entries {
		if !dir.IsDir() || strings.HasPrefix(dir.Name(), ".") {
			continue
		}
		slug := dir.Name()
		folder := docsDir + "/components/" + slug
		var spec referenceSpec
		if err := readJSON(folder+"/reference.json", &spec); err != nil {
			return err
		}
		if !slugPattern.MatchString(slug) || spec.Slug != slug || !token.IsIdentifier(spec.Package) || !slices.Contains(groups, spec.Group) || spec.Order < 1 || spec.Name == "" || spec.Subtitle == "" || spec.Description == "" || spec.When == "" || len(spec.Examples) == 0 || spec.Columns < 1 || spec.Columns > 2 {
			return fmt.Errorf("invalid component metadata in %s", folder)
		}
		if _, err = os.Stat(folder + "/index.templ"); err != nil {
			return err
		}
		key, err := fingerprint(module, commonFile, folder+"/reference.json", folder+"/*.go", folder+"/demo.css", folder+"/demo.js", folder+"/page.css", folder+"/page.js", spec.apiDir()+"/*.go")
		if err != nil {
			return err
		}
		data, err := c.Build(folder+"/reference_gen.json", key, func() ([]byte, error) {
			if err := spec.collectAPI(common); err != nil {
				return nil, err
			}
			if err := spec.examples(folder, module); err != nil {
				return nil, err
			}
			var b bytes.Buffer
			enc := json.NewEncoder(&b)
			enc.SetEscapeHTML(false)
			if err := enc.Encode(spec.Page); err != nil {
				return nil, err
			}
			return b.Bytes(), nil
		})
		if err != nil {
			return fmt.Errorf("%s: %w", slug, err)
		}
		var p reference.Page
		if err = json.Unmarshal(data, &p); err != nil {
			return err
		}
		pages = append(pages, p)
	}
	if len(pages) == 0 {
		return fmt.Errorf("no component documentation")
	}
	return register(c, module, pages)
}

func (spec *referenceSpec) examples(folder, module string) error {
	sources, err := parseExamples(folder)
	if err != nil {
		return err
	}
	for i := range spec.Examples {
		e := &spec.Examples[i]
		fn := sources.examples[e.Key]
		if fn == nil || e.Title == "" || e.Description == "" {
			return fmt.Errorf("missing or repeated demo or description %q", e.Key)
		}
		delete(sources.examples, e.Key)
		e.Function = fn.Name.Name
		switch fn.Type.Params.NumFields() {
		case 0:
			e.Kind = "render"
		case 1:
			e.Kind = "withContents"
		case 2:
			e.Kind = "register"
		default:
			return fmt.Errorf("invalid demo signature %s", e.Key)
		}
		e.Code, err = sources.snippet(fn, module)
		if err != nil {
			return fmt.Errorf("%s: %w", e.Key, err)
		}
	}
	for key := range sources.examples {
		return fmt.Errorf("unlisted demo %q", key)
	}
	for file, out := range map[string]*string{"demo.css": &spec.CSS, "demo.js": &spec.JS, "page.css": &spec.PageCSS, "page.js": &spec.PageJS} {
		b, err := os.ReadFile(filepath.Join(folder, file))
		if err != nil && !os.IsNotExist(err) {
			return err
		}
		*out = string(b)
	}
	return nil
}

func register(c *Cache, module string, pages []reference.Page) error {
	var imports, registry, examples, nav bytes.Buffer
	slices.SortFunc(pages, func(a, b reference.Page) int {
		return cmp.Or(cmp.Compare(slices.Index(groups, a.Group), slices.Index(groups, b.Group)), cmp.Compare(a.Order, b.Order))
	})
	for i, p := range pages {
		if i == 0 || p.Group != pages[i-1].Group {
			if i > 0 {
				nav.WriteString("}},\n")
			}
			fmt.Fprintf(&nav, "{%q, []componentPage{\n", p.Group)
		} else if pages[i-1].Order == p.Order {
			return fmt.Errorf("duplicate navigation position %s/%d for %s and %s", p.Group, p.Order, p.Slug, pages[i-1].Slug)
		}
		alias := "demo" + strings.ReplaceAll(p.Slug, "-", "_")
		fmt.Fprintf(&imports, "%s %q\n", alias, module+"/"+docsDir+"/components/"+p.Slug)
		fmt.Fprintf(&registry, "{%q, %s.Article},\n", p.Slug, alias)
		fmt.Fprintf(&nav, "{%q, %q},\n", "/components/"+p.Slug, p.Name+" "+p.Subtitle)
		for _, e := range p.Examples {
			fmt.Fprintf(&examples, "%q: {%s: %s.%s},\n", p.Slug+"-demo-"+e.Key, e.Kind, alias, e.Function)
		}
	}
	nav.WriteString("}},\n")
	source := fmt.Sprintf("// Code generated by go tool antgo generate. DO NOT EDIT.\n\npackage docsite\n\nimport (\n%s)\n\nvar componentGroups = []pageGroup{\n%s}\n\nvar componentRegistry = []componentRegistration{\n%s}\n\nvar showcaseFactories = map[string]exampleFactory{\n%s}\n", &imports, &nav, &registry, &examples)
	_, err := c.Build(docsDir+"/showcase_gen.go", source, func() ([]byte, error) { return format.Source([]byte(source)) })
	return err
}

type exampleSources struct {
	fs           *token.FileSet
	examples     map[string]*ast.FuncDecl
	declarations map[string]ast.Decl
	methods      map[string][]ast.Decl
	imports      map[ast.Decl]map[string]string
}

func parseExamples(folder string) (*exampleSources, error) {
	s := &exampleSources{token.NewFileSet(), map[string]*ast.FuncDecl{}, map[string]ast.Decl{}, map[string][]ast.Decl{}, map[ast.Decl]map[string]string{}}
	paths, err := filepath.Glob(folder + "/*.go")
	if err != nil {
		return nil, err
	}
	for _, path := range paths {
		if strings.HasSuffix(path, "_test.go") || strings.HasSuffix(path, "_templ.go") {
			continue
		}
		file, err := parser.ParseFile(s.fs, path, nil, parser.ParseComments)
		if err != nil {
			return nil, err
		}
		imports := map[string]string{}
		for _, im := range file.Imports {
			pkg, err := strconv.Unquote(im.Path.Value)
			if err != nil {
				return nil, err
			}
			name, alias := filepath.Base(pkg), ""
			if strings.HasPrefix(name, "v") {
				if _, err := strconv.Atoi(name[1:]); err == nil {
					name = filepath.Base(filepath.Dir(pkg))
				}
			}
			if im.Name != nil {
				name = im.Name.Name
				alias = name + " "
			}
			imports[name] = alias + im.Path.Value
		}
		for _, d := range file.Decls {
			s.imports[d] = imports
			switch v := d.(type) {
			case *ast.FuncDecl:
				if v.Recv != nil {
					name := exprName(v.Recv.List[0].Type)
					s.methods[name] = append(s.methods[name], d)
					continue
				}
				s.declarations[v.Name.Name] = d
				if text, ok := strings.CutPrefix(v.Doc.Text(), "Demo: "); ok {
					key := strings.TrimSpace(text)
					if s.examples[key] != nil || !v.Name.IsExported() {
						return nil, fmt.Errorf("%s: duplicate or private example %s", path, key)
					}
					s.examples[key] = v
					v.Doc = nil
				}
			case *ast.GenDecl:
				for _, spec := range v.Specs {
					switch x := spec.(type) {
					case *ast.ValueSpec:
						for _, name := range x.Names {
							s.declarations[name.Name] = d
						}
					case *ast.TypeSpec:
						s.declarations[x.Name.Name] = d
					}
				}
			}
		}
	}
	return s, nil
}

// Collect the example's transitive package declarations without copying unrelated
// examples. Selectors, struct field keys and function locals are not dependencies.
func (s *exampleSources) snippet(entry *ast.FuncDecl, module string) (string, error) {
	used := map[ast.Decl]bool{}
	imports := map[string]string{}
	var list []ast.Decl
	var visit func(ast.Decl)
	visit = func(d ast.Decl) {
		if d == nil || used[d] {
			return
		}
		used[d] = true
		list = append(list, d)
		skip := map[*ast.Ident]bool{}
		ast.Inspect(d, func(node ast.Node) bool {
			switch n := node.(type) {
			case *ast.SelectorExpr:
				skip[n.Sel] = true
				if id, ok := n.X.(*ast.Ident); ok && id.Obj == nil && s.imports[d][id.Name] != "" {
					imports[id.Name] = s.imports[d][id.Name]
					return false
				}
			case *ast.KeyValueExpr:
				if id, ok := n.Key.(*ast.Ident); ok && id.Obj == nil && s.declarations[id.Name] == nil {
					skip[id] = true
				}
			case *ast.Ident:
				if skip[n] || n.Name == "_" {
					break
				}
				decl := s.declarations[n.Name]
				if decl == nil {
					break
				}
				if n.Obj != nil && n.Obj.Pos() != token.NoPos && (n.Obj.Pos() < decl.Pos() || n.Obj.Pos() > decl.End()) {
					break
				}
				visit(decl)
				for _, method := range s.methods[n.Name] {
					visit(method)
				}
			}
			return true
		})
	}
	visit(entry)
	var out bytes.Buffer
	out.WriteString("package example\n\nimport (\n")
	var paths []string
	for _, path := range imports {
		paths = append(paths, strings.Replace(path, `"`+module, `"example.com/shop/internal/antgo`, 1))
	}
	slices.Sort(paths)
	for _, path := range paths {
		fmt.Fprintln(&out, path)
	}
	out.WriteString(")\n")
	for _, d := range list {
		out.WriteString("\n")
		if err := format.Node(&out, s.fs, d); err != nil {
			return "", err
		}
		out.WriteString("\n")
	}
	b, err := format.Source(out.Bytes())
	return string(b), err
}
