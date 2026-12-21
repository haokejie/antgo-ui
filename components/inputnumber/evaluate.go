package inputnumber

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

type numberView struct {
	Input        string  `json:"input"`
	Value        *string `json:"value"`
	NaN          bool    `json:"nan"`
	OutOfRange   bool    `json:"outOfRange"`
	UpDisabled   bool    `json:"upDisabled"`
	DownDisabled bool    `json:"downDisabled"`
}

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("antgo-inputnumber-ssr.js", program, true)
})

// SSR运行客户端同一份mini-decimal与expr程序，不在Go中另算十进制。
func evaluate(ctx context.Context, input any) (numberView, error) {
	if err := ctx.Err(); err != nil {
		return numberView{}, err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return numberView{}, err
	}
	code, err := compiled()
	if err != nil {
		return numberView{}, err
	}
	vm := goja.New()
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	vm.SetMaxCallStackSize(256)
	callCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	stop := context.AfterFunc(callCtx, func() { vm.Interrupt(callCtx.Err()) })
	defer stop()
	if _, err = vm.RunProgram(code); err != nil {
		return numberView{}, fmt.Errorf("inputnumber: initialize SSR: %w", err)
	}
	data, err := jsjson.Decode(vm, raw)
	if err != nil {
		return numberView{}, err
	}
	call, err := ssreval.Method(vm, "inputnumber", vm.Get("AntgoInputNumber"), "prepareSSR")
	if err != nil {
		return numberView{}, err
	}
	result, err := call(goja.Undefined(), data)
	if err != nil {
		return numberView{}, fmt.Errorf("inputnumber: SSR: %w", err)
	}
	// 仅导出显示结果，业务字符串仍保存在原wire中供浏览器无损恢复。
	var out numberView
	if err = vm.ExportTo(result, &out); err != nil {
		return out, err
	}
	return out, nil
}
