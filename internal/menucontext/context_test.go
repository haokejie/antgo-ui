package menucontext

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
	"testing"
)

func TestMenuConsumesOverrideWithoutLeakingToChildrenOrMutatingSiblings(t *testing.T) {
	selectable := false
	frame := Frame{Selectable: &selectable, Mode: "vertical", ClassNames: semantic.ClassNames{"item": "original"}, OrderedStyles: []protocol.SemanticStyle{{Part: "item", Properties: map[string]string{"color": "red"}, Order: []string{"color"}, NumberProperties: []string{"opacity"}}}}
	parent := With(context.Background(), frame)
	frame.ClassNames["item"] = "changed after declaration"
	child, first := Consume(parent)
	first.ClassNames["item"] = "changed by sibling"
	first.OrderedStyles[0].Properties["color"] = "blue"
	first.OrderedStyles[0].Order[0] = "padding"
	first.OrderedStyles[0].NumberProperties[0] = "z-index"
	*first.Selectable = true
	_, nested := Consume(child)
	if nested != nil {
		t.Fatal("Dropdown override leaked into nested Menu")
	}
	_, sibling := Consume(parent)
	if sibling.ClassNames["item"] != "original" || sibling.OrderedStyles[0].Properties["color"] != "red" || sibling.OrderedStyles[0].Order[0] != "color" || sibling.OrderedStyles[0].NumberProperties[0] != "opacity" || *sibling.Selectable {
		t.Fatal("Menu override mutated a sibling declaration")
	}
}
