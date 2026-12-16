package configuration

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"strings"
)

type UploadConfig struct {
	semantic.Config
	Accept        option.Value[string]
	AcceptConfig  *UploadAcceptConfig
	Progress      value.Value
	CustomRequest UploadRequestSource
}

// UploadRequestSource is a serialized Query capability, not a browser callback.
type UploadRequestSource interface {
	AntGoUploadRequestJSON() (json.RawMessage, error)
}
type decodedUploadRequest struct{ raw json.RawMessage }

func (p decodedUploadRequest) AntGoUploadRequestJSON() (json.RawMessage, error) {
	return bytes.Clone(p.raw), nil
}

func EncodeUploadRequest(source UploadRequestSource) (*protocol.UploadProcessorConfig, error) {
	if source == nil {
		return nil, nil
	}
	raw, err := source.AntGoUploadRequestJSON()
	if err != nil {
		return nil, err
	}
	wire, err := protocol.Decode[protocol.UploadProcessorConfig]("UploadProcessorConfig", raw)
	if err != nil {
		return nil, err
	}
	if err = validateUploadRequest(&wire); err != nil {
		return nil, err
	}
	return &wire, nil
}
func validateUploadRequest(source *protocol.UploadProcessorConfig) error {
	if source == nil {
		return nil
	}
	if !source.Request || source.Version == "" || len(source.Version) > 512 || strings.ContainsRune(source.Version, '\x00') || source.Binding.Kind != "query" {
		return fmt.Errorf("config: Upload.CustomRequest requires a versioned Query request capability")
	}
	raw, err := protocol.Marshal("Binding", source.Binding)
	if err != nil {
		return err
	}
	_, err = event.ParseBinding[value.Value](raw)
	return err
}

// UploadAcceptConfig describes the source's accept object. Filter reads File
// metadata before uid assignment; its result follows native filter truthiness.
type UploadAcceptConfig struct {
	Format option.Value[string]
	Native bool
	Filter expr.Expression
}

// EncodeUploadAccept is shared by Provider and component declarations. Nil is
// absent; even an empty object remains an explicit accept object.
func EncodeUploadAccept(input any) (*protocol.ComputedValue, *protocol.Expression, error) {
	switch p := input.(type) {
	case nil:
		return nil, nil, nil
	case string:
		raw, err := json.Marshal(p)
		if err != nil {
			return nil, nil, err
		}
		return &protocol.ComputedValue{Kind: "string", Scalar: raw}, nil, nil
	case option.Value[string]:
		if !p.IsSet() {
			return nil, nil, nil
		}
		if p.IsNull() {
			return &protocol.ComputedValue{Kind: "null"}, nil, nil
		}
		return EncodeUploadAccept(p.Or(""))
	case *UploadAcceptConfig:
		if p == nil {
			return nil, nil, fmt.Errorf("config: Upload.accept object cannot be a nil pointer")
		}
		return EncodeUploadAccept(*p)
	case UploadAcceptConfig:
		if p.Native && p.Filter.IsSet() {
			return nil, nil, fmt.Errorf("config: Upload.accept Native and Filter are mutually exclusive")
		}
		fields := map[string]protocol.ComputedValue{}
		if p.Format.IsSet() {
			format, _, err := EncodeUploadAccept(p.Format)
			if err != nil {
				return nil, nil, err
			}
			fields["format"] = *format
		}
		if p.Native {
			fields["filter"] = protocol.ComputedValue{Kind: "string", Scalar: json.RawMessage(`"native"`)}
		}
		var filter *protocol.Expression
		if p.Filter.IsSet() {
			raw, err := p.Filter.JSON(false)
			if err != nil {
				return nil, nil, err
			}
			v, err := protocol.Decode[protocol.Expression]("Expression", raw)
			if err != nil {
				return nil, nil, err
			}
			filter = &v
		}
		return &protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}, filter, nil
	default:
		return nil, nil, fmt.Errorf("config: Upload.accept requires a string, option.Value[string] or UploadAcceptConfig")
	}
}

