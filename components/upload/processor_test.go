package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func processorHTTP(t *testing.T, p *Processor, q processorRequest) *httptest.ResponseRecorder {
	t.Helper()
	bindingJSON, err := p.endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingJSON)
	if err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(q)
	if err != nil {
		t.Fatal(err)
	}
	envelope := protocol.Envelope{Protocol: protocol.Version, Build: "processor-test", Scope: "processor-page", Request: "http-request", Instance: q.Owner + "-root", Event: "upload.process", Schema: *binding.Schema, Sequence: 1, Region: "", Revision: 0, Regions: map[string]int{}, Data: data}
	body, err := protocol.Marshal("Envelope", envelope)
	if err != nil {
		t.Fatal(err)
	}
	// A metadata decision declares no resources; exercise the real endpoint without
	// coupling this contract to the current generated asset manifest.
	ctx := render.WithApplication(t.Context(), render.Application{Build: "processor-test", Bundle: &assets.Bundle{}, Restore: func(ctx context.Context, _ protocol.Envelope) (context.Context, error) { return ctx, nil }})
	request := httptest.NewRequest(http.MethodPost, p.Path(), bytes.NewReader(body)).WithContext(ctx)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	p.ServeHTTP(response, request)
	return response
}
func processResult(t *testing.T, response *httptest.ResponseRecorder) (protocol.Command, protocol.UploadProcess) {
	t.Helper()
	if response.Code != http.StatusOK {
		t.Fatalf("Processor HTTP %d: %s", response.Code, response.Body.String())
	}
	wire, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if len(wire.Operations) != 1 || len(wire.Fragments) != 0 || len(wire.Resources) != 0 {
		t.Fatal("metadata decision created a second UI or resources")
	}
	command := wire.Operations[0]
	if command.Type != "upload.process" {
		t.Fatalf("wrong command %s", command.Type)
	}
	result, err := protocol.Decode[protocol.UploadProcess]("UploadProcess", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	return command, result
}

func TestProcessorHTTPPreservesBatchPresenceAndRoutesCurrentOwner(t *testing.T) {
	first, err := NewFile(FileInfo{UID: "first", Name: "first.txt", Response: value.Value{}})
	if err != nil {
		t.Fatal(err)
	}
	later, err := encodeValue(map[string]any{"name": "later.txt", "type": "text/plain", "unknown": nil, "percent": value.Value{}})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	p, err := NewProcessor("/upload-policy", ProcessorConfig{Version: "policy-v1", BeforeUpload: func(_ context.Context, in BeforeInput) (BeforeDecision, error) {
		calls++
		if len(in.FileList) != 2 {
			t.Fatal("batch metadata changed")
		}
		if _, exists, err := in.FileList[1].Lookup("uid"); err != nil || exists {
			t.Fatal("later member's uid was invented")
		}
		percent, exists, err := in.FileList[1].Lookup("percent")
		if err != nil || !exists || !percent.IsUndefined() {
			t.Fatal("own undefined metadata was lost")
		}
		unknown, exists, err := in.FileList[1].Lookup("unknown")
		if err != nil || !exists || !unknown.IsNull() {
			t.Fatal("unknown metadata was lost")
		}
		return Ignore, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	for _, owner := range []string{"first-upload", "second-upload"} {
		command, result := processResult(t, processorHTTP(t, p, processorRequest{Version: "policy-v1", Request: "decision-" + owner, Owner: owner, Kind: "before", File: first, FileList: []value.Value{first.Value(), later}}))
		if command.Target != owner+"-root" || result.Version != "policy-v1" || result.Request != "decision-"+owner || result.Uid != "first" || result.Kind != "before" || result.Decision == nil || *result.Decision != "ignore" || result.Allow != nil {
			t.Fatal("Processor captured one Upload owner or changed its decision")
		}
	}
	if calls != 2 {
		t.Fatalf("callback calls=%d", calls)
	}
}

func TestProcessorHTTPKeepsFalseRemoveAndPropagatesCallbackErrors(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "", Name: "empty-key.txt"})
	if err != nil {
		t.Fatal(err)
	}
	p, err := NewProcessor("/remove-policy", ProcessorConfig{Version: "v1", OnRemove: func(context.Context, File) (bool, error) { return false, nil }})
	if err != nil {
		t.Fatal(err)
	}
	_, result := processResult(t, processorHTTP(t, p, processorRequest{Version: "v1", Request: "remove-1", Owner: "files", Kind: "remove", File: file}))
	if result.Allow == nil || *result.Allow || result.Decision != nil || result.Uid != "" {
		t.Fatal("false remove or empty uid presence changed")
	}
	for _, kind := range []string{"before", "remove"} {
		broken, err := NewProcessor("/failed-policy", ProcessorConfig{Version: "v1", BeforeUpload: func(context.Context, BeforeInput) (BeforeDecision, error) {
			return Upload, errors.New("decision failed")
		}, OnRemove: func(context.Context, File) (bool, error) { return true, errors.New("decision failed") }})
		if err != nil {
			t.Fatal(err)
		}
		response := processorHTTP(t, broken, processorRequest{Version: "v1", Request: "failed", Owner: "files", Kind: kind, File: file, FileList: []value.Value{file.Value()}})
		if response.Code != http.StatusInternalServerError || !strings.Contains(response.Body.String(), "decision failed") || strings.Contains(response.Body.String(), `"operations"`) {
			t.Fatal("callback error was converted to a decision", response.Code, response.Body.String())
		}
	}
}

func TestProcessorValidationRejectsInvalidRoleVersionAndDecision(t *testing.T) {
	for _, config := range []ProcessorConfig{{Version: "v1"}, {Version: "", OnRemove: func(context.Context, File) (bool, error) { return true, nil }}, {Version: "v\x00x", OnRemove: func(context.Context, File) (bool, error) { return true, nil }}} {
		if _, err := NewProcessor("/bad-policy", config); err == nil {
			t.Fatal("invalid Processor accepted")
		}
	}
	file, err := NewFile(FileInfo{UID: "u", Name: "file.txt"})
	if err != nil {
		t.Fatal(err)
	}
	p, err := NewProcessor("/invalid-decision", ProcessorConfig{Version: "v1", BeforeUpload: func(context.Context, BeforeInput) (BeforeDecision, error) { return BeforeDecision("invalid"), nil }})
	if err != nil {
		t.Fatal(err)
	}
	for _, q := range []processorRequest{
		{Version: "old", Request: "q", Owner: "files", Kind: "before", File: file, FileList: []value.Value{file.Value()}},
		{Version: "v1", Request: "q", Owner: "bad owner", Kind: "before", File: file, FileList: []value.Value{file.Value()}},
		{Version: "v1", Request: "q", Owner: "files", Kind: "remove", File: file},
		{Version: "v1", Request: "q", Owner: "files", Kind: "before", File: file},
		{Version: "v1", Request: "q", Owner: "files", Kind: "before", File: file, FileList: []value.Value{file.Value()}},
	} {
		response := processorHTTP(t, p, q)
		if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), `"operations"`) {
			t.Fatal("invalid request produced a command", response.Code, response.Body.String())
		}
	}
}

