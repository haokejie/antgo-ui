package gendocs

import (
	"bytes"
	"cmp"
	"fmt"
	"go/ast"
	"go/format"
	"go/token"
	"maps"
	"path/filepath"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/reference"
)

func exprName(expr ast.Expr) string {
	switch x := expr.(type) {
	case *ast.Ident:
		return x.Name
	case *ast.StarExpr:
		return exprName(x.X)
	case *ast.IndexExpr:
		return exprName(x.X)
	case *ast.IndexListExpr:
		return exprName(x.X)
	}
	return ""
}

func typeArgs(st *ast.TypeSpec) []string {
	var args []string
	if st.TypeParams != nil {
		for _, f := range st.TypeParams.List {
			for _, id := range f.Names {
				args = append(args, id.Name)
			}
		}
	}
	return args
}

func (p *referenceSpec) apiDir() string {
	dir := filepath.Join("components", p.Package)
	if p.Package == "icons" {
		dir = "icons"
	}
	return dir
}

func (p *referenceSpec) collectAPI(common map[string]string) error {
	fs, types, constants, err := readAPISource(p.apiDir(), p.Package)
	if err != nil {
		return err
	}
	targets := map[string]string{}
	used := map[string]bool{}
	for _, name := range slices.Sorted(maps.Keys(constants)) {
		enum := reference.Enum{Name: p.Package + "." + name}
		for _, val := range constants[name] {
			enum.Values = append(enum.Values, reference.Value{Name: p.Package + "." + val.name, Value: val.value, Description: val.doc})
		}
		p.Enums = append(p.Enums, enum)
		targets[name] = "#enum-" + name
	}
	// A type alias can bind part of a generic type, e.g. cascader.Props[K] = props[K, []K].
	for _, name := range slices.Sorted(maps.Keys(types)) {
		if !ast.IsExported(name) {
			continue
		}
		def := types[name]
		origin := def
		subst := map[string]string{}
		if key := exprName(def.Type); key != "" && types[key] != nil {
			origin = types[key]
			var indices []ast.Expr
			switch v := def.Type.(type) {
			case *ast.IndexExpr:
				indices = []ast.Expr{v.Index}
			case *ast.IndexListExpr:
				indices = v.Indices
			}
			for i, k := range typeArgs(origin) {
				if i < len(indices) {
					var b bytes.Buffer
					if err := format.Node(&b, fs, indices[i]); err != nil {
						return err
					}
					subst[k] = b.String()
				}
			}
		}
		st, ok := origin.Type.(*ast.StructType)
		if !ok {
			continue
		}
		table := reference.Table{Name: p.Package + "." + name, ID: p.Slug + "-type-" + strings.ToLower(name)}
		if name == "Props" {
			table.ID = p.Slug + "-props"
		}
		if anchor := p.Anchors[name]; anchor != "" {
			table.ID = anchor
		}
		if args := typeArgs(def); len(args) > 0 {
			table.Name += "[" + strings.Join(args, ", ") + "]"
		}
		seen := map[string]bool{}
		var collect func(string, *ast.StructType) error
		collect = func(owner string, st *ast.StructType) error {
			var embedded []string
			for _, f := range st.Fields.List {
				names := f.Names
				if len(names) == 0 {
					k := exprName(f.Type)
					if local := types[k]; local != nil {
						if _, ok := local.Type.(*ast.StructType); ok {
							embedded = append(embedded, k)
							continue
						}
					}
					if sel, ok := f.Type.(*ast.SelectorExpr); ok {
						names = []*ast.Ident{sel.Sel}
					}
				}
				for _, id := range names {
					key := id.Name
					if !id.IsExported() || seen[key] {
						continue
					}
					seen[key] = true
					used[name+"."+key] = true
					used[owner+"."+key] = true
					desc := cmp.Or(p.Fields[name+"."+key], p.Fields[owner+"."+key], p.Fields[key], common[key], fieldDescription(key, f.Doc, f.Comment))
					if len(f.Names) == 0 {
						desc = "嵌入的配置字段可直接使用，详见对应组件的 API。"
					}
					if desc == "" {
						return fmt.Errorf("missing field description %s.%s", owner, key)
					}
					row := reference.Field{Name: key, Description: desc, Default: cmp.Or(p.Defaults[name+"."+key], p.Defaults[owner+"."+key])}
					var err error
					row.Type, err = qualifiedType(fs, f.Type, types, p.Package, subst)
					if err != nil {
						return err
					}
					if key == "RenderMode" {
						row.Type = "antgo.RenderMode"
						row.Default = cmp.Or(row.Default, "继承，根默认 Auto")
					}
					table.Fields = append(table.Fields, row)
				}
			}
			for _, k := range embedded {
				if err := collect(k, types[k].Type.(*ast.StructType)); err != nil {
					return err
				}
			}
			return nil
		}
		if err := collect(origin.Name.Name, st); err != nil {
			return err
		}
		if len(table.Fields) > 0 {
			if strings.HasSuffix(name, "Props") || name == "Args" {
				// Put component-specific behavior before common DOM and styling parameters.
				slices.SortStableFunc(table.Fields, func(a, b reference.Field) int { return fieldGroup(a.Name) - fieldGroup(b.Name) })
			}
			if name == "Props" && len(p.First) > 0 {
				order := map[string]int{}
				for i, key := range p.First {
					if !seen[key] {
						return fmt.Errorf("unknown Props field %s", key)
					}
					order[key] = i - len(p.First)
				}
				slices.SortStableFunc(table.Fields, func(a, b reference.Field) int { return order[a.Name] - order[b.Name] })
			}
			targets[name] = "#" + table.ID
			p.Tables = append(p.Tables, table)
		}
	}
	primary := cmp.Or(p.Primary, "Props")
	rank := func(t reference.Table) int {
		name, _, _ := strings.Cut(t.Name, "[")
		if name == p.Package+"."+primary {
			return 0
		}
		if strings.HasSuffix(name, "Props") {
			return 1
		}
		return 2
	}
	slices.SortStableFunc(p.Tables, func(a, b reference.Table) int { return rank(a) - rank(b) })
	if len(p.Tables) == 0 || rank(p.Tables[0]) != 0 {
		return fmt.Errorf("missing %s", primary)
	}
	for _, t := range p.Tables {
		for i, f := range t.Fields {

			for _, part := range strings.FieldsFunc(f.Type, func(r rune) bool { return strings.ContainsRune(" [](),*{}", r) }) {
				if name, ok := strings.CutPrefix(part, p.Package+"."); ok && targets[name] != "" {
					t.Fields[i].Target = targets[name]
					break
				}
			}
		}
	}
	for name, anchor := range p.Anchors {
		if targets[name] != "#"+anchor {
			return fmt.Errorf("unknown table %s for anchor %s", name, anchor)
		}
	}
	for key := range p.Defaults {
		if !used[key] {
			return fmt.Errorf("default for unknown field %s", key)
		}
	}
	return nil
}

