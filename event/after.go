package event

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"time"
)

type delayedActions struct {
	delay   time.Duration
	binding Binding[struct{}]
}

// After schedules local actions after the current Do succeeds. Repeating the
// same event on the same control restarts its timers. Unmounting cancels them.
func After(delay time.Duration, actions ...Action) Action {
	return delayedActions{delay, Do[struct{}](actions...)}
}

func (a delayedActions) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.delay < time.Millisecond || a.delay > 2147483647*time.Millisecond || a.delay%time.Millisecond != 0 {
		return nil, fmt.Errorf("event: After needs a positive whole number of milliseconds up to 2147483647")
	}
	raw, err := a.binding.JSON(ctx)
	if err != nil {
		return nil, err
	}
	b, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		return nil, err
	}
	for _, cmd := range b.Commands {
		if cmd.Type == "event.after" {
			return nil, fmt.Errorf("event: nested After is not supported")
		}
	}
	return NewCommand("event.after", "", protocol.DelayedActions{Delay: int(a.delay.Milliseconds()), Commands: b.Commands}).JSON(ctx)
}
