package modal

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"sync"
	"time"
)

var methodCompiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-modal-method-ssr.js", methodProgram, true) })

func methodRun(ctx context.Context, method string, input any, out any) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return err
	}
	code, err := methodCompiled()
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
		return fmt.Errorf("modal method: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return err
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoModalMethod").ToObject(vm).Get(method))
	if !ok {
		return fmt.Errorf("modal method: missing SSR %s", method)
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return fmt.Errorf("modal method: SSR %s: %w", method, err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return fmt.Errorf("modal method: missing JSON serializer")
	}
	value, err := stringify(goja.Undefined(), result)
	if err != nil {
		return err
	}
	if goja.IsUndefined(value) {
		return fmt.Errorf("modal method: undefined SSR result")
	}
	return json.Unmarshal([]byte(value.String()), out)
}