func TestProcessorSSRValidatesOnlyItsConfiguredRoleAndCoexistsWithRenderer(t *testing.T) {
	before, err := NewProcessor("/only-before", ProcessorConfig{Version: "v1", BeforeUpload: func(context.Context, BeforeInput) (BeforeDecision, error) { return Upload, nil }})
	if err != nil {
		t.Fatal(err)
	}
	remove, err := NewProcessor("/only-remove", ProcessorConfig{Version: "v1", OnRemove: func(context.Context, File) (bool, error) { return true, nil }})
	if err != nil {
		t.Fatal(err)
	}
	for _, props := range []Props{
		{ID: "conflict", Processor: before, BeforeUpload: BeforeRule{Decision: Keep}},
		{ID: "conflict", Processor: before, BeforeUpload: BeforeRule{Resolve: expr.Literal("upload")}},
		{ID: "conflict", Processor: remove, OnRemove: RemoveRule{Allow: option.Some(false)}},
		{ID: "conflict", Processor: remove, OnRemove: RemoveRule{Resolve: expr.Literal(true)}},
		{ID: "conflict", Processor: &Processor{}},
	} {
		if _, _, err := renderUpload(t, New(props)); err == nil {
			t.Fatal("invalid Processor declaration rendered")
		}
	}
	for _, props := range []Props{{ID: "before-files", Processor: before, OnRemove: RemoveRule{Allow: option.Some(false)}}, {ID: "remove-files", Processor: remove, BeforeUpload: BeforeRule{Decision: Keep}}} {
		body, _, err := renderUpload(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		wire := uploadConfig(t, body)
		if wire.Processor == nil || wire.Processor.Binding.Kind != "query" || wire.Processor.Version != "v1" || wire.Processor.Before != (props.Processor == before) || wire.Processor.Remove != (props.Processor == remove) {
			t.Fatal("Processor role or Query binding missing")
		}
	}
	r, err := NewRenderer("/renderer-with-policy", Props{ID: "renderer-policy", Processor: before, IconRender: func(context.Context, IconRenderInfo) (content.Node, error) { return content.Text("file"), nil }}, RendererConfig{Version: "render-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, r.Upload())
	if err != nil {
		t.Fatal(err)
	}
	wire := uploadConfig(t, body)
	if wire.Processor == nil || wire.Renderer == nil || wire.Processor.Version == wire.Renderer.Version {
		t.Fatal("Processor and Renderer did not retain independent capabilities")
	}
}

func TestProcessorActionDataHTTPPreservesMetadataAndResultPresence(t *testing.T) {
	metadata, err := encodeValue(map[string]any{"uid": "selected", "name": "file.txt", "size": 0, "unknown": nil, "percent": value.Value{}})
	if err != nil {
		t.Fatal(err)
	}
	file, err := FileFromValue(metadata)
	if err != nil {
		t.Fatal(err)
	}
	p, err := NewProcessor("/request-policy", ProcessorConfig{Version: "request-v1", Action: func(_ context.Context, got File) (string, error) {
		percent, exists, err := got.Value().Lookup("percent")
		if err != nil || !exists || !percent.IsUndefined() {
			t.Fatal("Action lost original metadata presence")
		}
		return "", nil
	}, Data: func(_ context.Context, got File) (map[string]any, error) {
		return map[string]any{"record": got.Value(), "child": map[string]any{"missing": value.Value{}, "null": nil}, "items": []any{value.Value{}, got.Value()}}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	command, action := processResult(t, processorHTTP(t, p, processorRequest{Version: "request-v1", Request: "action-1", Owner: "request-files", Kind: "action", File: file}))
	if command.Target != "request-files-root" || action.Action == nil || *action.Action != "" || action.Data != nil || action.Decision != nil || action.Allow != nil || action.Kind != "action" || action.Uid != "selected" {
		t.Fatal("empty Action or role-specific presence changed")
	}
	_, data := processResult(t, processorHTTP(t, p, processorRequest{Version: "request-v1", Request: "data-1", Owner: "request-files", Kind: "data", File: file}))
	if data.Data == nil || data.Data.Kind != "object" || data.Action != nil || data.Decision != nil || data.Allow != nil || data.Kind != "data" {
		t.Fatal("Data did not return only an object field")
	}
	encoded, err := json.Marshal(data.Data)
	if err != nil {
		t.Fatal(err)
	}
	var restored value.Value
	if err = json.Unmarshal(encoded, &restored); err != nil {
		t.Fatal(err)
	}
	record, _, err := restored.Lookup("record")
	if err != nil {
		t.Fatal(err)
	}
	uid, exists, err := record.Lookup("uid")
	if err != nil || !exists || uid.Kind() != "string" {
		t.Fatal("nested File metadata was wrapped twice")
	}
	percent, exists, err := record.Lookup("percent")
	if err != nil || !exists || !percent.IsUndefined() {
		t.Fatal("nested File own undefined field was lost")
	}
	child, _, err := restored.Lookup("child")
	if err != nil {
		t.Fatal(err)
	}
	missing, exists, err := child.Lookup("missing")
	if err != nil || !exists || !missing.IsUndefined() {
		t.Fatal("nested value.Value undefined was lost")
	}
	items, _, err := restored.Lookup("items")
	if err != nil {
		t.Fatal(err)
	}
	first, exists, err := items.Lookup(0)
	if err != nil || !exists || !first.IsUndefined() {
		t.Fatal("array value.Value undefined was lost")
	}
	empty, err := NewProcessor("/empty-data", ProcessorConfig{Version: "v1", Data: func(context.Context, File) (map[string]any, error) { return nil, nil }})
	if err != nil {
		t.Fatal(err)
	}
	_, emptyData := processResult(t, processorHTTP(t, empty, processorRequest{Version: "v1", Request: "data-empty", Owner: "empty-files", Kind: "data", File: file}))
	if emptyData.Data == nil || emptyData.Data.Kind != "object" || emptyData.Data.Object == nil || len(emptyData.Data.Object.Fields) != 0 {
		t.Fatal("nil Data map did not retain an empty object")
	}
}

func TestProcessorActionDataErrorsNeverProduceCommands(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "u", Name: "file.txt"})
	if err != nil {
		t.Fatal(err)
	}
	p, err := NewProcessor("/request-errors", ProcessorConfig{Version: "v1", Action: func(context.Context, File) (string, error) { return "/must-not-upload", errors.New("action rejected") }, Data: func(context.Context, File) (map[string]any, error) {
		return map[string]any{"unused": true}, errors.New("data rejected")
	}})
	if err != nil {
		t.Fatal(err)
	}
	for _, kind := range []string{"action", "data"} {
		response := processorHTTP(t, p, processorRequest{Version: "v1", Request: "fail-" + kind, Owner: "files", Kind: kind, File: file})
		if response.Code != http.StatusInternalServerError || !strings.Contains(response.Body.String(), kind+" rejected") || strings.Contains(response.Body.String(), `"operations"`) {
			t.Fatal("request error became a success/default decision", response.Code, response.Body.String())
		}
	}
	invalid, err := NewProcessor("/invalid-data-result", ProcessorConfig{Version: "v1", Data: func(context.Context, File) (map[string]any, error) { return map[string]any{"callback": func() {}}, nil }})
	if err != nil {
		t.Fatal(err)
	}
	response := processorHTTP(t, invalid, processorRequest{Version: "v1", Request: "invalid-result", Owner: "files", Kind: "data", File: file})
	if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), `"operations"`) {
		t.Fatal("unencodable request fields were silently accepted")
	}
}

func TestProcessorActionDataSSRChecksOnlyMatchingStaticRoles(t *testing.T) {
	action, err := NewProcessor("/only-action", ProcessorConfig{Version: "v1", Action: func(context.Context, File) (string, error) { return "", nil }})
	if err != nil {
		t.Fatal(err)
	}
	data, err := NewProcessor("/only-data", ProcessorConfig{Version: "v1", Data: func(context.Context, File) (map[string]any, error) { return nil, nil }})
	if err != nil {
		t.Fatal(err)
	}
	for _, props := range []Props{
		{ID: "conflict", Processor: action, Action: "/static"},
		{ID: "conflict", Processor: action, ActionResolve: expr.Literal("")},
		{ID: "conflict", Processor: data, Data: map[string]any{}},
		{ID: "conflict", Processor: data, Data: map[string]any(nil)},
		{ID: "conflict", Processor: data, DataResolve: expr.Object(map[string]expr.Expression{})},
	} {
		if _, _, err := renderUpload(t, New(props)); err == nil {
			t.Fatal("matching Processor/static role conflict rendered")
		}
	}
	for _, props := range []Props{
		{ID: "async-action", Processor: action, Data: map[string]any{}, BeforeUpload: BeforeRule{Decision: Keep}, OnRemove: RemoveRule{Allow: option.Some(false)}},
		{ID: "async-data", Processor: data, Action: "/upload", BeforeUpload: BeforeRule{Decision: Upload}},
	} {
		body, _, err := renderUpload(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		wire := uploadConfig(t, body)
		if wire.Processor == nil || wire.Processor.Binding.Kind != "query" || wire.Processor.Action != (props.Processor == action) || wire.Processor.Data != (props.Processor == data) || wire.Processor.Before || wire.Processor.Remove {
			t.Fatal("Processor request roles were not encoded independently")
		}
	}
}

func TestProcessorTransformHTTPPreservesSkipBlobAndFileConstructorFields(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "original", Name: "original.txt", Type: option.Some("text/plain")})
	if err != nil {
		t.Fatal(err)
	}
	later, err := encodeValue(map[string]any{"name": "later.txt", "custom": value.Value{}})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name         string
		transform    *FileTransform
		kind, number string
	}{
		{name: "skip"},
		{name: "blob", transform: &FileTransform{URL: "/transform?mode=blob"}},
		{name: "file-unset", transform: &FileTransform{URL: "https://example.test/transform", Headers: map[string]string{"X-Transform": "yes"}, WithCredentials: true, File: &TransformFileInfo{Name: "", Type: ""}}},
		{name: "file-null", transform: &FileTransform{URL: "/transform", File: &TransformFileInfo{LastModified: option.Null[float64]()}}, kind: "null"},
		{name: "file-zero", transform: &FileTransform{URL: "/transform", File: &TransformFileInfo{LastModified: option.Some(0.0)}}, kind: "number", number: "0"},
		{name: "file-minus-zero", transform: &FileTransform{URL: "/transform", File: &TransformFileInfo{LastModified: option.Some(math.Copysign(0, -1))}}, kind: "number", number: "-0"},
		{name: "file-nan", transform: &FileTransform{URL: "/transform", File: &TransformFileInfo{LastModified: option.Some(math.NaN())}}, kind: "number", number: "NaN"},
		{name: "file-infinity", transform: &FileTransform{URL: "http://example.test/transform", File: &TransformFileInfo{LastModified: option.Some(math.Inf(1))}}, kind: "number", number: "Infinity"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p, err := NewProcessor("/transform-policy", ProcessorConfig{Version: "transform-v1", Transform: func(_ context.Context, in BeforeInput) (*FileTransform, error) {
				info, err := in.File.Info()
				if err != nil {
					t.Fatal(err)
				}
				if info.UID != "original" || info.Name != "original.txt" || len(in.FileList) != 2 {
					t.Fatal("Transform changed original metadata")
				}
				if _, exists, err := in.FileList[1].Lookup("uid"); err != nil || exists {
					t.Fatal("Transform invented a batch member uid")
				}
				return tc.transform, nil
			}})
			if err != nil {
				t.Fatal(err)
			}
			_, result := processResult(t, processorHTTP(t, p, processorRequest{Version: "transform-v1", Request: tc.name, Owner: "transform-files", Kind: "transform", File: file, FileList: []value.Value{file.Value(), later}}))
			if result.Kind != "transform" || result.Uid != "original" || result.Skip == nil || *result.Skip != (tc.transform == nil) || result.Action != nil || result.Data != nil || result.Allow != nil || result.Decision != nil {
				t.Fatal("Transform mixed role fields or lost skip presence")
			}
			if tc.transform == nil {
				if result.Transform != nil {
					t.Fatal("skip produced an endpoint")
				}
				return
			}
			wire := result.Transform
			if wire == nil || wire.Url != tc.transform.URL || wire.Headers == nil || wire.WithCredentials != tc.transform.WithCredentials {
				t.Fatal("Transform endpoint fields changed")
			}
			if tc.transform.File == nil {
				if wire.File != nil {
					t.Fatal("Blob result acquired File constructor metadata")
				}
				return
			}
			if wire.File == nil || wire.File.Name != "" || wire.File.Type != "" {
				t.Fatal("explicit empty File name/type changed")
			}
			if tc.kind == "" {
				if wire.File.LastModified != nil {
					t.Fatal("missing LastModified acquired a value")
				}
				return
			}
			if wire.File.LastModified == nil || wire.File.LastModified.Kind != tc.kind {
				t.Fatal("LastModified presence changed")
			}
			if tc.kind == "number" && (wire.File.LastModified.Number == nil || *wire.File.LastModified.Number != tc.number) {
				t.Fatal("LastModified number was coerced before File constructor")
			}
		})
	}
}

