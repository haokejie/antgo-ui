package form

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/value"
)

// Field reads the original submitted value, distinguishing absent, null and zero.
// It does not expose or mutate the store's snapshot.
// Whole array values use the submission slot representation described in README.
func (s Submit[T]) Field(path NamePath) (json.RawMessage, bool, error) {
	return submittedField(s.Values, s.values, path, true)
}
func (s Failed[T]) Field(path NamePath) (json.RawMessage, bool, error) {
	return submittedField(s.Values, s.values, path, true)
}
func submittedField[T any](value T, snapshot json.RawMessage, path NamePath, projected bool) (json.RawMessage, bool, error) {
	c, err := valuesCodec[T]()
	if err != nil {
		return nil, false, err
	}
	if snapshot == nil {
		if projected {
			snapshot, err = encodeSubmission(value, nil)
		} else {
			snapshot, err = json.Marshal(value)
		}
		if err != nil {
			return nil, false, err
		}
	}
	wire := c
	if projected {
		wire = projectionCodec(c)
	}
	root, err := codec.Data(wire, snapshot)
	if err != nil {
		return nil, false, err
	}
	parts, err := path.Parts()
	if err != nil {
		return nil, false, err
	}
	var field any
	var present bool
	if projected {
		field, present, err = projectionField(c, root, parts)
	} else {
		_, field, present, err = codec.At(c, root, parts)
	}
	if err != nil || !present {
		return nil, present, err
	}
	raw, err := json.Marshal(field)
	return raw, true, err
}
func (s *Submit[T]) UnmarshalJSON(raw []byte) error {
	c, err := codec.For[Submit[T]]()
	if err != nil {
		return err
	}
	if err = codec.Validate(c, raw); err != nil {
		return err
	}
	var wire struct {
		Values json.RawMessage `json:"values"`
	}
	if err = json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	value, err := decodeSubmission[T](wire.Values)
	if err != nil {
		return err
	}
	*s = Submit[T]{Values: value, values: append(json.RawMessage{}, wire.Values...)}
	return nil
}
func (s *Failed[T]) UnmarshalJSON(raw []byte) error {
	c, err := codec.For[Failed[T]]()
	if err != nil {
		return err
	}
	if err = codec.Validate(c, raw); err != nil {
		return err
	}
	var wire struct {
		Message     value.Value     `json:"message"`
		Values      json.RawMessage `json:"values"`
		ErrorFields []ErrorField    `json:"errorFields"`
		OutOfDate   bool            `json:"outOfDate"`
	}
	if err = json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	value, err := decodeSubmission[T](wire.Values)
	if err != nil {
		return err
	}
	*s = Failed[T]{Message: wire.Message, Values: value, ErrorFields: wire.ErrorFields, OutOfDate: wire.OutOfDate, values: append(json.RawMessage{}, wire.Values...)}
	return nil
}

func (s Submit[T]) MarshalJSON() ([]byte, error) {
	values, err := encodeSubmission(s.Values, s.values)
	if err != nil {
		return nil, err
	}
	return json.Marshal(struct {
		Values json.RawMessage `json:"values"`
	}{values})
}
func (s Failed[T]) MarshalJSON() ([]byte, error) {
	values, err := encodeSubmission(s.Values, s.values)
	if err != nil {
		return nil, err
	}
	return json.Marshal(struct {
		Message     value.Value     `json:"message"`
		Values      json.RawMessage `json:"values"`
		ErrorFields []ErrorField    `json:"errorFields"`
		OutOfDate   bool            `json:"outOfDate"`
	}{s.Message, values, s.ErrorFields, s.OutOfDate})
}
