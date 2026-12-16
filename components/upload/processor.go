package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"golang.org/x/net/http/httpguts"
	"maps"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
)

type ProcessorConfig struct {
	Version      string
	BeforeUpload func(context.Context, BeforeInput) (BeforeDecision, error)
	OnRemove     func(context.Context, File) (bool, error)
	Action       func(context.Context, File) (string, error)
	// Data returns request fields. A nil map is an empty object; nested
	// value.Value records retain their own undefined fields.
	Data func(context.Context, File) (map[string]any, error)
	// Transform runs after an upload decision. Nil explicitly skips conversion.
	Transform     func(context.Context, BeforeInput) (*FileTransform, error)
	CustomRequest func(context.Context, RequestInput) (RequestPlan, error)
}

// Processor is an explicit Query endpoint shared by Upload instances. Each
// request carries its current owner; decisions never contain File bytes.
type Processor struct {
	config   ProcessorConfig
	endpoint *event.Endpoint[processorRequest]
}
type processorRequest struct {
	Version  string        `json:"version"`
	Request  string        `json:"request"`
	Owner    string        `json:"owner"`
	Kind     string        `json:"kind"`
	File     File          `json:"file"`
	FileList []value.Value `json:"fileList,omitempty"`
	Options  value.Value   `json:"options,omitempty"`
}

func NewProcessor(path string, config ProcessorConfig) (*Processor, error) {
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("upload: Processor requires a Version of at most 512 bytes")
	}
	if config.BeforeUpload == nil && config.OnRemove == nil && config.Action == nil && config.Data == nil && config.Transform == nil && config.CustomRequest == nil {
		return nil, fmt.Errorf("upload: Processor requires at least one callback")
	}
	p := &Processor{config: config}
	endpoint, err := event.NewEndpoint(path, p.process, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	p.endpoint = endpoint
	return p, nil
}
func (p *Processor) Path() string                                     { return p.endpoint.Path() }
func (p *Processor) ServeHTTP(w http.ResponseWriter, r *http.Request) { p.endpoint.ServeHTTP(w, r) }

func (p *Processor) process(ctx context.Context, q processorRequest) (event.Result, error) {
	if q.Version != p.config.Version {
		return event.Result{}, fmt.Errorf("upload: obsolete Processor version")
	}
	if q.Request == "" || len(q.Request) > 512 || strings.ContainsRune(q.Request, '\x00') {
		return event.Result{}, fmt.Errorf("upload: invalid Processor request")
	}
	if q.Owner == "" || strings.ContainsAny(q.Owner, " \t\r\n\x00") {
		return event.Result{}, fmt.Errorf("upload: invalid Processor owner")
	}
	if err := validateFile(q.File.Value()); err != nil {
		return event.Result{}, err
	}
	var uid string
	if err := fileField(q.File.Value(), "uid", &uid); err != nil {
		return event.Result{}, err
	}
	result := protocol.UploadProcess{Version: p.config.Version, Request: q.Request, Uid: uid, Kind: q.Kind}
	switch q.Kind {
	case "before":
		if p.config.BeforeUpload == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no BeforeUpload callback")
		}
		if q.FileList == nil {
			return event.Result{}, fmt.Errorf("upload: BeforeUpload requires batch metadata")
		}
		for _, file := range q.FileList {
			if file.Kind() != "object" {
				return event.Result{}, fmt.Errorf("upload: BeforeUpload batch member requires metadata object")
			}
		}
		decision, err := p.config.BeforeUpload(ctx, BeforeInput{File: q.File, FileList: slices.Clone(q.FileList)})
		if err != nil {
			return event.Result{}, err
		}
		if decision != Upload && decision != Keep && decision != Ignore {
			return event.Result{}, fmt.Errorf("upload: BeforeUpload returned invalid decision %q", decision)
		}
		value := string(decision)
		result.Decision = &value
	case "remove":
		if p.config.OnRemove == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no OnRemove callback")
		}
		allow, err := p.config.OnRemove(ctx, q.File)
		if err != nil {
			return event.Result{}, err
		}
		result.Allow = &allow
	case "action":
		if p.config.Action == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no Action callback")
		}
		action, err := p.config.Action(ctx, q.File)
		if err != nil {
			return event.Result{}, err
		}
		result.Action = &action
	case "data":
		if p.config.Data == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no Data callback")
		}
		data, err := p.config.Data(ctx, q.File)
		if err != nil {
			return event.Result{}, err
		}
		if data == nil {
			data = map[string]any{}
		}
		encoded, err := encodeComputed(data)
		if err != nil {
			return event.Result{}, err
		}
		result.Data = &encoded
	case "transform":
		if p.config.Transform == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no Transform callback")
		}
		if q.FileList == nil {
			return event.Result{}, fmt.Errorf("upload: Transform requires batch metadata")
		}
		for _, file := range q.FileList {
			if file.Kind() != "object" {
				return event.Result{}, fmt.Errorf("upload: Transform batch member requires metadata object")
			}
		}
		transform, err := p.config.Transform(ctx, BeforeInput{File: q.File, FileList: slices.Clone(q.FileList)})
		if err != nil {
			return event.Result{}, err
		}
		skip := transform == nil
		result.Skip = &skip
		if transform != nil {
			wire, err := transformWire(*transform)
			if err != nil {
				return event.Result{}, err
			}
			result.Transform = &wire
		}
	case "request":
		if p.config.CustomRequest == nil {
			return event.Result{}, fmt.Errorf("upload: Processor has no CustomRequest callback")
		}
		input, err := requestInput(q.File, q.Options)
		if err != nil {
			return event.Result{}, err
		}
		plan, err := p.config.CustomRequest(ctx, input)
		if err != nil {
			return event.Result{}, err
		}
		wire, err := requestPlanWire(plan)
		if err != nil {
			return event.Result{}, err
		}
		result.RequestPlan = &wire
	default:
		return event.Result{}, fmt.Errorf("upload: invalid Processor role %q", q.Kind)
	}
	return event.Result{Commands: []event.Command{event.NewCommand("upload.process", q.Owner+"-root", result)}}, nil
}

