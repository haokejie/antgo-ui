// Package inputeval runs trusted Input evaluators shared with the browser.
// The only input is validated data, never application JavaScript or callbacks.
package inputeval

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type View struct {
	HTML       string
	DataCount  *string
	OutOfRange bool
}

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-count-ssr.js", program, true)
})

func Evaluate(ctx context.Context, config protocol.InputCount, show bool, value string, maxLength *int) (View, error) {
	// The default counter has neither visible output nor a limit to check.
	if !show && maxLength == nil && config == (protocol.InputCount{}) {
		return View{}, ctx.Err()
	}
	result, vm, err := run(ctx, "countSSR", struct {
		Count protocol.InputCount `json:"count"`
		Show  bool                `json:"showCount"`
		Value string              `json:"value"`
		Max   *int                `json:"maxLength,omitempty"`
	}{config, show, value, maxLength})
	if err != nil {
		return View{}, err
	}
	object := result.ToObject(vm)
	var dataCount *string
	if value := object.Get("dataCount"); !goja.IsUndefined(value) && !goja.IsNull(value) {
		text := value.String()
		dataCount = &text
	}
	return View{HTML: object.Get("html").String(), DataCount: dataCount, OutOfRange: object.Get("outOfRange").ToBoolean()}, nil
}

// Programs are immutable; each invocation owns its bounded VM and cancellation.
func run(ctx context.Context, method string, input any) (goja.Value, *goja.Runtime, error) {
	if err := ctx.Err(); err != nil {
		return nil, nil, err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return nil, nil, err
	}
	var data any
	if err = json.Unmarshal(raw, &data); err != nil {
		return nil, nil, err
	}
	code, err := compiled()
	if err != nil {
		return nil, nil, fmt.Errorf("input: compile trusted evaluator: %w", err)
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return nil, nil, fmt.Errorf("input: initialize evaluator: %w", err)
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoCount").ToObject(vm).Get(method))
	if !ok {
		return nil, nil, fmt.Errorf("input: generated evaluator entry missing")
	}
	result, err := call(goja.Undefined(), vm.ToValue(data))
	if err != nil {
		return nil, nil, fmt.Errorf("input: evaluate %s: %w", method, err)
	}
	return result, vm, nil
}
func OTP(ctx context.Context, value string, formatter *protocol.Expression) ([][]uint16, error) {
	result, vm, err := run(ctx, "otpSSR", struct {
		Value     string               `json:"value"`
		Formatter *protocol.Expression `json:"formatter,omitempty"`
	}{value, formatter})
	if err != nil {
		return nil, err
	}
	var cells [][]uint16
	if err = vm.ExportTo(result, &cells); err != nil {
		return nil, fmt.Errorf("input: decode OTP cells: %w", err)
	}
	return cells, nil
}

func FormControl(ctx context.Context, adapter protocol.FormControlAdapter, codec protocol.Codec, value json.RawMessage) (map[string]any, error) {
	input := map[string]any{"adapter": adapter, "codec": codec}
	if value != nil {
		input["value"] = value
	}
	result, vm, err := run(ctx, "prepareFormControl", input)
	if err != nil {
		return nil, err
	}
	var props map[string]any
	if err := vm.ExportTo(result, &props); err != nil {
		return nil, err
	}
	return props, nil
}