func TestProcessorTransformRejectsInvalidDescriptorsAndCallbackErrors(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "u", Name: "file.txt"})
	if err != nil {
		t.Fatal(err)
	}
	for _, transform := range []FileTransform{
		{}, {URL: "relative/transform"}, {URL: "//outside.test/transform"}, {URL: "javascript:run()"}, {URL: "/\\outside"},
		{URL: "/transform", Headers: map[string]string{"bad name": "value"}},
		{URL: "/transform", Headers: map[string]string{"X-Test": "value\r\nInjected: yes"}},
		{URL: "/transform", Headers: map[string]string{"X-Test": "中"}},
	} {
		p, err := NewProcessor("/bad-transform", ProcessorConfig{Version: "v1", Transform: func(context.Context, BeforeInput) (*FileTransform, error) { return &transform, nil }})
		if err != nil {
			t.Fatal(err)
		}
		response := processorHTTP(t, p, processorRequest{Version: "v1", Request: "bad", Owner: "files", Kind: "transform", File: file, FileList: []value.Value{file.Value()}})
		if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), `"operations"`) {
			t.Fatal("invalid Transform descriptor produced a command")
		}
	}
	p, err := NewProcessor("/failed-transform", ProcessorConfig{Version: "v1", Transform: func(context.Context, BeforeInput) (*FileTransform, error) {
		return nil, errors.New("conversion rejected")
	}})
	if err != nil {
		t.Fatal(err)
	}
	response := processorHTTP(t, p, processorRequest{Version: "v1", Request: "error", Owner: "files", Kind: "transform", File: file, FileList: []value.Value{file.Value()}})
	if response.Code != http.StatusInternalServerError || !strings.Contains(response.Body.String(), "conversion rejected") || strings.Contains(response.Body.String(), `"operations"`) {
		t.Fatal("Transform error became an implicit skip/success")
	}
}

