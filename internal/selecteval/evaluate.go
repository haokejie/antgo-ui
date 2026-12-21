// Package selecteval runs the trusted Select search pipeline shared with the
// browser. All caller inputs are data; no application JavaScript is executed.
package selecteval

import (
	"context"
	"encoding/json"

	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("selectbox", "AntgoSelectSearch", program, nil)

func Begin(ctx context.Context) context.Context { return evaluation.ForRender(ctx) }

// Prepare resolves the initial selection through the browser's trusted data,
// metadata and search modules. Input and output are JSON data only.
func Prepare(ctx context.Context, input json.RawMessage) (json.RawMessage, error) {
	return run(ctx, "prepareSSR", input)
}

// Suffix resolves the selected prepared slot with the same expressions as the browser.
func Suffix(ctx context.Context, input json.RawMessage) (json.RawMessage, error) {
	return run(ctx, "suffixSSR", input)
}

func run(ctx context.Context, method string, raw json.RawMessage) (json.RawMessage, error) {
	var out json.RawMessage
	err := evaluation.Call(ctx, method, raw, &out)
	return out, err
}
