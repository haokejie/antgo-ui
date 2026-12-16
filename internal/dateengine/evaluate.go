// Package dateengine runs the same pinned date adapter as the browser.
package dateengine

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"sync"
	"time"

	"github.com/dop251/goja"
)

type Request struct {
	Now           protocol.DateValue  `json:"now"`
	Locale        string              `json:"locale"`
	Operation     string              `json:"operation"`
	Value         *protocol.DateValue `json:"value,omitempty"`
	Other         *protocol.DateValue `json:"other,omitempty"`
	Unit          string              `json:"unit,omitempty"`
	Amount        *float64            `json:"amount,omitempty"`
	Text          *string             `json:"text,omitempty"`
	Formats       []string            `json:"formats,omitempty"`
	Kind          string              `json:"kind,omitempty"`
	OffsetSeconds *int                `json:"offsetSeconds,omitempty"`
	Zone          string              `json:"zone,omitempty"`
}

type Result struct {
	// Value is absent for non-value operations and raw null for parse failure.
	Value   json.RawMessage     `json:"value,omitempty"`
	Fields  *protocol.DateCivil `json:"fields,omitempty"`
	Text    *string             `json:"text,omitempty"`
	Number  *float64            `json:"number,omitempty"`
	Boolean *bool               `json:"boolean,omitempty"`
	Strings []string            `json:"strings,omitempty"`
}

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-date-engine.js", program, true)
})

// Evaluate uses an explicit clock snapshot and locale. The trusted adapter
// rejects unsupported zone operations instead of using the host's local zone.
func Evaluate(ctx context.Context, request Request) (Result, error) {
	var output Result
	if err := ctx.Err(); err != nil {
		return output, err
	}
	raw, err := json.Marshal(request)
	if err != nil {
		return output, fmt.Errorf("date: encode engine input: %w", err)
	}
	code, err := compiled()
	if err != nil {
		return output, fmt.Errorf("date: compile trusted engine: %w", err)
	}
	vm := goja.New()
	if err := InstallZoneResolver(vm); err != nil {
		return output, err
	}
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return output, fmt.Errorf("date: initialize engine: %w", err)
	}
	input, err := jsjson.Decode(vm, raw)
	if err != nil {
		return output, fmt.Errorf("date: decode engine input: %w", err)
	}
	entry := vm.Get("AntgoDateEngine")
	if entry == nil || goja.IsUndefined(entry) || goja.IsNull(entry) {
		return output, fmt.Errorf("date: generated engine entry missing")
	}
	call, ok := goja.AssertFunction(entry.ToObject(vm).Get("evaluate"))
	if !ok {
		return output, fmt.Errorf("date: generated engine evaluator missing")
	}
	result, err := call(goja.Undefined(), input)
	if err != nil {
		return output, fmt.Errorf("date: evaluate engine: %w", err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return output, fmt.Errorf("date: JSON serializer missing")
	}
	encoded, err := stringify(goja.Undefined(), result)
	if err != nil {
		return output, fmt.Errorf("date: encode engine result: %w", err)
	}
	if goja.IsUndefined(encoded) {
		return output, fmt.Errorf("date: engine result is not JSON data")
	}
	if err = json.Unmarshal([]byte(encoded.String()), &output); err != nil {
		return output, fmt.Errorf("date: decode engine result: %w", err)
	}
	return output, nil
}
