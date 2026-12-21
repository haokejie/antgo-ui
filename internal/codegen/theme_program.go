package codegen

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/dop251/goja/ast"
	"github.com/dop251/goja/parser"
)

// The theme evaluator implements a deliberately small expression language.
// Compile the same local rules used by the browser, rejecting unsupported
// syntax at generation time rather than running application JS on the server.
type themeCompiler struct{ err error }
type instruction = []any

func compileTheme(source string) ([]byte, error) {
	body, names, found := strings.Cut(source, "\nexport {")
	if !found || !strings.HasSuffix(strings.TrimSpace(names), "};") {
		return nil, fmt.Errorf("theme: missing ESM exports")
	}
	exports := map[string]string{}
	for _, part := range strings.Split(strings.TrimSuffix(strings.TrimSpace(names), "};"), ",") {
		fields := strings.Fields(part)
		switch {
		case len(fields) == 1:
			exports[fields[0]] = fields[0]
		case len(fields) == 3 && fields[1] == "as":
			exports[fields[2]] = fields[0]
		default:
			return nil, fmt.Errorf("theme: unexpected export %q", part)
		}
	}
	file, err := parser.ParseFile(nil, "theme.js", body, 0, parser.WithDisableSourceMaps)
	if err != nil {
		return nil, err
	}
	c := new(themeCompiler)
	statements := c.statements(file.Body)
	if c.err != nil {
		return nil, c.err
	}
	return json.Marshal(map[string]any{"version": 1, "exports": exports, "statements": statements})
}