func TestProcessorTransformSSRAllowsDecisionComposition(t *testing.T) {
	transform, err := NewProcessor("/transform-only", ProcessorConfig{Version: "v1", Transform: func(context.Context, BeforeInput) (*FileTransform, error) { return nil, nil }})
	if err != nil {
		t.Fatal(err)
	}
	both, err := NewProcessor("/transform-with-decision", ProcessorConfig{Version: "v1", BeforeUpload: func(context.Context, BeforeInput) (BeforeDecision, error) { return Upload, nil }, Transform: func(context.Context, BeforeInput) (*FileTransform, error) { return nil, nil }})
	if err != nil {
		t.Fatal(err)
	}
	for _, props := range []Props{
		{ID: "transform-rule", Processor: transform, BeforeUpload: BeforeRule{Decision: Keep}, Action: "/upload", Data: map[string]any{}},
		{ID: "transform-expression", Processor: transform, BeforeUpload: BeforeRule{Resolve: expr.Literal("ignore")}},
		{ID: "transform-decisions", Processor: both},
	} {
		body, _, err := renderUpload(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		wire := uploadConfig(t, body)
		if wire.Processor == nil || !wire.Processor.Transform || wire.Processor.Before != (props.Processor == both) || wire.Processor.Action || wire.Processor.Data || wire.Processor.Remove {
			t.Fatal("Transform capability lost its independent decision role")
		}
	}
}
