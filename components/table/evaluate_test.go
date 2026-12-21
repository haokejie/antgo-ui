package table

import (
	"context"
	"errors"
	"testing"

	"github.com/dop251/goja"
)

func TestCanceledPresentationDropsEvaluator(t *testing.T) {
	program, err := compiled()
	if err != nil {
		t.Fatal(err)
	}
	vm := goja.New()
	if _, err := vm.RunProgram(program); err != nil {
		t.Fatal(err)
	}
	e := evaluator{vm: vm, rows: vm.NewArray()}
	vm.Interrupt(context.Canceled)
	var out any
	err = e.project(t.Context(), "preparePresentation", map[string]any{}, nil, nil, &out)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("expected request cancellation, got %v", err)
	}
	if e.vm != nil || e.rows != nil {
		t.Fatal("canceled evaluator retained its runtime or rows")
	}
}
