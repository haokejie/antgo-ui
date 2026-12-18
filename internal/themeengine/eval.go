// Package themeengine evaluates the generated, trusted theme rules. It is not a
// general JavaScript engine and accepts no executable application input.
package themeengine

import (
	"encoding/json"
	"fmt"
	"math"
	"math/big"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

type node = []any
type object = map[string]any
type array struct {
	values     []any
	properties object
}
type native func([]any) any
type function struct {
	parameters node
	body       node
	scope      *scope
}
type scope struct {
	values object
	parent *scope
}
type Derivative func(name, component string, seed, previous map[string]any) (map[string]any, error)
type evaluator struct{ derivative Derivative }
type program struct {
	Version    int               `json:"version"`
	Exports    map[string]string `json:"exports"`
	Statements node              `json:"statements"`
}

var rules = func() program {
	var p program
	if err := json.Unmarshal([]byte(programJSON), &p); err != nil {
		panic(err)
	}
	if p.Version != 1 {
		panic("theme rule version")
	}
	return p
}()

// Compute returns an independent token object. The caller validates token types
// and algorithm names; generated program failures remain explicit errors.
func TooltipContrast(color string) (map[string]any, error) {
	// FastColor initializes unrecognized CSS colors to RGB(0,0,0). Tooltip
	// still forwards the original CSS value to the browser. Keep this native
	// constructor rule local; theme token validation remains strict.
	return execute(nil, "tooltipContrast", nativeGraphicsColor(color))
}

// Native graphics accept CSS colors that FastColor cannot parse. Its constructor
// treats those as black, while the original CSS value is still rendered.
func nativeGraphicsColor(color string) string {
	input := color
	trimmed := strings.TrimSpace(color)
	if !hexPattern.MatchString(trimmed) && !functionalPattern.MatchString(trimmed) {
		if _, ok := colorNames[strings.ToLower(trimmed)]; !ok {
			input = "#000"
		}
	}
	return input
}

// IconSecondary uses the first swatch of the Ant Design two-tone palette.
func IconSecondary(color string) (string, error) {
	palette, err := execute(nil, "generateColorPalettes", color)
	if err != nil {
		return "", err
	}
	secondary, ok := palette["1"].(string)
	if !ok {
		return "", fmt.Errorf("icons: invalid color palette")
	}
	return secondary, nil
}

func ProgressBright(color string) (map[string]any, error) {
	return execute(nil, "progressBright", nativeGraphicsColor(color))
}

func AvatarSizeStyle(parameters map[string]any) (map[string]any, error) {
	data, err := json.Marshal(parameters)
	if err != nil {
		return nil, err
	}
	var decoded map[string]any
	if err = json.Unmarshal(data, &decoded); err != nil {
		return nil, err
	}
	return execute(nil, "avatarSizeStyle", decoded)
}

func ProgressLayout(parameters map[string]any) (map[string]any, error) {
	return execute(nil, "progressLayout", parameters)
}

func TagColorStyle(color, variant string) (map[string]any, error) {
	return execute(nil, "tagColorStyle", color, variant)
}

func EmptyColors(token map[string]any) (map[string]any, error) {
	return execute(nil, "emptyColors", token)
}

func Compute(overrides map[string]any, algorithms []string) (map[string]any, error) {
	return execute(nil, "compute", overrides, algorithms)
}
func Resolve(parent, local map[string]any) (map[string]any, error) {
	return ResolveWith(nil, parent, local)
}
func ResolveWith(derivative Derivative, parent, local map[string]any) (map[string]any, error) {
	return execute(derivative, "resolve", parent, local)
}

// TokenWarningCatalog returns trusted canonical messages from the same alias rules.
func TokenWarningCatalog() (map[string]any, error) { return execute(nil, "tokenWarningCatalog") }
func Builtin(name string, seed, previous map[string]any) (map[string]any, error) {
	return execute(nil, "builtin", name, seed, previous)
}
func execute(derivative Derivative, name string, arguments ...any) (result map[string]any, err error) {
	defer func() {
		if failure := recover(); failure != nil {
			result = nil
			if cause, ok := failure.(error); ok {
				err = fmt.Errorf("theme rules: %w", cause)
			} else {
				err = fmt.Errorf("theme rules: %v", failure)
			}
		}
	}()
	e := &evaluator{derivative: derivative}
	s := e.global()
	e.block(rules.Statements, s)
	args := make([]any, len(arguments))
	for i, arg := range arguments {
		args[i] = fromJSON(arg)
	}
	value := e.call(s.get(rules.Exports[name]), args)
	result, ok := value.(object)
	if !ok {
		panic("theme rule did not return an object")
	}
	return toJSON(result).(object), nil
}

func fromJSON(value any) any {
	switch x := value.(type) {
	case map[string]any:
		if x == nil {
			return nil
		}
		result := object{}
		for k, v := range x {
			result[k] = fromJSON(v)
		}
		return result
	case []any:
		result := &array{}
		for _, v := range x {
			result.values = append(result.values, fromJSON(v))
		}
		return result
	case []string:
		result := &array{}
		for _, v := range x {
			result.values = append(result.values, v)
		}
		return result
	default:
		return value
	}
}
func toJSON(value any) any {
	switch x := value.(type) {
	case object:
		result := object{}
		for k, v := range x {
			result[k] = toJSON(v)
		}
		return result
	case *array:
		result := make([]any, len(x.values))
		for i, v := range x.values {
			result[i] = toJSON(v)
		}
		return result
	case nil, string, bool, float64:
		return value
	default:
		panic(fmt.Sprintf("non-data theme result %T", value))
	}
}

func Seed() map[string]any {
	e := &evaluator{}
	s := e.global()
	e.block(rules.Statements, s)
	return clone(s.get(rules.Exports["seed"]).(object))
}
func clone(v object) object {
	out := object{}
	for k, x := range v {
		out[k] = x
	}
	return out
}
func (s *scope) get(name string) any {
	for p := s; p != nil; p = p.parent {
		if v, ok := p.values[name]; ok {
			return v
		}
	}
	panic("unknown rule variable " + name)
}
func (s *scope) set(name string, v any) {
	for p := s; p != nil; p = p.parent {
		if _, ok := p.values[name]; ok {
			p.values[name] = v
			return
		}
	}
	panic("assignment to unknown rule variable " + name)
}
func arr(v any) node { return v.([]any) }
func str(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case nil:
		return "undefined"
	case float64:
		if math.IsNaN(x) {
			return "NaN"
		}
		if math.IsInf(x, 1) {
			return "Infinity"
		}
		if math.IsInf(x, -1) {
			return "-Infinity"
		}
		if x == 0 {
			return "0"
		}
		if math.Abs(x) >= 1e-6 && math.Abs(x) < 1e21 {
			return strconv.FormatFloat(x, 'f', -1, 64)
		}
		out := strconv.FormatFloat(x, 'e', -1, 64)
		out = strings.ReplaceAll(out, "e-0", "e-")
		return strings.ReplaceAll(out, "e+0", "e+")
	case bool:
		return strconv.FormatBool(x)
	default:
		panic(fmt.Sprintf("not a scalar: %T", v))
	}
}

