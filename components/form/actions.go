package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
)

type ScrollOptions = config.ScrollOptions

// FieldData updates only specified values and metadata. Empty message slices clear messages.
type FieldData struct {
	Name                NamePath
	Value               option.Value[any]
	Errors, Warnings    []string
	Touched, Validating option.Value[bool]
}

type actionError struct{ err error }

func (a actionError) JSON(context.Context) (json.RawMessage, error) { return nil, a.err }
func invalidAction(err error) event.Command                         { return event.Send(actionError{err}) }

// SetFields returns an action applying values and metadata to the current form.
func (r refBase) SetFields(fields ...FieldData) event.Command {
	c, err := r.valueCodec()
	if err != nil {
		return invalidAction(err)
	}
	wire, err := encodeFields(c, fields)
	if err != nil {
		return invalidAction(err)
	}
	return r.action(event.NewCommand("form.fields", r.id, wire))
}

func encodeFields(c protocol.Codec, fields []FieldData) (protocol.FormFields, error) {
	wire := protocol.FormFields{Fields: make([]protocol.FormFieldData, len(fields))}
	for i, field := range fields {
		parts, err := field.Name.Parts()
		if err != nil {
			return protocol.FormFields{}, err
		}
		path := wireListPath(parts)
		leaf, _, _, err := codec.At(c, nil, listParts(path))
		if err != nil {
			return protocol.FormFields{}, err
		}
		value, err := initialJSON(field.Value)
		if err != nil {
			return protocol.FormFields{}, err
		}
		if value != nil {
			if err = codec.Validate(leaf, value); err != nil {
				return protocol.FormFields{}, err
			}
		}
		out := protocol.FormFieldData{Name: path, Value: value}
		for _, flag := range []struct {
			value  option.Value[bool]
			target **bool
		}{{field.Touched, &out.Touched}, {field.Validating, &out.Validating}} {
			if flag.value.IsNull() {
				return protocol.FormFields{}, fmt.Errorf("form: field metadata cannot be null")
			}
			if value, ok := flag.value.Get(); ok {
				*flag.target = &value
			}
		}
		if field.Errors != nil {
			out.Errors = &protocol.FormFieldMessages{Messages: append([]string{}, field.Errors...)}
		}
		if field.Warnings != nil {
			out.Warnings = &protocol.FormFieldMessages{Messages: append([]string{}, field.Warnings...)}
		}
		wire.Fields[i] = out
	}
	return wire, nil
}

// ScrollToField scrolls to a registered control, optionally focusing it.
func (r refBase) ScrollToField(name NamePath, options ScrollOptions) event.Command {
	parts, err := name.Parts()
	if err != nil {
		return invalidAction(err)
	}
	wire, err := options.Wire()
	if err != nil {
		return invalidAction(err)
	}
	return r.action(event.NewCommand("form.scroll", r.id, protocol.FormFieldScroll{Name: wireListPath(parts), Options: wire}))
}

// FocusField focuses a registered control without changing its value.
func (r refBase) FocusField(name NamePath) event.Command {
	parts, err := name.Parts()
	if err != nil {
		return invalidAction(err)
	}
	return r.action(event.NewCommand("form.focus", r.id, wireListPath(parts)))
}
