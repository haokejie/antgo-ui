package inputeval_test

import (
	"context"
	"errors"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/inputeval"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"testing"
)

func TestCountCapabilityAndCancellationAreExplicit(t *testing.T) {
	tree := expr.Graphemes(expr.Value())
	if _, err := tree.JSON(false); err == nil {
		t.Fatal("Count-only library leaked into ordinary transform scope")
	}
	if _, err := tree.JSON(true); err == nil {
		t.Fatal("Count-only library leaked into normalize scope")
	}
	if _, err := tree.InputCountJSON(); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := inputeval.Evaluate(ctx, protocol.InputCount{}, true, "value", nil); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}
