// Package imagepolicy owns the shared, build-fingerprinted image admission profile.
package imagepolicy

import (
	_ "embed"
	"encoding/json"
)

//go:embed policy.json
var data []byte

type Definition struct{ Control, Scheme, Escape, AuthorityEnd, RasterData, VectorData string }

func Source() Definition {
	var source Definition
	if err := json.Unmarshal(data, &source); err != nil {
		panic(err)
	}
	return source
}
