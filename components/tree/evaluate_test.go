package tree

import (
	"context"
	"errors"
	"github.com/dop251/goja"
	"testing"
)

func TestSSRMethodCancellationDuringExportGetter(t *testing.T) {
	vm := goja.New()
	program, err := compiled()
	if err != nil {
		t.Fatal(err)
	}
	if _, err = vm.RunProgram(program); err != nil {
		t.Fatal(err)
	}
	if _, err = treeMethod(vm, "prepareConfigSSR"); err != nil {
		t.Fatal(err)
	}
	vm.Interrupt(context.Canceled)
	if _, err = treeMethod(vm, "prepareConfigSSR"); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected request cancellation from getter, got %v", err)
	}
}
