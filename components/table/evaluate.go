package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"sync"
	"time"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-table-ssr.js", program, true) })

func run(ctx context.Context, method string, input any, out any) error {
	return runResolved(ctx, method, input, nil, out)
}

// The resolver lives only in this SSR VM call. The wire remains finite data;
// the browser consumes the declarations collected by the original projection.
type nativeResolver func(context.Context, json.RawMessage) (any, error)

func runResolved(ctx context.Context, method string, input any, resolve nativeResolver, out any) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return err
	}
	code, err := compiled()
	if err != nil {
		return err
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return fmt.Errorf("table: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return err
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoTable").ToObject(vm).Get(method))
	if !ok {
		return fmt.Errorf("table: missing SSR %s", method)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return fmt.Errorf("table: missing JSON serializer")
	}
	args := []goja.Value{data}
	if resolve != nil {
		args = append(args, vm.ToValue(func(call goja.FunctionCall) goja.Value {
			if len(call.Arguments) != 1 {
				panic(vm.NewTypeError("table: property resolver requires one request"))
			}
			request, err := stringify(goja.Undefined(), call.Argument(0))
			if err != nil || goja.IsUndefined(request) {
				panic(vm.NewTypeError("table: property resolver requires finite data"))
			}
			resolved, err := resolve(callCtx, json.RawMessage(request.String()))
			if err != nil {
				panic(vm.NewGoError(err))
			}
			raw, err := json.Marshal(resolved)
			if err != nil {
				panic(vm.NewGoError(err))
			}
			value, err := jsjson.Decode(vm, raw)
			if err != nil {
				panic(vm.NewGoError(err))
			}
			return value
		}))
	}
	result, err := call(goja.Undefined(), args...)
	if err != nil {
		return fmt.Errorf("table: SSR %s: %w", method, err)
	}
	value, err := stringify(goja.Undefined(), result)
	if err != nil {
		return err
	}
	if goja.IsUndefined(value) {
		return fmt.Errorf("table: undefined SSR result")
	}
	return json.Unmarshal([]byte(value.String()), out)
}
