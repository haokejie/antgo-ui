package pagination

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/dop251/goja"
)

//go:embed logic.js
var logicSource string
var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-pagination.js", logicSource, true) })

type evaluator struct {
	vm     *goja.Runtime
	object *goja.Object
	cancel func()
}

func newEvaluator(ctx context.Context) (*evaluator, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	program, err := compiled()
	if err != nil {
		return nil, err
	}
	vm := goja.New()
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	vm.SetMaxCallStackSize(256)
	bounded, cancel := context.WithTimeout(ctx, 2*time.Second)
	stop := context.AfterFunc(bounded, func() { vm.Interrupt(bounded.Err()) })
	cleanup := func() { stop(); cancel() }
	if _, err = vm.RunProgram(program); err != nil {
		cleanup()
		return nil, fmt.Errorf("pagination: initialize layout: %w", err)
	}
	return &evaluator{vm, vm.Get("AntgoPagination").ToObject(vm), cleanup}, nil
}
func (e *evaluator) call(name string, args ...any) (goja.Value, error) {
	call, ok := goja.AssertFunction(e.object.Get(name))
	if !ok {
		return nil, fmt.Errorf("pagination: missing trusted %s", name)
	}
	values := make([]goja.Value, len(args))
	for i, arg := range args {
		raw, err := json.Marshal(arg)
		if err != nil {
			return nil, err
		}
		parse, _ := goja.AssertFunction(e.vm.Get("JSON").ToObject(e.vm).Get("parse"))
		values[i], err = parse(goja.Undefined(), e.vm.ToValue(string(raw)))
		if err != nil {
			return nil, err
		}
	}
	return call(e.object, values...)
}
func (e *evaluator) export(name string, out any, args ...any) error {
	v, err := e.call(name, args...)
	if err != nil {
		return fmt.Errorf("pagination: %s: %w", name, err)
	}
	if err = e.vm.ExportTo(v, out); err != nil {
		return fmt.Errorf("pagination: %s result: %w", name, err)
	}
	return nil
}

type itemPlan struct {
	Key             string `json:"key"`
	Type            string `json:"type"`
	Page            string `json:"page"`
	Disabled        bool   `json:"disabled"`
	ControlDisabled bool   `json:"controlDisabled"`
	DisabledClass   bool   `json:"disabledClass"`
	AfterJump       bool   `json:"afterJump"`
	BeforeJump      bool   `json:"beforeJump"`
	Active          bool   `json:"active"`
	TabIndex        int    `json:"tabIndex"`
}

type pagePlan struct {
	Current  float64    `json:"current"`
	PageSize float64    `json:"pageSize"`
	AllPages string     `json:"allPages"`
	JumpPrev string     `json:"jumpPrev"`
	JumpNext string     `json:"jumpNext"`
	Hidden   bool       `json:"hidden"`
	HasPrev  bool       `json:"hasPrev"`
	HasNext  bool       `json:"hasNext"`
	Quick    bool       `json:"quick"`
	Changer  bool       `json:"changer"`
	Range    [2]float64 `json:"range"`
	Calls    []itemPlan `json:"calls"`
	Items    []itemPlan `json:"items"`
}
