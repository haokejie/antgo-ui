package ssreval

import (
	"context"
	"sync"
	"testing"
	"time"
)

func TestRenderScope(t *testing.T) {
	p := New("test", "Test", `let n=0;const Test={next:()=>++n,fail:()=>{n++;throw Error("failed")},spin:()=>{for(;;){}}}`, nil)
	ctx := p.Begin(t.Context())
	check := func(c context.Context, want int) {
		t.Helper()
		var got int
		if err := p.Call(c, "next", nil, &got); err != nil || got != want {
			t.Errorf("got %v, want %v, err %v", got, want, err)
		}
	}
	check(ctx, 1)
	check(ctx, 2)
	check(p.Begin(ctx), 1)
	check(ctx, 3)
	check(t.Context(), 1)
	check(t.Context(), 1)
	for _, method := range []string{"fail", "spin"} {
		c, cancel := context.WithTimeout(ctx, 25*time.Millisecond)
		var out int
		err := p.Call(c, method, nil, &out)
		cancel()
		if err == nil {
			t.Fatal("expected failure", method)
		}
		check(ctx, 1)
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() { c := p.Begin(ctx); check(c, 1); check(c, 2) })
	}
	wg.Wait()
}

func TestForRenderSharesOnlySuccessfulCallsInOneProgram(t *testing.T) {
	program := func() *Program {
		return New("shared", "Shared", `let n=0;const Shared={next:()=>++n,fail:()=>{n++;throw Error("failed")}}`, nil)
	}
	p, q := program(), program()
	var m Metrics
	ctx := WithRender(WithMetrics(t.Context(), &m))
	check := func(ctx context.Context, p *Program, want int) {
		t.Helper()
		var got int
		if err := p.Call(p.ForRender(ctx), "next", nil, &got); err != nil || got != want {
			t.Fatalf("got %d, want %d, err %v", got, want, err)
		}
	}
	check(ctx, p, 1)
	check(ctx, p, 2)
	check(ctx, q, 1)
	check(WithRender(p.ForRender(ctx)), p, 1)
	check(ctx, p, 3)
	var out int
	if err := p.Call(p.ForRender(ctx), "fail", nil, &out); err == nil {
		t.Fatal("expected failure")
	}
	check(ctx, p, 1)
	if n := m.VMs.Load(); n != 4 {
		t.Fatalf("created %d VMs, want 4", n)
	}
	check(t.Context(), p, 1)
	check(t.Context(), p, 1)
}

func TestForRenderOverlappingCalls(t *testing.T) {
	p := New("shared", "Shared", `let current;const Shared={copy:v=>{current=v;for(let i=0;i<1000;i++){}return current}}`, nil)
	ctx := WithRender(t.Context())
	var wg sync.WaitGroup
	for i := range 12 {
		wg.Go(func() {
			var got int
			if err := p.Call(p.ForRender(ctx), "copy", i, &got); err != nil || got != i {
				t.Errorf("got %d, want %d, err %v", got, i, err)
			}
		})
	}
	wg.Wait()
}
