package inputnumber

import (
	"context"

	"github.com/haokejie/antgo-ui/internal/ssreval"
)

type numberView struct {
	Input        string  `json:"input"`
	Value        *string `json:"value"`
	NaN          bool    `json:"nan"`
	OutOfRange   bool    `json:"outOfRange"`
	UpDisabled   bool    `json:"upDisabled"`
	DownDisabled bool    `json:"downDisabled"`
}

var evaluation = ssreval.New("inputnumber", "AntgoInputNumber", program, nil)

// The evaluator returns only display data. Keep the original decimal strings
// in the component declaration for the browser.
func evaluate(ctx context.Context, input any) (numberView, error) {
	var out numberView
	err := evaluation.Call(evaluation.ForRender(ctx), "prepareSSR", input, &out)
	return out, err
}
