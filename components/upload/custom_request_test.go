package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCustomRequestHTTPUsesParsedMetadataAndExplicitPlan(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "file", Name: "converted.bin", Type: option.Some("application/x-converted")})
	if err != nil {
		t.Fatal(err)
	}
	options, err := encodeValue(map[string]any{"action": "", "filename": "attachment", "method": "post", "data": value.Value{}, "headers": map[string]any{"X-Requested-With": nil}, "withCredentials": nil})
	if err != nil {
		t.Fatal(err)
	}
	for _, mode := range []RequestMode{DefaultRequest, StreamRequest} {
		p, err := NewProcessor("/custom-plan", ProcessorConfig{Version: "custom-v1", CustomRequest: func(_ context.Context, in RequestInput) (RequestPlan, error) {
			info, err := in.File.Info()
			if err != nil {
				t.Fatal(err)
			}
			if info.Name != "converted.bin" || in.Action != "" || in.Filename != "attachment" || in.Method != "post" || !in.Data.IsUndefined() || !in.WithCredentials.IsNull() {
				t.Fatal("post metadata/options were coerced")
			}
			value, exists, err := in.Headers.Lookup("X-Requested-With")
			if err != nil || !exists || !value.IsNull() {
				t.Fatal("header suppression was lost")
			}
			plan := RequestPlan{Mode: mode}
			if mode == StreamRequest {
				plan.Source = &RequestStreamSource{URL: "/stream-upload", Headers: map[string]string{"X-Custom": "yes"}, WithCredentials: true}
			}
			return plan, nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		command, result := processResult(t, processorHTTP(t, p, processorRequest{Version: "custom-v1", Request: "custom", Owner: "files", Kind: "request", File: file, Options: options}))
		if command.Target != "files-root" || result.Kind != "request" || result.RequestPlan == nil || result.RequestPlan.Mode != string(mode) || result.Action != nil || result.Data != nil || result.Decision != nil || result.Transform != nil || result.Skip != nil || result.Allow != nil {
			t.Fatal("custom request mixed processing roles or omitted its plan")
		}
		if mode == DefaultRequest {
			if result.RequestPlan.Source != nil {
				t.Fatal("default request manufactured a transport")
			}
		} else if result.RequestPlan.Source == nil || result.RequestPlan.Source.Url != "/stream-upload" || !result.RequestPlan.Source.WithCredentials {
			t.Fatal("stream source lost request configuration")
		}
	}
}

func TestCustomRequestInvalidPlanAndErrorsNeverDelegate(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "u", Name: "file.txt"})
	if err != nil {
		t.Fatal(err)
	}
	options, err := encodeValue(map[string]any{"action": "/upload", "filename": "file", "method": "post"})
	if err != nil {
		t.Fatal(err)
	}
	for _, plan := range []RequestPlan{{}, {Mode: DefaultRequest, Source: &RequestStreamSource{URL: "/wrong"}}, {Mode: StreamRequest}, {Mode: StreamRequest, Source: &RequestStreamSource{URL: "relative"}}} {
		p, err := NewProcessor("/invalid-custom-plan", ProcessorConfig{Version: "v1", CustomRequest: func(context.Context, RequestInput) (RequestPlan, error) { return plan, nil }})
		if err != nil {
			t.Fatal(err)
		}
		response := processorHTTP(t, p, processorRequest{Version: "v1", Request: "bad", Owner: "files", Kind: "request", File: file, Options: options})
		if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), `"operations"`) {
			t.Fatal("invalid custom plan fell back to default upload")
		}
	}
	p, err := NewProcessor("/failed-custom-plan", ProcessorConfig{Version: "v1", CustomRequest: func(context.Context, RequestInput) (RequestPlan, error) {
		return RequestPlan{}, errors.New("request plan failed")
	}})
	if err != nil {
		t.Fatal(err)
	}
	response := processorHTTP(t, p, processorRequest{Version: "v1", Request: "failed", Owner: "files", Kind: "request", File: file, Options: options})
	if response.Code != http.StatusInternalServerError || !strings.Contains(response.Body.String(), "request plan failed") {
		t.Fatal("callback failure was hidden")
	}
}

