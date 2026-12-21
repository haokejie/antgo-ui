// Package ssreval executes trusted component projections with JSON-only inputs and outputs.
package ssreval

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
)

// Metrics counts JSON projections handled by this package for an opted-in
// render tree. No input values or VM references escape into the counters.
type Metrics struct {
	VMs, Calls, InputBytes atomic.Uint64
}

type metricsKey struct{}

func WithMetrics(ctx context.Context, metrics *Metrics) context.Context {
	return context.WithValue(ctx, metricsKey{}, metrics)
}

type Program struct {
	name, global string
	compile      func() (*goja.Program, error)
	install      func(*goja.Runtime) error
}

func New(name, global, source string, install func(*goja.Runtime) error) *Program {
	return &Program{name: name, global: global, install: install, compile: sync.OnceValues(func() (*goja.Program, error) {
		return goja.Compile("antgo-"+name+"-ssr.js", source, true)
	})}
}

type renderKey struct{}

// WithRender bounds reusable runtimes to a single document or fragment render.
// A new render replaces the pool, even if it inherits the caller's context.
func WithRender(ctx context.Context) context.Context {
	return context.WithValue(ctx, renderKey{}, new(sync.Map))
}

// ForRender is for pure programs whose exports never retain caller state.
// Programs are isolated by identity. Call checks out each VM exclusively, so
// an overlapping call uses its own VM and a failed call cannot poison a sibling.
func (p *Program) ForRender(ctx context.Context) context.Context {
	pool, ok := ctx.Value(renderKey{}).(*sync.Map)
	if !ok {
		return p.Begin(ctx)
	}
	slot, ok := pool.Load(p)
	if !ok {
		slot, _ = pool.LoadOrStore(p, new(atomic.Pointer[goja.Runtime]))
	}
	return context.WithValue(ctx, p, slot)
}

// Begin gives one render its own evaluator. A nested render gets another slot,
// and a concurrent or reentrant call can never borrow a VM that is executing.
func (p *Program) Begin(ctx context.Context) context.Context {
	return context.WithValue(ctx, p, new(atomic.Pointer[goja.Runtime]))
}

func (p *Program) Call(ctx context.Context, method string, input, out any) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	var raw []byte
	if data, ok := input.(json.RawMessage); ok {
		if !json.Valid(data) {
			return fmt.Errorf("%s: invalid SSR input JSON", p.name)
		}
		raw = data
	} else {
		data, err := json.Marshal(input)
		if err != nil {
			return err
		}
		raw = data
	}
	slot, _ := ctx.Value(p).(*atomic.Pointer[goja.Runtime])
	var vm *goja.Runtime
	if slot != nil {
		vm = slot.Swap(nil)
	}
	fresh := vm == nil
	if metrics, _ := ctx.Value(metricsKey{}).(*Metrics); metrics != nil {
		metrics.Calls.Add(1)
		metrics.InputBytes.Add(uint64(len(raw)))
		if fresh {
			metrics.VMs.Add(1)
		}
	}
	if fresh {
		vm = goja.New()
		vm.SetMaxCallStackSize(256)
		if p.install != nil {
			if err := p.install(vm); err != nil {
				return err
			}
		}
	}
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	reusable := false
	defer func() {
		// Interrupt is asynchronous. Never recycle a VM if it may still be interrupted.
		if stop() && reusable && slot != nil {
			slot.CompareAndSwap(nil, vm)
		}
	}()
	if fresh {
		code, err := p.compile()
		if err != nil {
			return err
		}
		if _, err = vm.RunProgram(code); err != nil {
			return fmt.Errorf("%s: initialize SSR: %w", p.name, err)
		}
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return err
	}
	call, err := Method(vm, p.name, vm.Get(p.global), method)
	if err != nil {
		return err
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return fmt.Errorf("%s: SSR %s: %w", p.name, method, err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return fmt.Errorf("%s: missing JSON serializer", p.name)
	}
	value, err := stringify(goja.Undefined(), result)
	if err != nil {
		return err
	}
	if goja.IsUndefined(value) {
		return fmt.Errorf("%s: undefined SSR result", p.name)
	}
	if err = json.Unmarshal([]byte(value.String()), out); err != nil {
		return err
	}
	if err = callCtx.Err(); err != nil {
		return err
	}
	reusable = true
	return nil
}

// Method resolves a generated export through a callable. The generated JS uses
// getters, where a concurrent interrupt would escape a direct Object.Get as a panic.
func Method(vm *goja.Runtime, name string, entry goja.Value, method string) (goja.Callable, error) {
	get, ok := goja.AssertFunction(vm.Get("Reflect").ToObject(vm).Get("get"))
	if !ok {
		return nil, fmt.Errorf("%s: missing Reflect.get", name)
	}
	v, err := get(goja.Undefined(), entry, vm.ToValue(method))
	if err != nil {
		return nil, fmt.Errorf("%s: resolve SSR %s: %w", name, method, err)
	}
	call, ok := goja.AssertFunction(v)
	if !ok {
		return nil, fmt.Errorf("%s: missing SSR %s", name, method)
	}
	return call, nil
}