func NumberString(value float64) string { return str(value) }

var decimalNumber = regexp.MustCompile(`^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$`)
var decimalPrefix = regexp.MustCompile(`^[+-]?(?:(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|Infinity)`)

func jsSpace(r rune) bool {
	return r >= '\t' && r <= '\r' || r == ' ' || r == '\u2028' || r == '\u2029' || r == '\ufeff' || unicode.Is(unicode.Zs, r)
}

// ParseFloatPrefix normalizes a declared gradient stop exactly as the native
// parseFloat operation, including ECMAScript's leading whitespace set.
func ParseFloatPrefix(text string) float64 {
	text = decimalPrefix.FindString(strings.TrimLeftFunc(text, jsSpace))
	if text == "" {
		return math.NaN()
	}
	if text == "Infinity" || text == "+Infinity" {
		return math.Inf(1)
	}
	if text == "-Infinity" {
		return math.Inf(-1)
	}
	result, err := strconv.ParseFloat(text, 64)
	if err != nil && !math.IsInf(result, 0) {
		return math.NaN()
	}
	return result
}

// stringNumber is the ECMAScript StringNumericLiteral conversion used by trusted
// layout arithmetic. It deliberately differs from parseFloat's prefix parsing.
func stringNumber(text string) float64 {
	text = strings.TrimFunc(text, jsSpace)
	if text == "" {
		return 0
	}
	switch text {
	case "Infinity", "+Infinity":
		return math.Inf(1)
	case "-Infinity":
		return math.Inf(-1)
	}
	if len(text) > 2 && text[0] == '0' {
		base := 0
		switch text[1] {
		case 'x', 'X':
			base = 16
		case 'b', 'B':
			base = 2
		case 'o', 'O':
			base = 8
		}
		if base != 0 {
			digits := text[2:]
			for _, r := range digits {
				if !(r >= '0' && r <= '9' && int(r-'0') < base || base == 16 && (r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F')) {
					return math.NaN()
				}
			}
			integer, ok := new(big.Int).SetString(digits, base)
			if !ok {
				return math.NaN()
			}
			result, _ := new(big.Float).SetInt(integer).Float64()
			return result
		}
	}
	if !decimalNumber.MatchString(text) {
		return math.NaN()
	}
	result, err := strconv.ParseFloat(text, 64)
	if err != nil && !math.IsInf(result, 0) {
		return math.NaN()
	}
	return result
}
func number(v any) float64 {
	n, ok := v.(float64)
	if !ok {
		panic(fmt.Sprintf("expected number, received %T", v))
	}
	return n
}
func truth(v any) bool {
	switch x := v.(type) {
	case nil:
		return false
	case bool:
		return x
	case string:
		return x != ""
	case float64:
		return x != 0 && !math.IsNaN(x)
	default:
		return true
	}
}
func equal(a, b any) bool {
	switch x := a.(type) {
	case nil:
		return b == nil
	case string:
		y, ok := b.(string)
		return ok && x == y
	case float64:
		y, ok := b.(float64)
		return ok && x == y
	case bool:
		y, ok := b.(bool)
		return ok && x == y
	default:
		panic("unsupported rule equality")
	}
}

func (e *evaluator) global() *scope {
	unaryMath := func(f func(float64) float64) native { return func(a []any) any { return f(number(a[0])) } }
	mathObject := object{"E": math.E, "PI": math.Pi, "sqrt": unaryMath(math.Sqrt), "round": unaryMath(jsRound), "floor": unaryMath(math.Floor), "ceil": unaryMath(math.Ceil), "abs": unaryMath(math.Abs)}
	for name, f := range map[string]func(float64, float64) float64{"max": math.Max, "min": math.Min, "pow": math.Pow} {
		mathObject[name] = native(func(a []any) any {
			value := number(a[0])
			for _, v := range a[1:] {
				value = f(value, number(v))
			}
			return value
		})
	}
	s := &scope{values: object{"undefined": nil, "Math": mathObject, "$color": native(func(a []any) any { return newColor(a[0]) })}}
	s.values["Number"] = native(func(a []any) any {
		if len(a) != 1 {
			panic("portable Number requires one argument")
		}
		if text, ok := a[0].(string); ok {
			return stringNumber(text)
		}
		return number(a[0])
	})
	s.values["parseInt"] = native(func(a []any) any {
		if len(a) != 2 || number(a[1]) != 10 {
			panic("portable parseInt requires radix10")
		}
		text := strings.TrimSpace(str(a[0]))
		end := 0
		if strings.HasPrefix(text, "+") || strings.HasPrefix(text, "-") {
			end++
		}
		start := end
		for end < len(text) && text[end] >= '0' && text[end] <= '9' {
			end++
		}
		if end == start {
			return math.NaN()
		}
		value, err := strconv.ParseFloat(text[:end], 64)
		if err != nil {
			panic(err)
		}
		return value
	})
	s.values["$go"] = native(func(a []any) any {
		if e.derivative == nil {
			panic(fmt.Errorf("unregistered Go algorithm %s", str(a[0])))
		}
		seed := toJSON(a[1]).(object)
		var previous object
		if a[2] != nil {
			previous = toJSON(a[2]).(object)
		}
		result, err := e.derivative(str(a[0]), str(a[3]), seed, previous)
		if err != nil {
			panic(err)
		}
		return fromJSON(result)
	})
	s.values["Object"] = object{"keys": native(func(a []any) any {
		keys := []string{}
		for k := range a[0].(object) {
			keys = append(keys, k)
		}
		slices.Sort(keys)
		out := &array{}
		for _, k := range keys {
			out.values = append(out.values, k)
		}
		return out
	})}
	s.values["Array"] = object{"from": native(func(a []any) any {
		length := int(number(a[0].(object)["length"]))
		if length < 0 || length > 1000 {
			panic("invalid array length")
		}
		out := &array{values: make([]any, length)}
		if len(a) > 1 {
			for i := range out.values {
				out.values[i] = e.call(a[1], []any{nil, float64(i)})
			}
		}
		return out
	})}
	return s
}
func (e *evaluator) bind(pattern node, v any, s *scope) {
	switch pattern[0] {
	case "name":
		s.values[str(pattern[1])] = v
	case "object":
		remaining := clone(v.(object))
		for _, raw := range arr(pattern[1]) {
			p := arr(raw)
			if p[0] == "rest" {
				e.bind(arr(p[2]), remaining, s)
			} else {
				k := str(p[1])
				e.bind(arr(p[2]), remaining[k], s)
				delete(remaining, k)
			}
		}
	default:
		panic("unsupported rule binding")
	}
}
func (e *evaluator) block(statements node, s *scope) (any, bool) {
	for _, raw := range statements {
		n := arr(raw)
		if n[0] == "function" {
			s.values[str(n[1])] = e.expression(arr(n[2]), s)
		}
	}
	for _, raw := range statements {
		n := arr(raw)
		switch n[0] {
		case "function":
		case "declare":
			e.bind(arr(n[1]), e.expression(arr(n[2]), s), s)
		case "expression":
			e.expression(arr(n[1]), s)
		case "return":
			return e.expression(arr(n[1]), s), true
		case "if":
			branch := arr(n[3])
			if truth(e.expression(arr(n[1]), s)) {
				branch = arr(n[2])
			}
			if v, returned := e.block(branch, &scope{values: object{}, parent: s}); returned {
				return v, true
			}
		case "block":
			if v, returned := e.block(arr(n[1]), &scope{values: object{}, parent: s}); returned {
				return v, true
			}
		case "for":
			loop := &scope{values: object{}, parent: s}
			e.block(arr(n[1]), loop)
			for truth(e.expression(arr(n[2]), loop)) {
				if v, returned := e.block(arr(n[4]), &scope{values: object{}, parent: loop}); returned {
					return v, true
				}
				e.expression(arr(n[3]), loop)
			}
		default:
			panic("unsupported rule statement " + str(n[0]))
		}
	}
	return nil, false
}
func (e *evaluator) call(f any, args []any) any {
	switch fn := f.(type) {
	case native:
		return fn(args)
	case *function:
		s := &scope{values: object{}, parent: fn.scope}
		for i, raw := range fn.parameters {
			p := arr(raw)
			var value any
			if i < len(args) {
				value = args[i]
			}
			if value == nil && p[1] != nil {
				value = e.expression(arr(p[1]), s)
			}
			e.bind(arr(p[0]), value, s)
		}
		v, _ := e.block(fn.body, s)
		return v
	default:
		panic(fmt.Sprintf("rule value is not callable: %T", f))
	}
}
func (e *evaluator) expression(n node, s *scope) any {
	switch n[0] {
	case "undefined":
		return nil
	case "void":
		e.expression(arr(n[1]), s)
		return nil
	case "lit":
		return n[1]
	case "var":
		return s.get(str(n[1]))
	case "get":
		return e.get(e.expression(arr(n[1]), s), str(e.expression(arr(n[2]), s)))
	case "object":
		out := object{}
		for _, raw := range arr(n[1]) {
			pair := arr(raw)
			v := e.expression(arr(pair[1]), s)
			if pair[0] == nil {
				if v != nil {
					for k, x := range v.(object) {
						out[k] = x
					}
				}
			} else {
				out[str(e.expression(arr(pair[0]), s))] = v
			}
		}
		return out
	case "array":
		out := &array{}
		for _, x := range arr(n[1]) {
			out.values = append(out.values, e.expression(arr(x), s))
		}
		return out
	case "fn":
		return &function{parameters: arr(n[1]), body: arr(n[2]), scope: s}
	case "call":
		f := e.expression(arr(n[1]), s)
		args := []any{}
		for _, x := range arr(n[2]) {
			args = append(args, e.expression(arr(x), s))
		}
		return e.call(f, args)
	case "conditional":
		if truth(e.expression(arr(n[1]), s)) {
			return e.expression(arr(n[2]), s)
		}
		return e.expression(arr(n[3]), s)
	case "template":
		var out strings.Builder
		for _, x := range arr(n[1]) {
			out.WriteString(str(e.expression(arr(x), s)))
		}
		return out.String()
	case "typeof":
		switch e.expression(arr(n[1]), s).(type) {
		case nil:
			return "undefined"
		case float64:
			return "number"
		case string:
			return "string"
		case bool:
			return "boolean"
		default:
			return "object"
		}
	case "delete":
		target := arr(n[1])
		if target[0] != "get" {
			panic("invalid delete target")
		}
		delete(e.expression(arr(target[1]), s).(object), str(e.expression(arr(target[2]), s)))
		return true
	case "unary", "postfix":
		op := str(n[1])
		target := arr(n[2])
		v := e.expression(target, s)
		switch op {
		case "!":
			return !truth(v)
		case "-":
			return -number(v)
		case "+":
			return number(v)
		case "++", "--":
			delta := 1.0
			if op == "--" {
				delta = -1
			}
			next := number(v) + delta
			e.assign(target, next, s)
			if n[0] == "postfix" {
				return v
			}
			return next
		}
		panic("unsupported unary " + op)
	case "binary":
		op := str(n[1])
		left := arr(n[2])
		if op == "=" {
			v := e.expression(arr(n[3]), s)
			e.assign(left, v, s)
			return v
		}
		a := e.expression(left, s)
		if op == "&&" && !truth(a) || op == "||" && truth(a) || op == "??" && a != nil {
			return a
		}
		b := e.expression(arr(n[3]), s)
		if op == "&&" || op == "||" || op == "??" {
			return b
		}
		if strings.HasSuffix(op, "=") && slices.Contains([]string{"+=", "-=", "*=", "/="}, op) {
			v := binary(op[:1], a, b)
			e.assign(left, v, s)
			return v
		}
		return binary(op, a, b)
	default:
		panic("unsupported rule expression " + str(n[0]))
	}
}
func binary(op string, a, b any) any {
	switch op {
	case "===", "==":
		return equal(a, b)
	case "!==", "!=":
		return !equal(a, b)
	case "+":
		if _, ok := a.(string); ok {
			return str(a) + str(b)
		}
		if _, ok := b.(string); ok {
			return str(a) + str(b)
		}
		return number(a) + number(b)
	case "-":
		return number(a) - number(b)
	case "*":
		return number(a) * number(b)
	case "/":
		return number(a) / number(b)
	case "%":
		return math.Mod(number(a), number(b))
	case "**":
		return math.Pow(number(a), number(b))
	case "<":
		return number(a) < number(b)
	case ">":
		return number(a) > number(b)
	case "<=":
		return number(a) <= number(b)
	case ">=":
		return number(a) >= number(b)
	default:
		panic("unsupported binary " + op)
	}
}
func (e *evaluator) assign(n node, v any, s *scope) {
	switch n[0] {
	case "var":
		s.set(str(n[1]), v)
	case "get":
		obj := e.expression(arr(n[1]), s)
		k := str(e.expression(arr(n[2]), s))
		switch x := obj.(type) {
		case object:
			x[k] = v
		case *array:
			i, err := strconv.Atoi(k)
			if err == nil {
				if i < 0 || i >= len(x.values) {
					panic("array assignment bounds")
				}
				x.values[i] = v
			} else {
				if x.properties == nil {
					x.properties = object{}
				}
				x.properties[k] = v
			}
		default:
			panic("invalid assignment object")
		}
	default:
		panic("invalid assignment target")
	}
}
func (e *evaluator) get(v any, k string) any {
	switch x := v.(type) {
	case object:
		return x[k]
	case *array:
		if k == "length" {
			return float64(len(x.values))
		}
		if i, err := strconv.Atoi(k); err == nil {
			if i >= 0 && i < len(x.values) {
				return x.values[i]
			}
			return nil
		}
		switch k {
		case "push":
			return native(func(a []any) any { x.values = append(x.values, a...); return float64(len(x.values)) })
		case "map", "forEach":
			return native(func(a []any) any {
				out := &array{}
				for i, item := range x.values {
					value := e.call(a[0], []any{item, float64(i), x})
					out.values = append(out.values, value)
				}
				if k == "forEach" {
					return nil
				}
				return out
			})
		case "reduce":
			return native(func(a []any) any {
				result := a[1]
				for i, item := range x.values {
					result = e.call(a[0], []any{result, item, float64(i), x})
				}
				return result
			})
		}
		return x.properties[k]
	case string:
		if k == "startsWith" {
			return native(func(a []any) any {
				if len(a) != 1 {
					panic("startsWith requires one argument")
				}
				return strings.HasPrefix(x, str(a[0]))
			})
		}
	case float64:
		if k == "toFixed" {
			return native(func(a []any) any { return jsFixed(x, int(number(a[0]))) })
		}
	case *color:
		return x.property(k)
	}
	panic(fmt.Sprintf("unsupported rule property %q on %T", k, v))
}
