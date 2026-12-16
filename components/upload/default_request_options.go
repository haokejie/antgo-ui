package upload

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"golang.org/x/net/http/httpguts"
)

// DefaultRequestOptions replaces specified transport options before delegating
// to the real default XHR. Unspecified fields retain the original post option;
// null and empty values remain explicit. File and callbacks stay browser-owned.
type DefaultRequestOptions struct {
	Action, Filename, Method option.Value[string]
	Data                     option.Value[any]
	Headers                  option.Value[map[string]*string]
	WithCredentials          option.Value[bool]
}

func defaultRequestOptionsWire(p *DefaultRequestOptions) (*protocol.UploadDefaultRequestOptions, error) {
	if p == nil {
		return nil, nil
	}
	out := &protocol.UploadDefaultRequestOptions{}
	for _, field := range []struct {
		value option.Value[string]
		dst   **protocol.ComputedValue
	}{{p.Action, &out.Action}, {p.Filename, &out.Filename}, {p.Method, &out.Method}} {
		value, err := defaultOptionWire(field.value)
		if err != nil {
			return nil, err
		}
		*field.dst = value
	}
	var err error
	out.Data, err = defaultOptionWire(p.Data)
	if err != nil {
		return nil, err
	}
	if out.Data != nil && out.Data.Kind != "object" && out.Data.Kind != "null" && out.Data.Kind != "undefined" {
		return nil, fmt.Errorf("upload: default request Data requires an object, null or undefined")
	}
	if headers, ok := p.Headers.Get(); ok {
		for name, value := range headers {
			if !httpguts.ValidHeaderFieldName(name) {
				return nil, fmt.Errorf("upload: invalid default request header %q", name)
			}
			if value == nil {
				continue
			}
			if !httpguts.ValidHeaderFieldValue(*value) {
				return nil, fmt.Errorf("upload: invalid default request header %q", name)
			}
			for _, character := range *value {
				if character > 255 {
					return nil, fmt.Errorf("upload: default request header %q is not a browser ByteString", name)
				}
			}
		}
	}
	out.Headers, err = defaultOptionWire(p.Headers)
	if err != nil {
		return nil, err
	}
	out.WithCredentials, err = defaultOptionWire(p.WithCredentials)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func defaultOptionWire[T any](p option.Value[T]) (*protocol.ComputedValue, error) {
	if !p.IsSet() {
		return nil, nil
	}
	if p.IsNull() {
		return &protocol.ComputedValue{Kind: "null"}, nil
	}
	value, _ := p.Get()
	wire, err := encodeComputed(value)
	if err != nil {
		return nil, err
	}
	return &wire, nil
}
