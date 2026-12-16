package stepseval

import (
	"context"
	"testing"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

func TestPlanBridgePreservesCollapsedMappingAndOptionalZero(t *testing.T) {
	limit, percent := 3.0, 0.0
	input := protocol.StepPlanInput{
		Current: 3, Responsive: true, Xs: true, MaxCount: &limit, Percent: &percent,
		Items: make([]protocol.StepPlanSource, 8),
	}
	input.Items[1].Status = "error"
	got, err := Plan(context.Background(), input)
	if err != nil {
		t.Fatal(err)
	}
	if got.Type != "" || got.Orientation != "vertical" || got.TitlePlacement != "horizontal" ||
		got.MappedDisplayCurrent != 2 || !got.CanApplyMaxCount || len(got.Display) != 5 ||
		got.Percent == nil || *got.Percent != 0 {
		t.Fatalf("unexpected layout bridge output: %+v", got)
	}
	if got.Display[1].SourceIndex != -1 || got.Display[1].PreviousIndex != 0 ||
		got.Display[1].NextIndex != 3 || got.Display[1].Status != "error" ||
		got.Display[2].SourceIndex != 3 || got.Display[2].Index != 3 || !got.Display[2].Active {
		t.Fatalf("collapsed source identity was lost: %+v", got.Display)
	}
}
