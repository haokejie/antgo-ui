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
