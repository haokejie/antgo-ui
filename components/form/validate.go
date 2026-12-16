package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"
)

// ValidateFailed is the rejected result of an explicit validation attempt.
// Message is undefined when the attempt is obsolete without a field error.
type ValidateFailed struct {
	Message     value.Value   `json:"message"`
	Values      value.Value   `json:"values"`
	ErrorFields []FieldErrors `json:"errorFields"`
	OutOfDate   bool          `json:"outOfDate"`
}
type ValidateOptions struct {
	// Names nil selects all registered fields; an empty slice selects none.
	Names        []NamePath
	Recursive    bool
	Dirty        bool
	ValidateOnly bool
	OnSuccess    event.Binding[value.Value]
	OnFailure    event.Binding[ValidateFailed]
}
type validationAction struct {
	read                   Query[value.Value]
	recursive, dirty, only bool
	success                event.Binding[value.Value]
	failure                event.Binding[ValidateFailed]
}

func (a validationAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.read.err != nil {
		return nil, a.read.err
	}
	if a.read.resolve == nil {
		return nil, fmt.Errorf("form: zero validation query")
	}
	read, err := a.read.resolve(ctx)
	if err != nil {
		return nil, err
	}
	success, err := control.Event(ctx, a.success)
	if err != nil {
		return nil, err
	}
	failure, err := control.Event(ctx, a.failure)
	if err != nil {
		return nil, err
	}
	for _, binding := range []*protocol.Binding{success, failure} {
		if binding != nil && binding.Kind == "validation" {
			return nil, fmt.Errorf("form: result callback cannot be a validation endpoint")
		}
	}
	return event.NewCommand("form.validate", read.Form, protocol.FormValidate{Read: read, Recursive: a.recursive, Dirty: a.dirty, ValidateOnly: a.only, OnSuccess: success, OnFailure: failure}).JSON(ctx)
}

// ValidateFields starts an asynchronous local validation after the command
// transaction commits. Callbacks receive the result without invoking Submit.
func (r refBase) ValidateFields(options ValidateOptions) event.Command {
	return event.Send(validationAction{read: r.GetFieldsValue(ValuesOptions{Names: options.Names}), recursive: options.Recursive, dirty: options.Dirty, only: options.ValidateOnly, success: options.OnSuccess, failure: options.OnFailure})
}
