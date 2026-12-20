package tree

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"sync"
	"time"
)

type nodeView struct {
	Index                   int                    `json:"index"`
	Key                     protocol.ComputedValue `json:"key"`
	Pos                     string                 `json:"pos"`
	Level                   int                    `json:"level"`
	IsStart                 []bool                 `json:"isStart"`
	IsEnd                   []bool                 `json:"isEnd"`
	Expanded                bool                   `json:"expanded"`
	Selected                bool                   `json:"selected"`
	Checked                 bool                   `json:"checked"`
	HalfChecked             bool                   `json:"halfChecked"`
	Loaded                  bool                   `json:"loaded"`
	Loading                 bool                   `json:"loading"`
	Active                  bool                   `json:"active"`
	Leaf                    bool                   `json:"leaf"`
	Disabled                bool                   `json:"disabled"`
	Selectable              bool                   `json:"selectable"`
	Checkable               bool                   `json:"checkable"`
	DisableCheckbox         bool                   `json:"disableCheckbox"`
	DisableCheckboxDeclared bool                   `json:"disableCheckboxDeclared"`
	IsLeafDeclared          bool                   `json:"isLeafDeclared"`
	Draggable               bool                   `json:"draggable"`
	Dragging                bool                   `json:"dragging"`
	DragOver                bool                   `json:"dragOver"`
	DragOverGapTop          bool                   `json:"dragOverGapTop"`
	DragOverGapBottom       bool                   `json:"dragOverGapBottom"`
	DropTarget              bool                   `json:"dropTarget"`
	DropContainer           bool                   `json:"dropContainer"`
	Filtered                bool                   `json:"filtered"`
	TitleText               string                 `json:"titleText"`
	TitleDefault            bool                   `json:"titleDefault"`
	TitleScalar             protocol.ComputedValue `json:"titleScalar"`
}
type virtualRange struct {
	Start               int      `json:"start"`
	End                 int      `json:"end"`
	Offset              *float64 `json:"offset"`
	ScrollHeight        *float64 `json:"scrollHeight"`
	UseVirtual          bool     `json:"useVirtual"`
	InVirtual           bool     `json:"inVirtual"`
	VerticalScrollbar   bool     `json:"verticalScrollbar"`
	HorizontalScrollbar bool     `json:"horizontalScrollbar"`
}
type treeLayout struct {
	Rows        []nodeView               `json:"rows"`
	All         []nodeView               `json:"all"`
	Expanded    protocol.ComputedValue   `json:"expanded"`
	Selected    protocol.ComputedValue   `json:"selected"`
	Checked     protocol.ComputedValue   `json:"checked"`
	HalfChecked protocol.ComputedValue   `json:"halfChecked"`
	Loaded      protocol.ComputedValue   `json:"loaded"`
	Active      protocol.ComputedValue   `json:"active"`
	Range       virtualRange             `json:"range"`
	Styles      []protocol.SemanticState `json:"styles"`
	Parts       []string                 `json:"parts"`
	CSS         string                   `json:"css"`
}

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-tree-ssr.js", program, true) })

// SSR uses the same native tree state and layout as the browser.
func evaluate(ctx context.Context, input any) (treeLayout, error) {
	var out treeLayout
	raw, err := json.Marshal(input)
	if err != nil {
		return out, err
	}
	data, err := run(ctx, "prepareConfigSSR", raw)
	if err != nil {
		return out, err
	}
	err = json.Unmarshal(data, &out)
	return out, err
}
func encodeData(ctx context.Context, input []json.RawMessage) ([]protocol.ComputedValue, error) {
	// Key/Title-only trees have no user JSON to convert in the JS VM.
	plain := true
	for _, record := range input {
		if string(record) != "{}" {
			plain = false
			break
		}
	}
	if plain {
		nodes := make([]protocol.ComputedValue, len(input))
		for i := range nodes {
			nodes[i] = protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: map[string]protocol.ComputedValue{}}}
		}
		return nodes, ctx.Err()
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return nil, err
	}
	data, err := run(ctx, "encodeData", raw)
	if err != nil {
		return nil, err
	}
	var out []protocol.ComputedValue
	err = json.Unmarshal(data, &out)
	return out, err
}

// The bundled module exposes its methods through JavaScript getters.
// Invoke them through a callable so a concurrent interrupt returns an error
// instead of escaping Object.Get as a panic.
func treeMethod(vm *goja.Runtime, method string) (goja.Callable, error) {
	get, ok := goja.AssertFunction(vm.Get("Reflect").ToObject(vm).Get("get"))
	if !ok {
		return nil, fmt.Errorf("tree: missing Reflect.get")
	}
	value, err := get(goja.Undefined(), vm.Get("AntgoTree"), vm.ToValue(method))
	if err != nil {
		return nil, fmt.Errorf("tree: resolve SSR %s: %w", method, err)
	}
	call, ok := goja.AssertFunction(value)
	if !ok {
		return nil, fmt.Errorf("tree: missing SSR %s", method)
	}
	return call, nil
}

func run(ctx context.Context, method string, raw json.RawMessage) (json.RawMessage, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	code, err := compiled()
	if err != nil {
		return nil, err
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return nil, fmt.Errorf("tree: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return nil, err
	}
	call, err := treeMethod(vm, method)
	if err != nil {
		return nil, err
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return nil, fmt.Errorf("tree: SSR %s: %w", method, err)
	}
	stringify, ok := goja.AssertFunction(vm.Get("JSON").ToObject(vm).Get("stringify"))
	if !ok {
		return nil, fmt.Errorf("tree: missing JSON serializer")
	}
	output, err := stringify(goja.Undefined(), result)
	if err != nil {
		return nil, err
	}
	if goja.IsUndefined(output) {
		return nil, fmt.Errorf("tree: SSR returned undefined")
	}
	return json.RawMessage(output.String()), nil
}
