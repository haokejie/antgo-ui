package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"sync"
	"time"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-upload-ssr.js", program, true) })

func run(ctx context.Context, input any, out any) error {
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
		return fmt.Errorf("upload: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return err
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoUpload").ToObject(vm).Get("prepare"))
	if !ok {
		return fmt.Errorf("upload: missing SSR prepare")
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return fmt.Errorf("upload: SSR prepare: %w", err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return fmt.Errorf("upload: missing JSON serializer")
	}
	encoded, err := stringify(goja.Undefined(), result)
	if err != nil {
		return err
	}
	if goja.IsUndefined(encoded) {
		return fmt.Errorf("upload: undefined SSR plan")
	}
	return json.Unmarshal([]byte(encoded.String()), out)
}
