package inputeval_test

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/inputeval"
	"testing"
)

func TestOTPSSRUsesUTF16CellsWithoutLosingSurrogateUnits(t *testing.T) {
	cells, err := inputeval.OTP(context.Background(), "A😀B", nil)
	if err != nil || len(cells) != 4 || cells[1][0] != 0xd83d || cells[2][0] != 0xde00 {
		t.Fatal(err, cells)
	}
}
