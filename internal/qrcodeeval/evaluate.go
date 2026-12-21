// Package qrcodeeval runs the fixed QRCode encoder shared with the browser.
package qrcodeeval

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/ssreval"
	"sync"
	"time"

	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

var compiled = sync.OnceValues(func() (*goja.Program, error) { return goja.Compile("antgo-qrcode-ssr.js", program, true) })

func Plan(ctx context.Context, input protocol.QRCodePlanInput) (protocol.QRCodePlan, error) {
	var output protocol.QRCodePlan
	if err := ctx.Err(); err != nil {
		return output, err
	}
	raw, err := protocol.Marshal("QRCodePlanInput", input)
	if err != nil {
		return output, err
	}
	var data any
	if err = json.Unmarshal(raw, &data); err != nil {
		return output, err
	}
	code, err := compiled()
	if err != nil {
		return output, fmt.Errorf("qrcode: compile encoder: %w", err)
	}
	vm := goja.New()
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return output, fmt.Errorf("qrcode: initialize encoder: %w", err)
	}
	call, err := ssreval.Method(vm, "qrcode", vm.Get("AntgoQRCode"), "plan")
	if err != nil {
		return output, err
	}
	result, err := call(goja.Undefined(), vm.ToValue(data))
	if err != nil {
		return output, fmt.Errorf("qrcode: encode: %w", err)
	}
	if err = vm.ExportTo(result, &output); err != nil {
		return output, fmt.Errorf("qrcode: decode plan: %w", err)
	}
	if _, err = protocol.Marshal("QRCodePlan", output); err != nil {
		return output, fmt.Errorf("qrcode: invalid calculated geometry: %w", err)
	}
	return output, nil
}
