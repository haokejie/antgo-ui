package state_test

import (
	"context"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/state"
)

func TestReferenceIdentityAndInitialSnapshot(t *testing.T) {
	scope := render.NewScope()
	ctx := render.WithScope(context.Background(), scope)
	initial := []string{"initial"}
	ref := state.New("list", initial)
	initial[0] = "mutated"
	for range 2 {
		_, value, err := state.Bind(ref).Resolve(ctx)
		if err != nil || value[0] != "initial" {
			t.Fatalf("value=%v err=%v", value, err)
		}
		value[0] = "changed copy"
	}
	if len(scope.Models()) != 1 {
		t.Fatal("same reference should register once")
	}
	if _, _, err := state.Bind(state.New("list", []string{"initial"})).Resolve(ctx); err == nil {
		t.Fatal("distinct references must not reuse one name")
	}
}

func TestInvalidModelsFailBeforeSerialization(t *testing.T) {
	ctx := render.WithScope(context.Background(), render.NewScope())
	if _, _, err := state.Bind(state.New("function", func() {})).Resolve(ctx); err == nil {
		t.Fatal("function became a model")
	}
	if _, _, err := state.Bind(state.New("large", int64(9007199254740992))).Resolve(ctx); err == nil || !strings.Contains(err.Error(), "lossless") {
		t.Fatalf("unsafe integer accepted: %v", err)
	}
	if _, _, err := state.Bind(state.New("bad name", false)).Resolve(ctx); err == nil {
		t.Fatal("invalid name accepted")
	}
}

func TestConditionsRegisterAllReferencesAndPreserveFalse(t *testing.T) {
	scope := render.NewScope()
	ctx := render.WithScope(context.Background(), scope)
	a := state.New("a", false)
	b := state.New("b", true)
	_, initial, err := state.All(state.Not(a), state.Truth(b)).Resolve(ctx)
	if err != nil || !initial || len(scope.Models()) != 2 {
		t.Fatalf("initial=%v models=%v err=%v", initial, scope.Models(), err)
	}
	if _, _, err := state.All().Resolve(ctx); err == nil {
		t.Fatal("empty condition accepted")
	}
	if _, _, err := state.Not(state.Ref[bool]{}).Resolve(ctx); err == nil {
		t.Fatal("zero reference accepted")
	}
}
