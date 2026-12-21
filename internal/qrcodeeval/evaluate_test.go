package qrcodeeval

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
	"testing"
)

func TestPlanUsesSharedEncoderAndPreservesNativeGeometry(t *testing.T) {
	margin := 2.9
	input := protocol.QRCodePlanInput{Value: json.RawMessage(`["123456789","中文😀"]`), Size: 180, Level: "H", MarginSize: &margin, Icon: true, IconWidth: 37.5, IconHeight: 22.25}
	plan, err := Plan(t.Context(), input)
	if err != nil {
		t.Fatal(err)
	}
	if plan.Margin != 2 || plan.NumCells != float64(len(plan.Cells))+4 || plan.Image == nil || plan.Image.Excavation == nil || plan.Image.CrossOrigin != "anonymous" || plan.Path == plan.SvgPath || !strings.HasPrefix(plan.Path, "M") {
		t.Fatal("shared matrix or icon geometry missing")
	}
	changed := input
	changed.Value = json.RawMessage(`"123456789中文😀"`)
	other, err := Plan(t.Context(), changed)
	if err != nil {
		t.Fatal(err)
	}
	if plan.Path == other.Path {
		t.Fatal("segment boundaries were collapsed")
	}
}
func TestPlanCancellationAndEncoderErrorsAreReturned(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := Plan(ctx, protocol.QRCodePlanInput{})
	if !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
	value, _ := json.Marshal(strings.Repeat("x", 10000))
	_, err = Plan(t.Context(), protocol.QRCodePlanInput{Value: value, Size: 160, Level: "M", IconWidth: 40, IconHeight: 40})
	if err == nil || !strings.Contains(err.Error(), "Data too long") {
		t.Fatal("capacity error was hidden", err)
	}
}

func TestLargestByteSymbol(t *testing.T) {
	raw, err := json.Marshal(strings.Repeat("x", 2953))
	if err != nil {
		t.Fatal(err)
	}
	got, err := Plan(t.Context(), protocol.QRCodePlanInput{Value: raw, Size: 180, Level: "L", IconWidth: 40, IconHeight: 40})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Cells) != 177 || got.NumCells != 177 {
		t.Fatalf("version 40 side = %v", got.NumCells)
	}
}
