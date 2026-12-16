// Package radiostyles owns the shared structural templates for radio.
package radiostyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("radio", "radio", "radio", data, "component")

var ownerWeight = func() int {
	var r struct{ SemanticOwnerWeight int }
	if err := json.Unmarshal(data, &r); err != nil {
		panic(err)
	}
	return r.SemanticOwnerWeight
}()

func SemanticCSS(owner string, states []protocol.SemanticState) (string, error) {
	return semanticstyles.OwnedCSSPriority(owner, states, ownerWeight)
}
