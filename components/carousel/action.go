package carousel

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type controlAction struct {
	ref         Ref
	action      string
	slide       *int
	dontAnimate *bool
	playType    string
	err         error
}

func (r Ref) Next() event.Action { return controlAction{ref: r, action: "next"} }
func (r Ref) Prev() event.Action { return controlAction{ref: r, action: "prev"} }
func (r Ref) GoTo(index int, dontAnimate ...bool) event.Action {
	a := controlAction{ref: r, action: "goTo", slide: &index}
	if len(dontAnimate) > 1 {
		a.err = fmt.Errorf("carousel: GoTo accepts at most one dontAnimate")
	}
	if len(dontAnimate) == 1 {
		a.dontAnimate = &dontAnimate[0]
	}
	return a
}
func (r Ref) AutoPlay(types ...AutoPlayType) event.Action {
	a := controlAction{ref: r, action: "autoPlay"}
	if len(types) > 1 {
		a.err = fmt.Errorf("carousel: AutoPlay accepts at most one play type")
	}
	if len(types) == 1 {
		switch types[0] {
		case Update, Leave, Blur:
			a.playType = string(types[0])
		default:
			a.err = fmt.Errorf("carousel: invalid autoplay type")
		}
	}
	return a
}
func (r Ref) Play() event.Action  { return controlAction{ref: r, action: "play"} }
func (r Ref) Pause() event.Action { return controlAction{ref: r, action: "pause"} }
func (a controlAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if a.ref.id == "" {
		return nil, fmt.Errorf("carousel: zero Ref")
	}
	data := map[string]any{"action": a.action}
	if a.slide != nil {
		data["slide"] = *a.slide
	}
	if a.dontAnimate != nil {
		data["dontAnimate"] = *a.dontAnimate
	}
	if a.playType != "" {
		data["playType"] = a.playType
	}
	if _, e := protocol.Marshal("CarouselControl", data); e != nil {
		return nil, e
	}
	return event.NewCommand("carousel.control", a.ref.id, data).JSON(ctx)
}
