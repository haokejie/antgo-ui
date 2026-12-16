// Package datevalue validates the date wire atom through the same thin program
// used by browser Models. It does not load Dayjs or a picker runtime.
package datevalue

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"sync"

	"github.com/dop251/goja"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-date-value.js", program, true)
})

// Decode rejects duplicate fields before creating a JavaScript data graph.
func Decode(raw []byte) (protocol.DateValue, error) {
	var result protocol.DateValue
	if err := protocol.CheckUniqueJSON(raw, 16); err != nil {
		return result, fmt.Errorf("date: %w", err)
	}
	encoded, err := run("readDateValue", raw)
	if err == nil {
		err = json.Unmarshal(encoded, &result)
	}
	return result, err
}

func Validate(value protocol.DateValue) error {
	raw, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("date: encode value: %w", err)
	}
	_, err = run("readDateValue", raw)
	return err
}

// Epoch requires all seven civil fields and returns an exact, TimeClip-bounded
// civil-minus-offset instant. No host time zone participates in the equation.
func Epoch(civil protocol.DateCivil, offsetSeconds int) (int64, error) {
	raw, err := json.Marshal(struct {
		Civil  protocol.DateCivil `json:"civil"`
		Offset int                `json:"offset"`
	}{civil, offsetSeconds})
	if err != nil {
		return 0, fmt.Errorf("date: encode epoch input: %w", err)
	}
	encoded, err := run("epochInput", raw)
	if err != nil {
		return 0, err
	}
	var result int64
	err = json.Unmarshal(encoded, &result)
	return result, err
}

func run(method string, raw []byte) ([]byte, error) {
	code, err := compiled()
	if err != nil {
		return nil, fmt.Errorf("date: compile validator: %w", err)
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(128)
	if _, err = vm.RunProgram(code); err != nil {
		return nil, fmt.Errorf("date: initialize validator: %w", err)
	}
	input, err := jsjson.Decode(vm, raw)
	if err != nil {
		return nil, fmt.Errorf("date: decode input: %w", err)
	}
	entry := vm.Get("AntgoDateValue").ToObject(vm)
	var args []goja.Value
	if method == "epochInput" {
		method = "epoch"
		object := input.ToObject(vm)
		args = []goja.Value{object.Get("civil"), object.Get("offset")}
	} else {
		args = []goja.Value{input}
	}
	call, ok := goja.AssertFunction(entry.Get(method))
	if !ok {
		return nil, fmt.Errorf("date: generated validator entry missing")
	}
	result, err := call(goja.Undefined(), args...)
	if err != nil {
		return nil, fmt.Errorf("date: validate: %w", err)
	}
	stringify, _ := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	encoded, err := stringify(goja.Undefined(), result)
	if err != nil {
		return nil, fmt.Errorf("date: encode result: %w", err)
	}
	return []byte(encoded.String()), nil
}
