package semanticstyles

import (
	"slices"
	"testing"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestNumericSourcesValidateAndFollowTheWinningLayer(t *testing.T) {
	numeric := protocol.SemanticStyle{Part: "root", Properties: semantic.Style{"row-gap": "12px", "gap": "3px"}, Order: []string{"row-gap", "gap"}, NumberProperties: []string{"row-gap"}}
	states := func(style protocol.SemanticStyle) []protocol.SemanticState {
		return []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{style}}}
	}
	if err := Validate(states(numeric), "root"); err != nil {
		t.Fatal(err)
	}
	for _, names := range [][]string{{"unknown"}, {"row-gap", "row-gap"}} {
		invalid := numeric
		invalid.NumberProperties = names
		if err := Validate(states(invalid), "root"); err == nil {
			t.Fatal("accepted invalid numeric source", names)
		}
	}
	cleared := protocol.SemanticStyle{Part: "root", Properties: semantic.Style{"row-gap": ""}, NumberProperties: []string{"row-gap"}}
	if err := Validate(states(cleared), "root"); err == nil {
		t.Fatal("accepted an empty numeric source")
	}
	kept := MergeOrderedStyles("root", numeric, OrderedStyle("root", semantic.Style{"color": "red"}))
	if !slices.Equal(kept.NumberProperties, []string{"row-gap"}) {
		t.Fatal("unrelated layer removed numeric source", kept)
	}
	text := MergeOrderedStyles("root", numeric, OrderedStyle("root", semantic.Style{"row-gap": "12px"}))
	if len(text.NumberProperties) != 0 || text.Properties["row-gap"] != "12px" || !slices.Equal(text.Order, []string{"row-gap", "gap"}) {
		t.Fatal("string override kept numeric identity or changed slots", text)
	}
}
