// Package selecteval runs the trusted Select search pipeline shared with the
// browser. All caller inputs are data; no application JavaScript is executed.
package selecteval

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
	return goja.Compile("antgo-select-search-ssr.js", program, true)
})

// Prepare resolves the initial selection through the browser's trusted data,
// metadata and search modules. Input and output are JSON data only.
func Prepare(ctx context.Context, input json.RawMessage) (json.RawMessage, error) {
	return run(ctx, "prepareSSR", input)
}

// Suffix resolves the selected prepared slot with the same expressions as the browser.
func Suffix(ctx context.Context, input json.RawMessage) (json.RawMessage, error) {
	return run(ctx, "suffixSSR", input)
}

func run(ctx context.Context, method string, raw json.RawMessage) (json.RawMessage, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if !json.Valid(raw) {
		return nil, fmt.Errorf("selectbox: invalid SSR input JSON")
	}
	code, err := compiled()
	if err != nil {
		return nil, fmt.Errorf("selectbox: compile trusted search evaluator: %w", err)
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return nil, fmt.Errorf("selectbox: initialize search evaluator: %w", err)
	}
	// Goja's JSON.parse decodes strings through encoding/json, which replaces
	// lone UTF-16 surrogates. Build the same native data graph losslessly.
	input, err := jsjson.Decode(vm, raw)
	if err != nil {
		return nil, fmt.Errorf("selectbox: decode search input: %w", err)
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoSelectSearch").ToObject(vm).Get(method))
	if !ok {
		return nil, fmt.Errorf("selectbox: generated search evaluator entry missing")
	}
	result, err := call(goja.Undefined(), input)
	if err != nil {
		return nil, fmt.Errorf("selectbox: evaluate search: %w", err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return nil, fmt.Errorf("selectbox: JSON serializer missing")
	}
	encoded, err := stringify(goja.Undefined(), result)
	if err != nil {
		return nil, fmt.Errorf("selectbox: encode search result: %w", err)
	}
	if goja.IsUndefined(encoded) {
		return nil, fmt.Errorf("selectbox: search result is not JSON data")
	}
	return json.RawMessage(encoded.String()), nil
}
