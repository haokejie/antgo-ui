package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/ssreval"
	"maps"
	"sync"
	"time"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-table-ssr.js", program, true) })

func run(ctx context.Context, method string, input any, out any) error {
	return new(evaluator).call(ctx, method, input, nil, out)
}

// The resolver lives only in this SSR VM call. The wire remains finite data;
// the browser consumes the declarations collected by the original projection.
type nativeResolver func(context.Context, json.RawMessage) (any, error)

// The initial plan, virtual window and presentation read the same rows.
// Keep the decoded rows in one private VM for the duration of a table render.
// Columns, callbacks and other evolving declarations are decoded per phase.
type evaluator struct {
	vm   *goja.Runtime
	rows goja.Value
}

func (e *evaluator) project(ctx context.Context, method string, config map[string]any, state json.RawMessage, resolve nativeResolver, out any) error {
	if e.rows != nil {
		config = maps.Clone(config)
		delete(config, "rows")
	}
	input := map[string]any{"config": config, "prefix": config["prefix"]}
	if state != nil {
		input["state"] = state
	}
	return e.call(ctx, method, input, resolve, out)
}

func (e *evaluator) call(ctx context.Context, method string, input any, resolve nativeResolver, out any) error {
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
	vm := e.vm
	if vm == nil {
		vm = goja.New()
		vm.SetMaxCallStackSize(256)
	}
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	success := false
	defer func() {
		if !stop() || !success {
			e.vm, e.rows = nil, nil
		}
	}()
	if e.vm == nil {
		if _, err = vm.RunProgram(code); err != nil {
			return fmt.Errorf("table: initialize SSR: %w", err)
		}
		e.vm = vm
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return err
	}
	if method == "prepare" || e.rows != nil {
		config := data.ToObject(vm).Get("config").ToObject(vm)
		if e.rows == nil {
			e.rows = config.Get("rows")
		} else if err := config.Set("rows", e.rows); err != nil {
			return err
		}
	}
	call, err := ssreval.Method(vm, "table", vm.Get("AntgoTable"), method)
	if err != nil {
		return err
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
	if err := json.Unmarshal([]byte(value.String()), out); err != nil {
		return err
	}
	if err := callCtx.Err(); err != nil {
		return err
	}
	success = true
	return nil
}
