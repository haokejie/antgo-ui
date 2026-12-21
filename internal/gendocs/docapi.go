package gendocs

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"path/filepath"
	"strconv"
	"strings"
)

type apiConstant struct{ name, value, doc string }

func fieldDescription(name string, groups ...*ast.CommentGroup) string {
	var text []string
	for _, g := range groups {
		if g != nil {
			text = append(text, strings.TrimSpace(g.Text()))
		}
	}
	return strings.TrimPrefix(strings.Join(text, " "), name+" ")
}

func readAPISource(dir, pkg string) (*token.FileSet, map[string]*ast.TypeSpec, map[string][]apiConstant, error) {
	fs := token.NewFileSet()
	specs := map[string]*ast.TypeSpec{}
	constants := map[string][]apiConstant{}
	files, err := filepath.Glob(filepath.Join(dir, "*.go"))
	if err != nil {
		return nil, nil, nil, err
	}
	for _, path := range files {
		if strings.HasSuffix(path, "_test.go") || strings.HasSuffix(path, "_templ.go") {
			continue
		}
		file, err := parser.ParseFile(fs, path, nil, parser.ParseComments|parser.SkipObjectResolution)
		if err != nil {
			return nil, nil, nil, err
		}
		if file.Name.Name != pkg {
			return nil, nil, nil, fmt.Errorf("%s: unexpected package %q", path, file.Name.Name)
		}
		for _, decl := range file.Decls {
			group, ok := decl.(*ast.GenDecl)
			if !ok {
				continue
			}
			for _, item := range group.Specs {
				switch v := item.(type) {
				case *ast.TypeSpec:
					specs[v.Name.Name] = v
				case *ast.ValueSpec:
					kind, ok := v.Type.(*ast.Ident)
					if group.Tok != token.CONST || !ok || !kind.IsExported() {
						continue
					}
					for i, id := range v.Names {
						if !id.IsExported() {
							continue
						}
						if len(v.Values) != len(v.Names) {
							return nil, nil, nil, fmt.Errorf("%s: expected one value per constant", id.Name)
						}
						if selector, ok := v.Values[i].(*ast.SelectorExpr); ok {
							constants[kind.Name] = append(constants[kind.Name], apiConstant{id.Name, exprName(selector.X) + "." + selector.Sel.Name, fieldDescription(id.Name, v.Doc, v.Comment)})
							continue
						}
						literal, ok := v.Values[i].(*ast.BasicLit)
						if !ok || literal.Kind != token.STRING {
							continue
						}
						value, err := strconv.Unquote(literal.Value)
						if err != nil {
							return nil, nil, nil, err
						}
						constants[kind.Name] = append(constants[kind.Name], apiConstant{id.Name, value, fieldDescription(id.Name, v.Doc, v.Comment)})
					}
				}
			}
		}
	}
	return fs, specs, constants, nil
}
