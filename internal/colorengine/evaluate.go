// Package colorengine runs the same pinned color adapter in Go and the browser.
package colorengine

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"sync"
	"time"

	"github.com/dop251/goja"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-color-engine.js", program, true)
})

// Call evaluates one trusted export. input and output contain only JSON data;
// all color parsing, conversion and cached channel values stay with the source.
func Call(ctx context.Context, name string, input, output any) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return fmt.Errorf("color: encode engine input: %w", err)
	}
	code, err := compiled()
	if err != nil {
		return fmt.Errorf("color: compile engine: %w", err)
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return fmt.Errorf("color: initialize engine: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return fmt.Errorf("color: decode engine input: %w", err)
	}
	entry := vm.Get("AntgoColorEngine")
	if entry == nil || goja.IsUndefined(entry) || goja.IsNull(entry) {
		return fmt.Errorf("color: generated engine entry missing")
	}
	call, ok := goja.AssertFunction(entry.ToObject(vm).Get(name))
	if !ok {
		return fmt.Errorf("color: unknown engine method %q", name)
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return fmt.Errorf("color: %s: %w", name, err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return fmt.Errorf("color: JSON serializer missing")
	}
	encoded, err := stringify(goja.Undefined(), result)
	if err != nil {
		return fmt.Errorf("color: encode engine result: %w", err)
	}
	if goja.IsUndefined(encoded) {
		return fmt.Errorf("color: %s returned undefined JSON data", name)
	}
	if err = json.Unmarshal([]byte(encoded.String()), output); err != nil {
		return fmt.Errorf("color: decode engine result: %w", err)
	}
	return nil
}
