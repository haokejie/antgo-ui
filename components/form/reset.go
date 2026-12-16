package form

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// ResetFields resets named paths. Nil resets the whole Form; an empty slice does
// nothing. Like Reset, it returns a browser action, not a server-side mutation.
func (r refBase) ResetFields(names []NamePath) event.Command {
	if r.id == "" {
		return invalidAction(fmt.Errorf("form: reset requires a Ref"))
	}
	if names == nil {
		return r.Reset()
	}
	c, err := r.valueCodec()
	if err != nil {
		return invalidAction(err)
	}
	paths := make([][]json.RawMessage, len(names))
	for i, name := range names {
		parts, e := name.Parts()
		if e != nil {
			return invalidAction(e)
		}
		paths[i] = wireListPath(parts)
		if _, _, _, e = codec.At(c, nil, listParts(paths[i])); e != nil {
			return invalidAction(e)
		}
	}
	return r.action(event.NewCommand("form.reset", r.id, protocol.FormNames{Paths: paths}))
}
