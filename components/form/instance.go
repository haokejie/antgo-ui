package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type refBase struct {
	id     string
	token  string
	source func(context.Context) (string, error)
	shape  func() (protocol.Codec, error)
}

func (r refBase) valueCodec() (protocol.Codec, error) {
	if r.shape == nil {
		return protocol.Codec{}, fmt.Errorf("form: zero reference")
	}
	return r.shape()
}
func (r refBase) action(command event.Command) event.Command {
	if r.token == "" {
		return command
	}
	return event.Send(instanceAction{r.id, r.token, command})
}

type instanceAction struct {
	id, token string
	command   event.Command
}

func (a instanceAction) JSON(ctx context.Context) (json.RawMessage, error) {
	raw, err := a.command.JSON(ctx)
	if err != nil {
		return nil, err
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		return nil, err
	}
	return event.NewCommand("form.instance", a.id, protocol.FormInstanceAction{Token: a.token, Operations: []protocol.Command{command}}).JSON(ctx)
}

// Instance addresses a live Form received from a Provider callback. Queries are
// browser reads; Capture/Watch and actions reuse the ordinary Form contract.
type Instance struct {
	refBase
	handle *protocol.FormHandle
}

func (Instance) AntGoDataSchema() (json.RawMessage, error) {
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"form": {Kind: "string"}, "model": {Kind: "string"}, "token": {Kind: "string"}, "codec": {Kind: "string"}}, Required: []string{"form", "model", "token", "codec"}})
}
func (i *Instance) UnmarshalJSON(raw []byte) error {
	h, err := protocol.Decode[protocol.FormHandle]("FormHandle", raw)
	if err != nil {
		return err
	}
	if h.Form == "" || h.Model != "form-"+h.Form || h.Token == "" {
		return fmt.Errorf("form: invalid live instance")
	}
	c, err := protocol.Decode[protocol.Codec]("Codec", json.RawMessage(h.Codec))
	if err != nil {
		return err
	}
	if c.Kind != "object" {
		return fmt.Errorf("form: instance requires an object codec")
	}
	i.handle = &h
	i.refBase = refBase{id: h.Form, token: h.Token, source: func(context.Context) (string, error) { return h.Model, nil }, shape: func() (protocol.Codec, error) { return c, nil }}
	return nil
}
func (i Instance) MarshalJSON() ([]byte, error) {
	if i.handle == nil {
		return nil, fmt.Errorf("form: zero instance")
	}
	return protocol.Marshal("FormHandle", *i.handle)
}
func (i Instance) ID() string { return i.id }

// SetFieldsValue merges a Go value matching the live model codec.
func (i Instance) SetFieldsValue(value any) event.Command { return i.patch(NamePath{}, value, true) }
func (i Instance) SetFieldValue(name NamePath, value any) event.Command {
	return i.patch(name, value, false)
}
func (i Instance) patch(name NamePath, value any, merge bool) event.Command {
	c, err := i.valueCodec()
	if err != nil {
		return invalidAction(err)
	}
	parts := []any{}
	if !merge {
		parts, err = name.Parts()
		if err != nil {
			return invalidAction(err)
		}
	}
	path := wireListPath(parts)
	leaf, _, _, err := codec.At(c, nil, listParts(path))
	if err != nil {
		return invalidAction(err)
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return invalidAction(err)
	}
	if err = codec.Validate(leaf, raw); err != nil {
		return invalidAction(err)
	}
	if i.handle == nil {
		return invalidAction(fmt.Errorf("form: zero instance"))
	}
	return i.action(event.NewCommand("model.patch", i.handle.Model, protocol.ModelPatch{Path: path, Value: raw, Merge: merge}))
}