func decodeUploadAccept(accept *protocol.ComputedValue, filter *protocol.Expression) (option.Value[string], *UploadAcceptConfig, error) {
	var legacy option.Value[string]
	if accept == nil || accept.Kind == "undefined" {
		if filter != nil {
			return legacy, nil, fmt.Errorf("config: Upload.acceptFilter requires an accept object")
		}
		return legacy, nil, nil
	}
	if err := computed.Validate(*accept, 0); err != nil {
		return legacy, nil, err
	}
	if accept.Kind == "string" || accept.Kind == "null" {
		if filter != nil {
			return legacy, nil, fmt.Errorf("config: Upload.acceptFilter requires an accept object")
		}
		if accept.Kind == "null" {
			return option.Null[string](), nil, nil
		}
		var text string
		if err := json.Unmarshal(accept.Scalar, &text); err != nil {
			return legacy, nil, err
		}
		return option.Some(text), nil, nil
	}
	if accept.Kind != "object" {
		return legacy, nil, fmt.Errorf("config: Upload.accept requires a string, object or null")
	}
	out := &UploadAcceptConfig{}
	for name, raw := range accept.Object.Fields {
		switch name {
		case "format":
			if raw.Kind == "undefined" {
				continue
			}
			if raw.Kind == "null" {
				out.Format = option.Null[string]()
				continue
			}
			if raw.Kind != "string" {
				return legacy, nil, fmt.Errorf("config: Upload.accept.format requires a string or null")
			}
			var text string
			if err := json.Unmarshal(raw.Scalar, &text); err != nil {
				return legacy, nil, err
			}
			out.Format = option.Some(text)
		case "filter":
			var mode string
			if raw.Kind != "string" || json.Unmarshal(raw.Scalar, &mode) != nil || mode != "native" {
				return legacy, nil, fmt.Errorf("config: Upload.accept.filter requires native or a separate expression")
			}
			out.Native = true
		default:
			return legacy, nil, fmt.Errorf("config: unknown Upload.accept field %q", name)
		}
	}
	if filter != nil {
		if out.Native {
			return legacy, nil, fmt.Errorf("config: Upload.accept Native and Filter are mutually exclusive")
		}
		raw, err := json.Marshal(filter)
		if err != nil {
			return legacy, nil, err
		}
		out.Filter, err = expr.Parse(raw, false)
		if err != nil {
			return legacy, nil, err
		}
	}
	return legacy, out, nil
}

func UploadSemanticParts() []string { return []string{"root", "list", "item", "trigger"} }

func EncodeUpload(p *UploadConfig) (*protocol.UploadDefaults, error) {
	if p == nil {
		return nil, nil
	}
	out := &protocol.UploadDefaults{Semantic: *semanticstyles.Encode(&p.Config)}
	if p.Accept.IsSet() && p.AcceptConfig != nil {
		return nil, fmt.Errorf("config: Upload.Accept and AcceptConfig are mutually exclusive")
	}
	var accept any = p.Accept
	if p.AcceptConfig != nil {
		accept = p.AcceptConfig
	}
	var err error
	out.CustomRequest, err = EncodeUploadRequest(p.CustomRequest)
	if err != nil {
		return nil, err
	}
	out.Accept, out.AcceptFilter, err = EncodeUploadAccept(accept)
	if err != nil {
		return nil, err
	}
	if !p.Progress.IsUndefined() {
		raw, err := p.Progress.MarshalJSON()
		if err != nil {
			return nil, err
		}
		var wire protocol.ComputedValue
		if err = json.Unmarshal(raw, &wire); err != nil {
			return nil, err
		}
		out.Progress = &wire
	}
	if err := validateUpload(out); err != nil {
		return nil, err
	}
	return out, nil
}
func DecodeUpload(p *protocol.UploadDefaults) (*UploadConfig, error) {
	if p == nil {
		return nil, nil
	}
	if err := validateUpload(p); err != nil {
		return nil, err
	}
	out := &UploadConfig{Config: *semanticstyles.Decode(&p.Semantic)}
	if p.CustomRequest != nil {
		raw, err := protocol.Marshal("UploadProcessorConfig", p.CustomRequest)
		if err != nil {
			return nil, err
		}
		out.CustomRequest = decodedUploadRequest{raw: raw}
	}
	var err error
	out.Accept, out.AcceptConfig, err = decodeUploadAccept(p.Accept, p.AcceptFilter)
	if err != nil {
		return nil, err
	}
	if p.Progress != nil {
		raw, err := json.Marshal(p.Progress)
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal(raw, &out.Progress); err != nil {
			return nil, err
		}
	}
	return out, nil
}
func validateUpload(p *protocol.UploadDefaults) error {
	if p == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&p.Semantic, UploadSemanticParts()...); err != nil {
		return err
	}
	if err := validateUploadRequest(p.CustomRequest); err != nil {
		return err
	}
	for _, v := range []*protocol.ComputedValue{p.Accept, p.Progress} {
		if v != nil {
			if err := computed.Validate(*v, 0); err != nil {
				return err
			}
		}
	}
	if _, _, err := decodeUploadAccept(p.Accept, p.AcceptFilter); err != nil {
		return err
	}
	if p.Progress != nil && p.Progress.Kind != "undefined" && p.Progress.Kind != "null" && p.Progress.Kind != "object" {
		return fmt.Errorf("config: Upload.progress requires an object or null")
	}
	return nil
}
func validateUploadReferences(ctx context.Context, p *protocol.UploadDefaults) error {
	if p == nil {
		return nil
	}
	return semanticstyles.ValidateReference(ctx, &p.Semantic, "Upload")
}
