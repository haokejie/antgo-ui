package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
)

// Query describes a synchronous read from the mounted Upload. Capture consumes
// it in command order; it never returns a server copy of the browser fileList.
type Query[R any] struct {
	ref  Ref
	kind string
}

func (r Ref) GetFileList() Query[[]File] { return Query[[]File]{ref: r, kind: "file-list"} }

// NativeElementDescriptor identifies Upload's actual wrapping DOM element.
// It carries addresses only; the live element remains in the browser.
type NativeElementDescriptor struct {
	ID        string `json:"id"`
	Root      string `json:"root"`
	Component string `json:"component"`
}

// GetNativeElement reads {id,root,component} for the actual wrapping element.
// The DOM object stays in the browser; RootID addresses that same element.
func (r Ref) GetNativeElement() Query[NativeElementDescriptor] {
	return Query[NativeElementDescriptor]{ref: r, kind: "native-element"}
}

type capture[R any] struct {
	query       Query[R]
	destination state.Ref[R]
}

func (c capture[R]) JSON(ctx context.Context) (json.RawMessage, error) {
	if c.query.kind == "" {
		return nil, fmt.Errorf("upload: zero query")
	}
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
	read := protocol.UploadRead{Query: protocol.UploadQuery{Kind: c.query.kind}, Destination: target, Result: shape}
	return event.NewCommand("upload.read", c.query.ref.RootID(), read).JSON(ctx)
}

// Capture writes the current typed result to an explicit output model. The
// Upload's controlled, uncontrolled or bound fileList remains its sole owner.
func Capture[R any](query Query[R], destination state.Ref[R]) event.Command {
	return event.Send(capture[R]{query: query, destination: destination})
}
