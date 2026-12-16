package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"math"
	"strings"
)

type Ref struct{ id string }

func NewRef(id string) Ref            { return Ref{id: id} }
func (r Ref) ID() string              { return r.id }
func (r Ref) NativeElementID() string { return r.id }

type ScrollAlign string

const (
	ScrollNearest ScrollAlign = "nearest"
	ScrollStart   ScrollAlign = "start"
	ScrollCenter  ScrollAlign = "center"
	ScrollEnd     ScrollAlign = "end"
)

type ScrollToOptions struct {
	Top, Offset option.Value[float64]
	Index       option.Value[int]
	Key         any
	Align       ScrollAlign
}

// ScrollTo retains the pixel-offset shorthand. ScrollToRow also addresses a
// current row by its data index or key; an explicit Top takes precedence.
func (r Ref) ScrollTo(top float64) event.Action {
	return r.ScrollToRow(ScrollToOptions{Top: option.Some(top)})
}

func (r Ref) ScrollToRow(options ScrollToOptions) event.Action {
	data := map[string]any{"action": "scroll"}
	var err error
	if options.Top.IsNull() || options.Offset.IsNull() || options.Index.IsNull() {
		err = fmt.Errorf("table: scroll options cannot be null")
	}
	for name, value := range map[string]option.Value[float64]{"top": options.Top, "offset": options.Offset} {
		if n, ok := value.Get(); ok {
			if math.IsNaN(n) || math.IsInf(n, 0) {
				err = fmt.Errorf("table: finite scroll offset required")
			}
			data[name] = n
		}
	}
	if index, ok := options.Index.Get(); ok {
		if index < 0 || uint64(index) > 9007199254740991 {
			err = fmt.Errorf("table: scroll index requires a nonnegative safe integer")
		}
		data["index"] = index
	}
	if options.Key != nil {
		key, keyErr := primitiveKey(options.Key)
		if keyErr != nil {
			err = keyErr
		} else {
			data["key"] = key
		}
	}
	if options.Align != "" {
		if options.Align != ScrollNearest && options.Align != ScrollStart && options.Align != ScrollCenter && options.Align != ScrollEnd {
			err = fmt.Errorf("table: invalid scroll alignment")
		}
		data["align"] = options.Align
	}
	if !options.Top.IsSet() && !options.Index.IsSet() && options.Key == nil {
		err = fmt.Errorf("table: scroll requires top, index or key")
	}
	raw, encodeErr := json.Marshal(data)
	if encodeErr != nil {
		err = encodeErr
	}
	return refAction{ref: r, data: raw, err: err}
}

type refAction struct {
	ref  Ref
	data json.RawMessage
	err  error
}

func validateRef(r Ref) error {
	if r.id == "" || strings.ContainsAny(r.id, " \t\r\n\x00") {
		return fmt.Errorf("table: a stable Ref is required")
	}
	return nil
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	if err := validateRef(a.ref); err != nil {
		return nil, err
	}
	return event.NewCommand("table.control", a.ref.id, a.data).JSON(ctx)
}

type NativeElementDescriptor struct {
	ID        string `json:"id"`
	Root      string `json:"root"`
	Component string `json:"component"`
}

// Query addresses a live Table capability; it does not retain a DOM object.
type Query[R any] struct{ ref Ref }

func (r Ref) GetNativeElement() Query[NativeElementDescriptor] {
	return Query[NativeElementDescriptor]{ref: r}
}

type capture[R any] struct {
	query       Query[R]
	destination state.Ref[R]
}

func Capture[R any](query Query[R], destination state.Ref[R]) event.Command {
	return event.Send(capture[R]{query: query, destination: destination})
}

func (c capture[R]) JSON(ctx context.Context) (json.RawMessage, error) {
	if err := validateRef(c.query.ref); err != nil {
		return nil, err
	}
	shape, err := codec.For[R]()
	if err != nil {
		return nil, err
	}
	target, _, err := state.Bind(c.destination).Resolve(ctx)
	if err != nil {
		return nil, err
	}
	return event.NewCommand("table.read", c.query.ref.id, protocol.TableRead{Destination: target, Result: shape}).JSON(ctx)
}