func qualifiedType(fs *token.FileSet, expr ast.Expr, types map[string]*ast.TypeSpec, pkg string, subst map[string]string) (string, error) {
	// Restore every identifier because the same AST can back multiple aliases.
	original := map[*ast.Ident]string{}
	ast.Inspect(expr, func(n ast.Node) bool {
		switch v := n.(type) {
		case *ast.SelectorExpr:
			return false
		case *ast.Ident:
			if replacement := subst[v.Name]; replacement != "" {
				original[v] = v.Name
				v.Name = replacement
			} else if types[v.Name] != nil {
				original[v] = v.Name
				v.Name = pkg + "." + v.Name
			}
		}
		return true
	})
	var b bytes.Buffer
	err := format.Node(&b, fs, expr)
	for id, name := range original {
		id.Name = name
	}
	return b.String(), err
}

func fieldGroup(name string) int {
	switch name {
	case "Value", "DefaultValue", "Checked", "DefaultChecked", "Bind", "Items", "Options", "Columns", "DataSource", "Title", "Content", "Open", "Type", "Mode", "Current", "PageSize", "FileList", "DefaultFileList", "Action", "Size", "Shape", "Count", "Src", "Percent", "Status", "Placement", "Orientation", "Span", "Gutter", "Disabled", "Loading":
		return 0
	case "ID", "Class", "ClassName", "RootClass", "Style", "RootStyle", "PrefixCls", "Attrs", "Ref", "Key", "ClassNames", "Styles", "ResolveSemantic", "Events", "TabIndex":
		return 3
	}
	if strings.HasPrefix(name, "On") {
		return 2
	}
	return 1
}
