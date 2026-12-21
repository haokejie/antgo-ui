// Package stepseval evaluates the Steps layout shared with the browser.
// Its input contains finite layout data; application callbacks stay in Go.
package stepseval

import (
	"context"
	"encoding/json"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("steps", "AntgoSteps", program, nil)

func Begin(ctx context.Context) context.Context { return evaluation.ForRender(ctx) }

func Plan(ctx context.Context, input protocol.StepPlanInput) (protocol.StepsPlan, error) {
	var output protocol.StepsPlan
	if err := ctx.Err(); err != nil {
		return output, err
	}
	raw, err := protocol.Marshal("StepPlanInput", input)
	if err != nil {
		return output, err
	}
	err = evaluation.Call(ctx, "plan", json.RawMessage(raw), &output)
	return output, err
}