func (p *Processor) validate(props Props) error {
	if p.endpoint == nil {
		return fmt.Errorf("upload: Processor must be created with NewProcessor")
	}
	if p.config.BeforeUpload != nil && (props.BeforeUpload.Decision != "" || props.BeforeUpload.Resolve.IsSet()) {
		return fmt.Errorf("upload: Processor.BeforeUpload and BeforeUpload rule are mutually exclusive")
	}
	if p.config.OnRemove != nil && (props.OnRemove.Allow.IsSet() || props.OnRemove.Resolve.IsSet()) {
		return fmt.Errorf("upload: Processor.OnRemove and OnRemove rule are mutually exclusive")
	}
	if p.config.Action != nil && (props.Action != "" || props.ActionResolve.IsSet()) {
		return fmt.Errorf("upload: Processor.Action and Action or ActionResolve are mutually exclusive")
	}
	if p.config.Data != nil && (props.Data != nil || props.DataResolve.IsSet()) {
		return fmt.Errorf("upload: Processor.Data and Data or DataResolve are mutually exclusive")
	}
	return nil
}
func (p *Processor) wire(ctx context.Context) (*protocol.UploadProcessorConfig, error) {
	binding, err := control.Event(ctx, p.endpoint.Binding())
	if err != nil {
		return nil, err
	}
	if binding == nil {
		return nil, fmt.Errorf("upload: missing Processor binding")
	}
	return &protocol.UploadProcessorConfig{Version: p.config.Version, Binding: *binding, Before: p.config.BeforeUpload != nil, Remove: p.config.OnRemove != nil, Action: p.config.Action != nil, Data: p.config.Data != nil, Transform: p.config.Transform != nil, Request: p.config.CustomRequest != nil}, nil
}

// AntGoUploadRequestJSON exposes only this endpoint's immutable Query capability
// to Provider.Upload; restoring it never recreates a server callback.
func (p *Processor) AntGoUploadRequestJSON() (json.RawMessage, error) {
	if p == nil || p.endpoint == nil || p.config.CustomRequest == nil {
		return nil, fmt.Errorf("upload: Provider CustomRequest requires a Processor CustomRequest callback")
	}
	wire, err := p.wire(context.Background())
	if err != nil {
		return nil, err
	}
	return protocol.Marshal("UploadProcessorConfig", wire)
}

func requestInput(file File, options value.Value) (RequestInput, error) {
	out := RequestInput{File: file}
	if options.Kind() != "object" {
		return out, fmt.Errorf("upload: CustomRequest requires post options")
	}
	for name, dst := range map[string]*string{"action": &out.Action, "filename": &out.Filename, "method": &out.Method} {
		v, exists, err := options.Lookup(name)
		if err != nil {
			return out, err
		}
		if !exists || v.Kind() != "string" {
			return out, fmt.Errorf("upload: CustomRequest %s requires a string", name)
		}
		if err = v.Decode(dst); err != nil {
			return out, err
		}
	}
	var err error
	out.Data, _, err = options.Lookup("data")
	if err != nil {
		return out, err
	}
	out.Headers, _, err = options.Lookup("headers")
	if err != nil {
		return out, err
	}
	credentials, _, err := options.Lookup("withCredentials")
	if err != nil {
		return out, err
	}
	if credentials.IsNull() {
		out.WithCredentials = option.Null[bool]()
	} else if !credentials.IsUndefined() {
		var enabled bool
		if err = credentials.Decode(&enabled); err != nil {
			return out, fmt.Errorf("upload: CustomRequest withCredentials requires a boolean or null")
		}
		out.WithCredentials = option.Some(enabled)
	}
	return out, nil
}

