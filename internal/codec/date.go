package codec

import (
	"bytes"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/datevalue"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Retain raw date envelopes until the date decoder checks duplicate fields.
// Generic JSON maps have already discarded that information.
func hasDateCodec(c protocol.Codec) bool {
	if c.Kind == "date" {
		return true
	}
	if c.Items != nil && hasDateCodec(*c.Items) || c.Additional != nil && hasDateCodec(*c.Additional) {
		return true
	}
	for _, child := range c.Properties {
		if hasDateCodec(child) {
			return true
		}
	}
	return false
}

func validateRawDates(c protocol.Codec, raw json.RawMessage) error {
	if !hasDateCodec(c) {
		return nil
	}
	if c.Kind == "date" {
		if c.Nullable != nil && *c.Nullable && bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
			return nil
		}
		_, err := datevalue.Decode(raw)
		return err
	}
	if c.Kind == "object" {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(raw, &fields); err != nil {
			return err
		}
		for key, value := range fields {
			child, ok := c.Properties[key]
			if !ok && c.Additional != nil {
				child = *c.Additional
			}
			if err := validateRawDates(child, value); err != nil {
				return err
			}
		}
	}
	if c.Kind == "array" && c.Items != nil {
		var values []json.RawMessage
		if IsSparse(c) {
			var envelope struct {
				Entries map[string]json.RawMessage `json:"entries"`
			}
			if err := json.Unmarshal(raw, &envelope); err != nil {
				return err
			}
			for _, value := range envelope.Entries {
				values = append(values, value)
			}
		} else if err := json.Unmarshal(raw, &values); err != nil {
			return err
		}
		for _, value := range values {
			if err := validateRawDates(*c.Items, value); err != nil {
				return err
			}
		}
	}
	return nil
}
