package control

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/schema/domevents"
)

func DOMEvents(ctx context.Context, listeners event.DOMEvents) ([]protocol.DOMListener, error) {
	result := []protocol.DOMListener{}
	seen := map[string]bool{}
	for _, listener := range listeners {
		name := string(listener.Type)
		identity := fmt.Sprintf("%s:%t", name, listener.Capture)
		if !domevents.ValidType(name) || seen[identity] || listener.Passive && listener.PreventDefault {
			return nil, fmt.Errorf("event: invalid or duplicate DOM listener %q", identity)
		}
		seen[identity] = true
		if !listener.Binding.IsSet() {
			return nil, fmt.Errorf("event: missing DOM binding for %s", name)
		}
		binding, err := Event(ctx, listener.Binding)
		if err != nil {
			return nil, err
		}
		result = append(result, protocol.DOMListener{Type: name, Binding: *binding, Capture: listener.Capture, Passive: listener.Passive, PreventDefault: listener.PreventDefault, StopPropagation: listener.StopPropagation})
	}
	return result, nil
}
