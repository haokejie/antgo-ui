// Package grid owns the fixed breakpoint vocabulary shared by Go and TypeScript.
package grid

import (
	_ "embed"
	"encoding/json"
)

//go:embed rules.json
var data []byte

type Rules struct {
	Points, Align, Justify, ColumnProperties []string
	ResetSelectors                           []string
	ObserverTokens, MediaTokens              map[string]string
}

// Source is the shared, read-only vocabulary used by every grid.
var Source = func() Rules {
	var result Rules
	if err := json.Unmarshal(data, &result); err != nil {
		panic(err)
	}
	return result
}()
