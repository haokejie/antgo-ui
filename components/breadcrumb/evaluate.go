package breadcrumb

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"math"
	"reflect"
	"sort"
	"sync"
	"time"
)

//go:embed logic.js
var logic string
var program = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-breadcrumb.js", logic, true) })

type evaluator struct {
	vm     *goja.Runtime
	params goja.Value
	cancel func()
}

func newEvaluator(ctx context.Context, p Props) (*evaluator, error) {
	raw, err := orderedParams(p.Params, p.ParamOrder)
	if err != nil {
		return nil, err
	}
	code, err := program()
	if err != nil {
		return nil, err
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	bounded, cancel := context.WithTimeout(ctx, 2*time.Second)
	stop := context.AfterFunc(bounded, func() { vm.Interrupt(bounded.Err()) })
	cleanup := func() { stop(); cancel() }
	if _, err = vm.RunProgram(code); err != nil {
		cleanup()
		return nil, err
	}
	parse, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("parse"))
	if !ok {
		cleanup()
		return nil, fmt.Errorf("breadcrumb: missing JSON parser")
	}
	params, err := parse(goja.Undefined(), vm.ToValue(string(raw)))
	if err != nil {
		cleanup()
		return nil, err
	}
	return &evaluator{vm: vm, params: params, cancel: cleanup}, nil
}
func orderedParams(params map[string]any, order []string) ([]byte, error) {
	if order == nil {
		order = make([]string, 0, len(params))
		for k := range params {
			order = append(order, k)
		}
		sort.Strings(order)
	}
	if len(order) != len(params) {
		return nil, fmt.Errorf("breadcrumb: ParamOrder must name every parameter")
	}
	var out bytes.Buffer
	out.WriteByte('{')
	seen := map[string]bool{}
	for i, name := range order {
		if seen[name] {
			return nil, fmt.Errorf("breadcrumb: duplicate ParamOrder")
		}
		seen[name] = true
		v, ok := params[name]
		if !ok {
			return nil, fmt.Errorf("breadcrumb: unknown ParamOrder name")
		}
		key, _ := json.Marshal(name)
		value, err := json.Marshal(v)
		if err != nil {
			return nil, fmt.Errorf("breadcrumb: invalid Params: %w", err)
		}
		if i > 0 {
			out.WriteByte(',')
		}
		out.Write(key)
		out.WriteByte(':')
		out.Write(value)
	}
	out.WriteByte('}')
	return out.Bytes(), nil
}
func (e *evaluator) call(name string, arg goja.Value) (goja.Value, error) {
	fn, ok := goja.AssertFunction(e.vm.Get("AntgoBreadcrumb").ToObject(e.vm).Get(name))
	if !ok {
		return nil, fmt.Errorf("breadcrumb: missing trusted evaluator")
	}
	v, err := fn(goja.Undefined(), e.params, arg)
	if err != nil {
		return nil, fmt.Errorf("breadcrumb: %s: %w", name, err)
	}
	return v, nil
}
func (e *evaluator) path(path string) (string, error) {
	v, err := e.call("path", e.vm.ToValue(path))
	if err != nil {
		return "", err
	}
	return v.String(), nil
}
func scalarTitle(raw any) (any, templ.Component, bool, error) {
	if raw == nil {
		return nil, nil, false, nil
	}
	if c, ok := raw.(templ.Component); ok {
		return nil, c, true, nil
	}
	if n, ok := raw.(content.Node); ok {
		if err := n.Validate(); err != nil {
			return nil, nil, false, err
		}
		switch n.Kind() {
		case "":
			return nil, nil, false, nil
		case "null":
			return nil, nil, false, nil
		case "text":
			return n.TextValue(), nil, false, nil
		case "bool":
			return n.BoolValue(), nil, false, nil
		case "number":
			return n.NumberValue(), nil, false, nil
		default:
			return nil, node(n), true, nil
		}
	}
	v := reflect.ValueOf(raw)
	switch v.Kind() {
	case reflect.String:
		return v.String(), nil, false, nil
	case reflect.Bool:
		return v.Bool(), nil, false, nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return scalarTitle(float64(v.Int()))
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return scalarTitle(float64(v.Uint()))
	case reflect.Float32, reflect.Float64:
		n := v.Float()
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return nil, nil, false, fmt.Errorf("breadcrumb: numeric title must be finite and safe")
		}
		return n, nil, false, nil
	case reflect.Slice, reflect.Array:
		values := make([]any, v.Len())
		for i := range values {
			value, _, opaque, err := scalarTitle(v.Index(i).Interface())
			if err != nil {
				return nil, nil, false, err
			}
			if opaque {
				value = map[string]any{}
			}
			values[i] = value
		}
		return values, nil, false, nil
	}
	return nil, nil, false, fmt.Errorf("breadcrumb: unsupported Title %T", raw)
}
func (e *evaluator) title(raw any) (templ.Component, bool, error) {
	if raw != nil {
		v := reflect.ValueOf(raw)
		if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
			body, err := rawTitle(raw)
			return body, true, err
		}
	}
	value, component, opaque, err := scalarTitle(raw)
	if err != nil {
		return nil, false, err
	}
	if opaque {
		return component, true, nil
	}
	arg := e.vm.ToValue(value)
	if raw == nil {
		arg = goja.Undefined()
	}
	result, err := e.call("name", arg)
	if err != nil {
		return nil, false, err
	}
	if goja.IsNull(result) || goja.IsUndefined(result) || result.String() == "" {
		return nil, false, nil
	}
	return node(content.Text(result.String())), true, nil
}

func rawTitle(raw any) (templ.Component, error) {
	if raw == nil {
		return templ.NopComponent, nil
	}
	if c, ok := raw.(templ.Component); ok {
		return c, nil
	}
	if n, ok := raw.(content.Node); ok {
		if err := n.Validate(); err != nil {
			return nil, err
		}
		return node(n), nil
	}
	v := reflect.ValueOf(raw)
	if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
		nodes := make([]templ.Component, v.Len())
		for i := range nodes {
			c, err := rawTitle(v.Index(i).Interface())
			if err != nil {
				return nil, err
			}
			nodes[i] = c
		}
		return render.Group(nodes...), nil
	}
	value, _, _, err := scalarTitle(raw)
	if err != nil {
		return nil, err
	}
	switch n := value.(type) {
	case string:
		return node(content.Text(n)), nil
	case float64:
		return node(content.Text(themeengine.NumberString(n))), nil
	default:
		return templ.NopComponent, nil
	}
}
