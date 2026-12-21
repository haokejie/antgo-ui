package slider

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/ssreval"
	"sync"
	"time"
)

type dot struct {
	Value  float64 `json:"value"`
	Active bool    `json:"active"`
}
type track struct {
	Start float64 `json:"start"`
	End   float64 `json:"end"`
}
type sliderLayout struct {
	Values    []float64 `json:"values"`
	Disabled  bool      `json:"disabled"`
	Editable  bool      `json:"editable"`
	Direction string    `json:"direction"`
	Tracks    []track   `json:"tracks"`
	Dots      []dot     `json:"dots"`
	Marks     []dot     `json:"marks"`
	CSS       string    `json:"css"`
	AriaTexts []*string `json:"ariaTexts"`
}

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-slider-ssr.js", program, true) })

// SSR和浏览器执行同一份rc-slider数学程序。
func evaluate(ctx context.Context, input any) (sliderLayout, error) {
	var out sliderLayout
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
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return out, fmt.Errorf("slider: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return out, err
	}
	call, err := ssreval.Method(vm, "slider", vm.Get("AntgoSlider"), "prepareSSR")
	if err != nil {
		return out, err
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return out, fmt.Errorf("slider: SSR: %w", err)
	}
	err = vm.ExportTo(result, &out)
	return out, err
}
