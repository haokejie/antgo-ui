package upload

import (
	"context"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"testing"
)

func TestDefaultRequestOptionsPreservePresenceThroughProcessor(t *testing.T) {
	header := "changed"
	patch := &DefaultRequestOptions{
		Action: option.Some(""), Filename: option.Some("document"), Method: option.Some("put"),
		Data:            option.Some[any](map[string]any{"zero": 0, "undefined": value.Value{}, "values": []any{false, nil, ""}}),
		Headers:         option.Some(map[string]*string{"X-Patched": &header, "X-Requested-With": nil}),
		WithCredentials: option.Some(false),
	}
	processor, err := NewProcessor("/default-options", ProcessorConfig{Version: "v1", CustomRequest: func(context.Context, RequestInput) (RequestPlan, error) {
		return RequestPlan{Mode: DefaultRequest, DefaultOptions: patch}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	file, err := NewFile(FileInfo{UID: "u", Name: "data.txt"})
	if err != nil {
		t.Fatal(err)
	}
	input, err := encodeValue(map[string]any{"action": "/original", "filename": "attachment", "method": "post"})
	if err != nil {
		t.Fatal(err)
	}
	_, result := processResult(t, processorHTTP(t, processor, processorRequest{Version: "v1", Request: "options", Owner: "files", Kind: "request", File: file, Options: input}))
	wire := result.RequestPlan.DefaultOptions
	if wire == nil || string(wire.Action.Scalar) != `""` || string(wire.Method.Scalar) != `"put"` || wire.WithCredentials.Kind != "boolean" || string(wire.WithCredentials.Scalar) != "false" {
		t.Fatal("empty action, lowercase method or false credentials changed")
	}
	if wire.Data.Object.Fields["undefined"].Kind != "undefined" || wire.Headers.Object.Fields["X-Requested-With"].Kind != "null" {
		t.Fatal("nested undefined or null header lost")
	}
	header = "mutated"
	if string(wire.Headers.Object.Fields["X-Patched"].Scalar) != `"changed"` {
		t.Fatal("wire retained a caller header pointer")
	}
	unset, err := defaultRequestOptionsWire(&DefaultRequestOptions{})
	if err != nil || unset.Data != nil || unset.Action != nil || unset.Headers != nil {
		t.Fatal("unset fields became explicit replacements")
	}
	nulls, err := defaultRequestOptionsWire(&DefaultRequestOptions{Data: option.Null[any](), Headers: option.Null[map[string]*string](), WithCredentials: option.Null[bool]()})
	if err != nil || nulls.Data.Kind != "null" || nulls.Headers.Kind != "null" || nulls.WithCredentials.Kind != "null" {
		t.Fatal("explicit null changed")
	}
	cleared, err := defaultRequestOptionsWire(&DefaultRequestOptions{Data: option.Some[any](map[string]any{}), Headers: option.Some(map[string]*string{})})
	if err != nil || cleared.Data.Kind != "object" || cleared.Headers.Kind != "object" {
		t.Fatal("empty objects changed")
	}
}

func TestDefaultRequestOptionsRejectInvalidDataAndMode(t *testing.T) {
	badHeader := "line\nbreak"
	for _, patch := range []*DefaultRequestOptions{{Data: option.Some[any](3)}, {Data: option.Some[any]([]any{})}, {Headers: option.Some(map[string]*string{"bad header": nil})}, {Headers: option.Some(map[string]*string{"X-Test": &badHeader})}} {
		if _, err := requestPlanWire(RequestPlan{Mode: DefaultRequest, DefaultOptions: patch}); err == nil {
			t.Fatal("invalid options accepted")
		}
	}
	if _, err := requestPlanWire(RequestPlan{Mode: StreamRequest, Source: &RequestStreamSource{URL: "/stream"}, DefaultOptions: &DefaultRequestOptions{}}); err == nil {
		t.Fatal("stream accepted default XHR options")
	}
}

func TestUploadMethodAndFileInfoExtendedHelpers(t *testing.T) {
	for _, method := range []Method{POST, PUT, PATCH, "post", "put", "patch"} {
		props, err := rawProps(Props{Method: method})
		if err != nil || props["method"] != string(method) {
			t.Fatalf("method %q coerced: %v", method, err)
		}
	}
	xhr, _ := encodeValue(map[string]any{"kind": "xml-http-request", "status": 200})
	date, _ := encodeValue(map[string]any{"kind": "date", "timestamp": 0})
	file, err := NewFile(FileInfo{UID: "f", Name: "f.txt", Preview: option.Some(""), AriaLabel: option.Some("Upload progress"), AriaLabelledBy: option.Null[string](), LastModifiedDate: date, XHR: xhr})
	if err != nil {
		t.Fatal(err)
	}
	info, err := file.Info()
	if err != nil || info.Preview.Or("missing") != "" || info.AriaLabel.Or("") != "Upload progress" || !info.AriaLabelledBy.IsNull() || info.XHR.Kind() != "object" || info.LastModifiedDate.Kind() != "object" {
		t.Fatal("typed metadata helper lost supplied values")
	}
}