func TestCustomRequestProviderRoundTripAndLocalPrecedence(t *testing.T) {
	provider, err := NewProcessor("/provider-custom", ProcessorConfig{Version: "provider-v1", CustomRequest: func(context.Context, RequestInput) (RequestPlan, error) {
		return RequestPlan{Mode: DefaultRequest}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := configuration.EncodeUpload(&config.UploadConfig{CustomRequest: provider})
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := configuration.DecodeUpload(encoded)
	if err != nil {
		t.Fatal(err)
	}
	*encoded.CustomRequest.Binding.Path = "/changed"
	restored, err := configuration.EncodeUpload(decoded)
	if err != nil {
		t.Fatal(err)
	}
	if restored.CustomRequest == nil || restored.CustomRequest.Binding.Kind != "query" || *restored.CustomRequest.Binding.Path != "/provider-custom" || !restored.CustomRequest.Request {
		t.Fatal("restored Provider capability changed or rebuilt callback")
	}
	raw, err := decoded.CustomRequest.AntGoUploadRequestJSON()
	if err != nil {
		t.Fatal(err)
	}
	raw[0] = '!'
	if _, err = configuration.EncodeUpload(decoded); err != nil {
		t.Fatal("serialized capability exposed mutable bytes")
	}
	before, err := NewProcessor("/local-before", ProcessorConfig{Version: "before-v1", BeforeUpload: func(context.Context, BeforeInput) (BeforeDecision, error) { return Upload, nil }})
	if err != nil {
		t.Fatal(err)
	}
	local, err := NewProcessor("/local-custom", ProcessorConfig{Version: "local-v1", CustomRequest: func(context.Context, RequestInput) (RequestPlan, error) {
		return RequestPlan{Mode: DefaultRequest}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	for _, processor := range []*Processor{before, local} {
		body, _, err := renderUpload(t, config.Provider(config.Props{Upload: &config.UploadConfig{CustomRequest: provider}}, New(Props{ID: "provider-files", Processor: processor})))
		if err != nil {
			t.Fatal(err)
		}
		wire := uploadConfig(t, body)
		want := "provider-v1"
		if processor == local {
			want = "local-v1"
		}
		if wire.RequestProcessor == nil || wire.RequestProcessor.Version != want || !wire.RequestProcessor.Request || wire.Processor == nil {
			t.Fatal("Provider/local customRequest precedence changed")
		}
	}
	if _, err = configuration.EncodeUpload(&config.UploadConfig{CustomRequest: before}); err == nil {
		t.Fatal("Provider accepted a Processor with no CustomRequest")
	}
}

func TestRequestStreamWriterPreservesCallbackOrderAndValues(t *testing.T) {
	response := httptest.NewRecorder()
	stream := NewRequestStreamWriter(response)
	if response.Body.Len() != 0 {
		t.Fatal("creating a stream emitted an implicit callback")
	}
	for _, err := range []error{
		stream.Progress(option.Value[float64]{}), stream.Progress(option.Some(math.NaN())),
		stream.Success(`{"accepted":true}`), stream.Progress(option.Some(25.0)),
		stream.Error(errors.New("remote failure"), value.Value{}),
	} {
		if err != nil {
			t.Fatal(err)
		}
	}
	if !response.Flushed || response.Header().Get("Content-Type") != "application/x-ndjson" || response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("callback channel was not flushed as NDJSON")
	}
	lines := bytes.Split(bytes.TrimSpace(response.Body.Bytes()), []byte{'\n'})
	if len(lines) != 5 {
		t.Fatal("callback sequence was terminated or inferred")
	}
	frames := make([]protocol.UploadRequestFrame, len(lines))
	for i, line := range lines {
		var err error
		frames[i], err = protocol.Decode[protocol.UploadRequestFrame]("UploadRequestFrame", line)
		if err != nil {
			t.Fatal(err)
		}
	}
	if frames[0].Type != "progress" || frames[0].Percent != nil || frames[1].Percent == nil || frames[1].Percent.Number == nil || *frames[1].Percent.Number != "NaN" {
		t.Fatal("progress missing/NaN became a default zero")
	}
	if frames[2].Type != "success" || frames[2].Body == nil || frames[2].Body.Kind != "string" || frames[3].Type != "progress" {
		t.Fatal("writer parsed the success body or blocked later callbacks")
	}
	last := frames[4]
	if last.Type != "error" || last.Error == nil || last.Error.Kind != "object" || last.Body == nil || last.Body.Kind != "undefined" {
		t.Fatal("error or body presence was changed")
	}
	raw, err := json.Marshal(last.Error)
	if err != nil {
		t.Fatal(err)
	}
	var descriptor value.Value
	if err = json.Unmarshal(raw, &descriptor); err != nil {
		t.Fatal(err)
	}
	message, exists, err := descriptor.Lookup("message")
	if err != nil || !exists {
		t.Fatal("Go error did not become a callback descriptor")
	}
	var text string
	if err = message.Decode(&text); err != nil || text != "remote failure" {
		t.Fatal("Go error message changed")
	}
}

type requestFailWriter struct {
	header             http.Header
	body               bytes.Buffer
	writeErr, flushErr error
	short              bool
}

func (w *requestFailWriter) Header() http.Header {
	if w.header == nil {
		w.header = http.Header{}
	}
	return w.header
}
func (*requestFailWriter) WriteHeader(int) {}
func (w *requestFailWriter) Write(b []byte) (int, error) {
	if w.writeErr != nil {
		return 0, w.writeErr
	}
	if w.short {
		return 1, nil
	}
	return w.body.Write(b)
}
func (w *requestFailWriter) FlushError() error { return w.flushErr }
func TestRequestStreamWriterPropagatesEncodingWriteAndFlushErrors(t *testing.T) {
	w := &requestFailWriter{}
	if err := NewRequestStreamWriter(w).Success(func() {}); err == nil || w.body.Len() != 0 {
		t.Fatal("encoding failure emitted a frame")
	}
	writeErr, flushErr := errors.New("write failed"), errors.New("flush failed")
	for _, test := range []struct {
		writer *requestFailWriter
		want   error
	}{{&requestFailWriter{writeErr: writeErr}, writeErr}, {&requestFailWriter{flushErr: flushErr}, flushErr}, {&requestFailWriter{short: true}, io.ErrShortWrite}} {
		if err := NewRequestStreamWriter(test.writer).Success(nil); !errors.Is(err, test.want) {
			t.Fatalf("transport failure=%v, want %v", err, test.want)
		}
	}
}
