package control_test

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"testing"
)

func TestMutuallyExclusiveOwnershipAndExplicitZero(t *testing.T) {
	ctx := render.WithScope(context.Background(), render.NewScope())
	binding := state.Bind(state.New("owned", false))
	if _, _, _, err := control.Resolve(ctx, option.Some(false), option.Value[bool]{}, binding, false); err == nil {
		t.Fatal("Value and Bind conflict accepted")
	}
	if _, _, _, err := control.Resolve(ctx, option.Some(false), option.Some(true), state.Binding[bool]{}, false); err == nil {
		t.Fatal("Value and DefaultValue conflict accepted")
	}
	if _, _, _, err := control.Resolve(ctx, option.Null[bool](), option.Value[bool]{}, state.Binding[bool]{}, false); err == nil {
		t.Fatal("null bool accepted")
	}
	value, controlled, model, err := control.Resolve(ctx, option.Some(false), option.Value[bool]{}, state.Binding[bool]{}, true)
	if err != nil || value || !controlled || model != nil {
		t.Fatalf("explicit false lost: %v %v %v %v", value, controlled, model, err)
	}
}
