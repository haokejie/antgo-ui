// Package stepseval evaluates the Steps layout shared with the browser.
// Its input contains finite layout data; application callbacks stay in Go.
package stepseval

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-steps-ssr.js", program, true)
})

func Plan(ctx context.Context, input protocol.StepPlanInput) (protocol.StepsPlan, error) {
	var output protocol.StepsPlan
	if err := ctx.Err(); err != nil {
		return output, err
	}
	raw, err := protocol.Marshal("StepPlanInput", input)
	if err != nil {
		return output, err
	}
	// These strings are enum values. Keys and content retain their Go owners.
	var data any
	if err = json.Unmarshal(raw, &data); err != nil {
		return output, err
	}
	code, err := compiled()
	if err != nil {
		return output, fmt.Errorf("steps: compile layout: %w", err)
	}
	vm := goja.New()
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return output, fmt.Errorf("steps: initialize layout: %w", err)
	}
	call, ok := goja.AssertFunction(vm.Get("AntgoSteps").ToObject(vm).Get("plan"))
	if !ok {
		return output, fmt.Errorf("steps: generated layout entry is missing")
	}
	result, err := call(goja.Undefined(), vm.ToValue(data))
	if err != nil {
		return output, fmt.Errorf("steps: calculate layout: %w", err)
	}
	if err = vm.ExportTo(result, &output); err != nil {
		return output, fmt.Errorf("steps: decode layout: %w", err)
	}
	return output, nil
}