func requestPlanWire(plan RequestPlan) (protocol.UploadRequestPlan, error) {
	wire := protocol.UploadRequestPlan{Mode: string(plan.Mode)}
	switch plan.Mode {
	case DefaultRequest:
		if plan.Source != nil {
			return wire, fmt.Errorf("upload: default RequestPlan cannot declare a stream source")
		}
		var err error
		wire.DefaultOptions, err = defaultRequestOptionsWire(plan.DefaultOptions)
		if err != nil {
			return wire, err
		}
	case StreamRequest:
		if plan.DefaultOptions != nil {
			return wire, fmt.Errorf("upload: stream RequestPlan cannot declare default request options")
		}
		if plan.Source == nil {
			return wire, fmt.Errorf("upload: stream RequestPlan requires a source")
		}
		validated, err := requestSourceWire(*plan.Source, "custom request")
		if err != nil {
			return wire, err
		}
		wire.Source = &validated
	default:
		return wire, fmt.Errorf("upload: invalid RequestPlan mode %q", plan.Mode)
	}
	return wire, nil
}

func transformWire(transform FileTransform) (protocol.UploadFileTransform, error) {
	source, err := requestSourceWire(RequestStreamSource{URL: transform.URL, Headers: transform.Headers, WithCredentials: transform.WithCredentials}, "Transform")
	if err != nil {
		return protocol.UploadFileTransform{}, err
	}
	wire := protocol.UploadFileTransform{Url: source.Url, Headers: source.Headers, WithCredentials: source.WithCredentials}
	if file := transform.File; file != nil {
		wire.File = &protocol.UploadTransformFileInfo{Name: file.Name, Type: file.Type, LastModified: optionNumberWire(file.LastModified)}
	}
	return wire, nil
}

func requestSourceWire(source RequestStreamSource, label string) (protocol.UploadRequestStreamSource, error) {
	address := source.URL
	if address == "" || strings.TrimSpace(address) != address || strings.ContainsAny(address, "\\\x00\r\n\t") {
		return protocol.UploadRequestStreamSource{}, fmt.Errorf("upload: %s URL requires HTTP(S) or a same-origin absolute path", label)
	}
	parsed, err := url.Parse(address)
	if err != nil {
		return protocol.UploadRequestStreamSource{}, fmt.Errorf("upload: invalid %s URL: %w", label, err)
	}
	path := strings.HasPrefix(address, "/") && !strings.HasPrefix(address, "//") && parsed.Scheme == "" && parsed.Host == "" && parsed.Opaque == ""
	httpURL := (strings.EqualFold(parsed.Scheme, "http") || strings.EqualFold(parsed.Scheme, "https")) && parsed.Hostname() != "" && parsed.Opaque == "" && parsed.User == nil
	if !path && !httpURL {
		return protocol.UploadRequestStreamSource{}, fmt.Errorf("upload: %s URL requires HTTP(S) or a same-origin absolute path", label)
	}
	headers := maps.Clone(source.Headers)
	if headers == nil {
		headers = map[string]string{}
	}
	for name, value := range headers {
		if !httpguts.ValidHeaderFieldName(name) || !httpguts.ValidHeaderFieldValue(value) {
			return protocol.UploadRequestStreamSource{}, fmt.Errorf("upload: invalid %s header %q", label, name)
		}
		for _, character := range value {
			if character > 255 {
				return protocol.UploadRequestStreamSource{}, fmt.Errorf("upload: %s header %q is not a browser ByteString", label, name)
			}
		}
	}
	return protocol.UploadRequestStreamSource{Url: address, Headers: headers, WithCredentials: source.WithCredentials}, nil
}

func optionNumberWire(value option.Value[float64]) *protocol.ComputedValue {
	if value.IsNull() {
		return &protocol.ComputedValue{Kind: "null"}
	}
	modified, ok := value.Get()
	if !ok {
		return nil
	}
	number := strconv.FormatFloat(modified, 'g', -1, 64)
	if math.IsInf(modified, 1) {
		number = "Infinity"
	} else if math.IsInf(modified, -1) {
		number = "-Infinity"
	}
	return &protocol.ComputedValue{Kind: "number", Number: &number}
}
