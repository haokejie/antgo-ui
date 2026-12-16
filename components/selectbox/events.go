package selectbox

import (
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/value"
)

// Focus, Blur and InputKeyDown contain native event snapshots. DOM methods
// remain browser-local; use Events for synchronous listener options.
type Focus = event.DOMEvent
type Blur = event.DOMEvent
type InputKeyDown = event.DOMEvent

// Active is the raw scalar value reported by keyboard or pointer activity.
// It preserves undefined/null and is never wrapped by LabelInValue.
type Active struct {
	Value value.Value `json:"value"`
}

// PopupScroll captures the native event together with the actual list holder's
// scroll position and geometry at the notification time.
type PopupScroll struct {
	Event        event.DOMEvent `json:"event"`
	ScrollTop    float64        `json:"scrollTop"`
	ScrollLeft   float64        `json:"scrollLeft"`
	ClientHeight int            `json:"clientHeight"`
	ClientWidth  int            `json:"clientWidth"`
	ScrollHeight int            `json:"scrollHeight"`
	ScrollWidth  int            `json:"scrollWidth"`
}
