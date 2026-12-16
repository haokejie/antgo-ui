package control

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
)

type fieldKey struct{}

// Field is owned by one Form.Item render. Inputs consume its binding once.
type Field struct {
	ID, Form, ErrorID, Item string
	LabelID                 string
	Required                bool
	Claimed                 bool
	Source                  func(context.Context, protocol.Codec) (json.RawMessage, json.RawMessage, error)
}

func WithField(ctx context.Context, field *Field) context.Context {
	return context.WithValue(ctx, fieldKey{}, field)
}
func WithoutField(ctx context.Context) context.Context {
	return context.WithValue(ctx, fieldKey{}, (*Field)(nil))
}
func active(ctx context.Context) *Field { field, _ := ctx.Value(fieldKey{}).(*Field); return field }
func FieldID(ctx context.Context, id string) (string, error) {
	field := active(ctx)
	if field == nil {
		return id, nil
	}
	if field.Claimed {
		return "", fmt.Errorf("form: named Item requires one value control")
	}
	if id != "" {
		field.ID = id
	}
	return field.ID, nil
}
func FieldAttrs(ctx context.Context, attrs templ.Attributes) templ.Attributes {
	field := active(ctx)
	if field == nil {
		return nil
	}
	result := templ.Attributes{}
	if field.LabelID != "" {
		labelledBy := field.LabelID
		if current, ok := attrs["aria-labelledby"].(string); ok && current != "" {
			labelledBy = strings.TrimSpace(current) + " " + labelledBy
		}
		result["aria-labelledby"] = labelledBy
	}
	if field.ErrorID != "" {
		describedBy := field.ErrorID
		if current, ok := attrs["aria-describedby"].(string); ok && current != "" {
			describedBy = strings.TrimSpace(current) + " " + field.ErrorID
		}
		result["aria-describedby"] = describedBy
	}
	if field.Required {
		result["aria-required"] = "true"
	}
	return result
}
func FieldRoot(ctx context.Context) templ.Attributes {
	field := active(ctx)
	if field == nil {
		return nil
	}
	return templ.Attributes{"data-antgo-form": field.Form, "data-antgo-field-control": field.ID, "data-antgo-field-item": field.Item}
}
func fieldSource[T any](ctx context.Context) (T, *protocol.ValueBinding, error) {
	var value T
	expected, err := codec.For[T]()
	if err != nil {
		return value, nil, err
	}
	initial, binding, err := readField(ctx, expected)
	if err == nil && initial != nil {
		err = json.Unmarshal(initial, &value)
	}
	if err == nil {
		active(ctx).Claimed = true
	}
	return value, binding, err
}

func ClaimField(ctx context.Context, expected protocol.Codec) (json.RawMessage, *protocol.ValueBinding, error) {
	initial, binding, err := readField(ctx, expected)
	if err != nil {
		return nil, nil, err
	}
	if initial != nil {
		if err := codec.Validate(expected, initial); err != nil {
			return nil, nil, err
		}
	}
	active(ctx).Claimed = true
	return initial, binding, nil
}

func readField(ctx context.Context, expected protocol.Codec) (json.RawMessage, *protocol.ValueBinding, error) {
	field := active(ctx)
	if field == nil {
		return nil, nil, fmt.Errorf("form: missing field context")
	}
	if field.Claimed {
		return nil, nil, fmt.Errorf("form: named Item requires one value control")
	}
	if field.Source == nil {
		return nil, nil, fmt.Errorf("form: missing typed field source")
	}
	raw, initial, err := field.Source(ctx, expected)
	if err != nil {
		return nil, nil, err
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return nil, nil, err
	}
	return initial, &binding, nil
}
