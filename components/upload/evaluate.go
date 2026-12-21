package upload

import (
	"context"

	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("upload", "AntgoUpload", program, nil)

func run(ctx context.Context, input, out any) error {
	return evaluation.Call(ctx, "prepare", input, out)
}