func (c *themeCompiler) unsupported(n any) instruction {
	if c.err == nil {
		c.err = fmt.Errorf("theme: unsupported syntax %T", n)
	}
	return nil
}
func literal(v any) instruction { return instruction{"lit", v} }
func (c *themeCompiler) key(p *ast.PropertyKeyed) instruction {
	if !p.Computed {
		if n, ok := p.Key.(*ast.Identifier); ok {
			return literal(n.Name.String())
		}
	}
	return c.expr(p.Key)
}
func (c *themeCompiler) pattern(n ast.Expression) instruction {
	switch p := n.(type) {
	case *ast.Identifier:
		return instruction{"name", p.Name.String()}
	case *ast.ObjectPattern:
		items := instruction{}
		for _, prop := range p.Properties {
			switch v := prop.(type) {
			case *ast.PropertyShort:
				if v.Initializer != nil {
					return c.unsupported(v)
				}
				items = append(items, instruction{"field", v.Name.Name.String(), c.pattern(&v.Name)})
			case *ast.PropertyKeyed:
				key := c.key(v)
				if len(key) != 2 || key[0] != "lit" {
					return c.unsupported(v)
				}
				items = append(items, instruction{"field", key[1], c.pattern(v.Value)})
			default:
				return c.unsupported(prop)
			}
		}
		if p.Rest != nil {
			rest, ok := p.Rest.(*ast.Identifier)
			if !ok {
				return c.unsupported(p.Rest)
			}
			items = append(items, instruction{"rest", rest.Name.String(), c.pattern(rest)})
		}
		return instruction{"object", items}
	}
	return c.unsupported(n)
}
func (c *themeCompiler) function(params *ast.ParameterList, body ast.ConciseBody) instruction {
	if params.Rest != nil {
		return c.unsupported(params.Rest)
	}
	args := instruction{}
	for _, p := range params.List {
		var initial instruction
		if p.Initializer != nil {
			initial = c.expr(p.Initializer)
		}
		args = append(args, instruction{c.pattern(p.Target), initial})
	}
	switch b := body.(type) {
	case *ast.ExpressionBody:
		return instruction{"fn", args, instruction{instruction{"return", c.expr(b.Expression)}}}
	case *ast.BlockStatement:
		return instruction{"fn", args, c.statements(b.List)}
	}
	return c.unsupported(body)
}
func (c *themeCompiler) expressions(args []ast.Expression) instruction {
	list := make(instruction, len(args))
	for i, a := range args {
		list[i] = c.expr(a)
	}
	return list
}
func (c *themeCompiler) expr(node ast.Expression) instruction {
	switch n := node.(type) {
	case nil:
		return instruction{"undefined"}
	case *ast.Identifier:
		return instruction{"var", n.Name.String()}
	case *ast.NullLiteral:
		return literal(nil)
	case *ast.NumberLiteral:
		return literal(n.Value)
	case *ast.BooleanLiteral:
		return literal(n.Value)
	case *ast.StringLiteral:
		return literal(n.Value.String())
	case *ast.DotExpression:
		return instruction{"get", c.expr(n.Left), literal(n.Identifier.Name.String())}
	case *ast.BracketExpression:
		return instruction{"get", c.expr(n.Left), c.expr(n.Member)}
	case *ast.ArrayLiteral:
		return instruction{"array", c.expressions(n.Value)}
	case *ast.ObjectLiteral:
		pairs := instruction{}
		for _, val := range n.Value {
			switch p := val.(type) {
			case *ast.SpreadElement:
				pairs = append(pairs, instruction{nil, c.expr(p.Expression)})
			case *ast.PropertyShort:
				pairs = append(pairs, instruction{literal(p.Name.Name.String()), c.expr(&p.Name)})
			case *ast.PropertyKeyed:
				pairs = append(pairs, instruction{c.key(p), c.expr(p.Value)})
			default:
				return c.unsupported(val)
			}
		}
		return instruction{"object", pairs}
	case *ast.FunctionLiteral:
		return c.function(n.ParameterList, n.Body)
	case *ast.ArrowFunctionLiteral:
		return c.function(n.ParameterList, n.Body)
	case *ast.CallExpression:
		return instruction{"call", c.expr(n.Callee), c.expressions(n.ArgumentList)}
	case *ast.NewExpression:
		return instruction{"call", c.expr(n.Callee), c.expressions(n.ArgumentList)}
	case *ast.BinaryExpression:
		return instruction{"binary", n.Operator.String(), c.expr(n.Left), c.expr(n.Right)}
	case *ast.AssignExpression:
		op := n.Operator.String()
		if !strings.HasSuffix(op, "=") {
			op += "="
		}
		return instruction{"binary", op, c.expr(n.Left), c.expr(n.Right)}
	case *ast.UnaryExpression:
		op := n.Operator.String()
		switch op {
		case "delete", "typeof", "void":
			return instruction{op, c.expr(n.Operand)}
		}
		if n.Postfix {
			return instruction{"postfix", op, c.expr(n.Operand)}
		}
		return instruction{"unary", op, c.expr(n.Operand)}
	case *ast.ConditionalExpression:
		return instruction{"conditional", c.expr(n.Test), c.expr(n.Consequent), c.expr(n.Alternate)}
	case *ast.TemplateLiteral:
		if n.Tag != nil {
			return c.unsupported(n)
		}
		if len(n.Expressions) == 0 {
			return literal(n.Elements[0].Parsed.String())
		}
		parts := instruction{literal(n.Elements[0].Parsed.String())}
		for i, e := range n.Expressions {
			parts = append(parts, c.expr(e), literal(n.Elements[i+1].Parsed.String()))
		}
		return instruction{"template", parts}
	}
	return c.unsupported(node)
}
func (c *themeCompiler) declarations(vars []*ast.Binding) instruction {
	list := instruction{}
	for _, v := range vars {
		list = append(list, instruction{"declare", c.pattern(v.Target), c.expr(v.Initializer)})
	}
	return list
}
func (c *themeCompiler) block(node ast.Statement) instruction {
	if node == nil {
		return instruction{}
	}
	if b, ok := node.(*ast.BlockStatement); ok {
		return c.statements(b.List)
	}
	return c.statements([]ast.Statement{node})
}
func (c *themeCompiler) statements(list []ast.Statement) instruction {
	out := instruction{}
	for _, stmt := range list {
		var line instruction
		switch n := stmt.(type) {
		case *ast.VariableStatement:
			out = append(out, c.declarations(n.List)...)
			continue
		case *ast.LexicalDeclaration:
			out = append(out, c.declarations(n.List)...)
			continue
		case *ast.FunctionDeclaration:
			line = instruction{"function", n.Function.Name.Name.String(), c.expr(n.Function)}
		case *ast.ReturnStatement:
			line = instruction{"return", c.expr(n.Argument)}
		case *ast.ExpressionStatement:
			line = instruction{"expression", c.expr(n.Expression)}
		case *ast.IfStatement:
			line = instruction{"if", c.expr(n.Test), c.block(n.Consequent), c.block(n.Alternate)}
		case *ast.BlockStatement:
			line = instruction{"block", c.block(n)}
		case *ast.ForStatement:
			var first instruction
			switch init := n.Initializer.(type) {
			case *ast.ForLoopInitializerLexicalDecl:
				first = c.declarations(init.LexicalDeclaration.List)
			case *ast.ForLoopInitializerVarDeclList:
				first = c.declarations(init.List)
			case *ast.ForLoopInitializerExpression:
				first = instruction{instruction{"expression", c.expr(init.Expression)}}
			default:
				return c.unsupported(n.Initializer)
			}
			line = instruction{"for", first, c.expr(n.Test), c.expr(n.Update), c.block(n.Body)}
		default:
			return c.unsupported(stmt)
		}
		out = append(out, line)
	}
	return out
}
