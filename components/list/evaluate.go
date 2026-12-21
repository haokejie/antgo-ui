package list

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/ssreval"
	"sync"
	"time"
)

type listPlan struct {
	Styles   []protocol.SemanticStyle `json:"styles"`
	Current  float64                  `json:"current"`
	PageSize float64                  `json:"pageSize"`
	Total    float64                  `json:"total"`
	Position string                   `json:"position"`
	Indices  []int                    `json:"indices"`
	ColStyle map[string]string        `json:"colStyle"`
}

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-list-ssr.js", program, true) })

func evaluate(ctx context.Context, input any) (listPlan, error) {
	var out listPlan
	if err := ctx.Err(); err != nil {
		return out, err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return out, err
	}
	code, err := compiled()
	if err != nil {
		return out, err
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return out, fmt.Errorf("list: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return out, err
	}
	call, err := ssreval.Method(vm, "list", vm.Get("AntgoList"), "prepareSSR")
	if err != nil {
		return out, err
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return out, err
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return out, fmt.Errorf("list: missing JSON serializer")
	}
	output, err := stringify(goja.Undefined(), result)
	if err != nil {
		return out, err
	}
	if goja.IsUndefined(output) {
		return out, fmt.Errorf("list: undefined SSR result")
	}
	err = json.Unmarshal([]byte(output.String()), &out)
	return out, err
}
