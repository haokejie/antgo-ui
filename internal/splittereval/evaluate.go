// Package splittereval evaluates the Splitter layout shared with the browser.
// Its input contains finite layout data; application callbacks stay in Go.
package splittereval

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/dop251/goja"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-splitter-ssr.js", program, true)
})

// Plan resolves the initial panel sizes and resize-bar state through the same
// trusted layout program as the browser. Input and output contain JSON data only.
func Plan(ctx context.Context, input json.RawMessage) (json.RawMessage, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	var data any
	if err := json.Unmarshal(input, &data); err != nil {
		return nil, fmt.Errorf("splitter: decode layout input: %w", err)
	}
	code, err := compiled()
	if err != nil {
		return nil, fmt.Errorf("splitter: compile layout: %w", err)
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return nil, fmt.Errorf("splitter: initialize layout: %w", err)
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoSplitter").ToObject(vm).Get("prepareSSR"))
	if !ok {
		return nil, fmt.Errorf("splitter: generated layout entry is missing")
	}
	result, err := call(goja.Undefined(), vm.ToValue(data))
	if err != nil {
		return nil, fmt.Errorf("splitter: calculate layout: %w", err)
	}
	var output any
	if err = vm.ExportTo(result, &output); err != nil {
		return nil, fmt.Errorf("splitter: decode layout: %w", err)
	}
	raw, err := json.Marshal(output)
	if err != nil {
		return nil, fmt.Errorf("splitter: encode layout: %w", err)
	}
	return raw, nil
}
