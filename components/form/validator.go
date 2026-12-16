package form

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
)

func validateRuleCodec(rule protocol.FormRule, values protocol.Codec) error {
	for _, field := range rule.Fields {
		if err := validateRuleCodec(field, values); err != nil {
			return err
		}
	}
	if rule.DefaultField != nil {
		if err := validateRuleCodec(*rule.DefaultField, values); err != nil {
			return err
		}
	}
	if rule.Validator == nil {
		return nil
	}
	expected, err := protocol.Marshal("Codec", values)
	if err != nil {
		return err
	}
	actual, err := protocol.Marshal("Codec", rule.Validator.Values)
	if err != nil {
		return err
	}
	if !bytes.Equal(expected, actual) {
		return fmt.Errorf("form: validator values codec does not match this Form")
	}
	return nil
}

// Validation is a snapshot of the form values and field being validated.
// Dependencies should declare any other fields read by the handler.
type Validation[T any] struct {
	Values T        `json:"values"`
	Name   NamePath `json:"name"`
	// Value is the current rule value after its synchronous Transform. Values and
	// Field retain the original complete store snapshot.
	Value  value.Value `json:"value"`
	values json.RawMessage
}

func (v Validation[T]) Field(path NamePath) (json.RawMessage, bool, error) {
	return submittedField(v.Values, v.values, path, false)
}
func (Validation[T]) AntGoDataSchema() (json.RawMessage, error) {
	values, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"values": values, "name": {Kind: "path"}, "value": {Kind: "value"}}, Required: []string{"values", "name", "value"}})
}
func (v *Validation[T]) UnmarshalJSON(raw []byte) error {
	shape, err := codec.For[Validation[T]]()
	if err != nil {
		return err
	}
	if err = codec.Validate(shape, raw); err != nil {
		return err
	}
	var wire struct {
		Values json.RawMessage `json:"values"`
		Name   NamePath        `json:"name"`
		Value  value.Value     `json:"value"`
	}
	if err = json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	var values T
	if err = json.Unmarshal(wire.Values, &values); err != nil {
		return err
	}
	next := Validation[T]{Values: values, Name: wire.Name, Value: wire.Value, values: append(json.RawMessage{}, wire.Values...)}
	if _, _, err = next.Field(next.Name); err != nil {
		return err
	}
	*v = next
	return nil
}

// Validator is an explicit HTTP endpoint. Register it through App.EventHandler.
type Validator[T any] struct {
	endpoint *event.Endpoint[Validation[T]]
	ref      ValidatorRef
}

// ValidatorRef is an immutable, typed validator description for a Rule.
type ValidatorRef struct{ descriptor *protocol.FormValidator }

func (v ValidatorRef) IsSet() bool { return v.descriptor != nil }
func NewValidator[T any](path string, handler func(context.Context, Validation[T]) ([]string, error)) (*Validator[T], error) {
	if handler == nil {
		return nil, fmt.Errorf("form: nil validation handler")
	}
	values, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	endpoint, err := event.NewEndpoint[Validation[T]](path, func(ctx context.Context, request Validation[T]) (event.Result, error) {
		errors, err := handler(ctx, request)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Validation: &event.ValidationResult{Errors: append([]string{}, errors...)}}, nil
	}, event.WithKind(event.Validation))
	if err != nil {
		return nil, err
	}
	raw, err := endpoint.Binding().JSON(context.Background())
	if err != nil {
		return nil, err
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		return nil, err
	}
	return &Validator[T]{endpoint: endpoint, ref: ValidatorRef{descriptor: &protocol.FormValidator{Binding: binding, Values: values}}}, nil
}
func (v *Validator[T]) Path() string                                     { return v.endpoint.Path() }
func (v *Validator[T]) Binding() ValidatorRef                            { return v.ref }
func (v *Validator[T]) ServeHTTP(w http.ResponseWriter, r *http.Request) { v.endpoint.ServeHTTP(w, r) }
