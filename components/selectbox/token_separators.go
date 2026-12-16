package selectbox

import (
	"fmt"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"slices"
)

// Keep invalid declarations intact until rendering can return an error. Only
// the mutable legacy slice needs copying; expressions are immutable values.
func cloneTokenSeparators(raw any) any {
	if separators, ok := raw.([]string); ok {
		return slices.Clone(separators)
	}
	return raw
}

// Token expressions describe the synchronous input splitter. Encoding validates
// only its Value scope; SSR does not invoke it with a search value or require an
// array result. The browser applies the native no-split and cap rules at input.
func normalizeTokenSeparators(raw any) ([]string, *protocol.Expression, error) {
	switch value := raw.(type) {
	case nil:
		return nil, nil, nil
	case []string:
		return slices.Clone(value), nil, nil
	case expr.Expression:
		tree, err := configuration.SelectExpression(value)
		if err != nil {
			return nil, nil, fmt.Errorf("selectbox: tokenSeparators: %w", err)
		}
		// An unset expression is unspecified, just like SelectFilter and
		// FilterSort; it does not create a function-mode declaration.
		return nil, tree, nil
	default:
		return nil, nil, fmt.Errorf("selectbox: tokenSeparators requires []string or expr.Expression")
	}
}
