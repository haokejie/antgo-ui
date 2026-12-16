package upload

import (
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"strings"
	"testing"
)

func refControlWire(t *testing.T, action event.Action) (protocol.Command, protocol.UploadControl) {
	t.Helper()
	raw, err := action.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	control, err := protocol.Decode[protocol.UploadControl]("UploadControl", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	if command.Type != "upload.control" || command.Target != "live-files-root" {
		t.Fatal("Ref command did not target the actual Upload controller", command)
	}
	return command, control
}

func TestRefCallbacksUseTypedCapabilitiesAndLosslessValues(t *testing.T) {
	ref := NewRef("live-files")
	file := ref.File("")
	if ref.ID() != "live-files" || ref.RootID() != "live-files-root" || (Ref{}).RootID() != "" || file.Owner() != ref.ID() || file.UID() != "" || ref.XHR("request").Owner() != ref.ID() || ref.XHR("request").UID() != "request" {
		t.Fatal("Ref confused the native input, wrapper or capability owner")
	}
	_, success := refControlWire(t, ref.OnSuccess(value.Value{}, file))
	if success.Action != "success" || success.File == nil || success.File.Owner != ref.ID() || success.File.Uid != "" || success.Response == nil || success.Response.Kind != "undefined" || success.Xhr != nil || success.Error != nil || success.Event != nil {
		t.Fatal("success changed empty uid, undefined response or omitted XHR", success)
	}
	_, success = refControlWire(t, ref.OnSuccess(nil, file, ref.XHR("completed")))
	if success.Response == nil || success.Response.Kind != "null" || success.Xhr == nil || success.Xhr.Owner != ref.ID() || success.Xhr.Uid != "completed" {
		t.Fatal("explicit XHR was not a typed live-capability selector", success)
	}
	for _, test := range []struct {
		name, kind, number string
		percent            option.Value[float64]
	}{
		{name: "omitted"},
		{name: "null", kind: "null", percent: option.Null[float64]()},
		{name: "zero", kind: "number", number: "0", percent: option.Some(float64(0))},
		{name: "negative-zero", kind: "number", number: "-0", percent: option.Some(math.Copysign(0, -1))},
		{name: "nan", kind: "number", number: "NaN", percent: option.Some(math.NaN())},
		{name: "infinity", kind: "number", number: "Infinity", percent: option.Some(math.Inf(1))},
	} {
		t.Run(test.name, func(t *testing.T) {
			_, progress := refControlWire(t, ref.OnProgress(test.percent, file))
			if progress.Action != "progress" || progress.Event == nil || progress.File == nil || progress.Response != nil || progress.Xhr != nil {
				t.Fatal("invalid progress callback fields", progress)
			}
			if test.kind == "" {
				if progress.Event.Percent != nil {
					t.Fatal("missing percent became present")
				}
			} else if progress.Event.Percent == nil || progress.Event.Percent.Kind != test.kind || (test.number != "" && (progress.Event.Percent.Number == nil || *progress.Event.Percent.Number != test.number)) {
				t.Fatal("progress percent lost its JavaScript value", progress.Event.Percent)
			}
		})
	}
	_, failure := refControlWire(t, ref.OnError(errors.New("request failed"), value.Value{}, file))
	if failure.Action != "error" || failure.Error == nil || failure.Error.Kind != "object" || failure.Error.Object == nil || failure.Response == nil || failure.Response.Kind != "undefined" {
		t.Fatal("error callback data was changed", failure)
	}
	message := failure.Error.Object.Fields["message"]
	name := failure.Error.Object.Fields["name"]
	if string(message.Scalar) != `"request failed"` || string(name.Scalar) != `"Error"` {
		t.Fatal("Go error did not use RequestStreamWriter's explicit descriptor")
	}
	_, empty := refControlWire(t, ref.OnBatchStart(nil))
	if empty.Batch == nil || *empty.Batch == nil || len(*empty.Batch) != 0 {
		t.Fatal("an explicit empty batch was lost")
	}
}

func TestRefActionsFreezeArgumentsAndRejectForeignCapabilities(t *testing.T) {
	ref := NewRef("live-files")
	foreign := NewRef("other-files")
	parsed := ref.File("parsed")
	batch := []BatchStartFile{{File: ref.File("original"), ParsedFile: &parsed}, {File: ref.File("keep")}}
	batchAction := ref.OnBatchStart(batch)
	batch[0].File = foreign.File("changed")
	parsed = foreign.File("changed-parsed")
	_, result := refControlWire(t, batchAction)
	if result.Batch == nil || len(*result.Batch) != 2 || (*result.Batch)[0].File.Uid != "original" || (*result.Batch)[0].ParsedFile == nil || (*result.Batch)[0].ParsedFile.Uid != "parsed" || (*result.Batch)[1].ParsedFile != nil {
		t.Fatal("batch observed later slice or parsed-selector mutations")
	}
	response := map[string]any{"nested": map[string]any{"version": "declared", "missing": value.Value{}}}
	xhrs := []XHRRef{ref.XHR("completed")}
	successAction := ref.OnSuccess(response, ref.File("original"), xhrs...)
	response["nested"].(map[string]any)["version"] = "changed"
	xhrs[0] = foreign.XHR("changed")
	_, success := refControlWire(t, successAction)
	if success.Xhr == nil || success.Xhr.Uid != "completed" || success.Response == nil || success.Response.Object == nil {
		t.Fatal("success did not freeze its XHR selector or response")
	}
	nested := success.Response.Object.Fields["nested"]
	if nested.Object == nil || string(nested.Object.Fields["version"].Scalar) != `"declared"` || nested.Object.Fields["missing"].Kind != "undefined" {
		t.Fatal("nested response data changed after action creation")
	}
	foreignParsed := foreign.File("foreign")
	for _, action := range []event.Action{
		NewRef("bad owner").Abort(),
		(Ref{}).OnBatchStart(nil),
		ref.OnBatchStart([]BatchStartFile{{File: FileRef{}}}),
		ref.OnBatchStart([]BatchStartFile{{File: foreign.File("foreign")}}),
		ref.OnBatchStart([]BatchStartFile{{File: ref.File("original"), ParsedFile: &foreignParsed}}),
		ref.OnSuccess(nil, FileRef{}),
		ref.OnSuccess(nil, foreign.File("foreign")),
		ref.OnSuccess(nil, ref.File("original"), XHRRef{}),
		ref.OnSuccess(nil, ref.File("original"), foreign.XHR("foreign")),
		ref.OnSuccess(nil, ref.File("original"), ref.XHR("one"), ref.XHR("two")),
		ref.OnSuccess(make(chan int), ref.File("original")),
		ref.OnProgress(option.Some(float64(10)), foreign.File("foreign")),
		ref.OnError(nil, nil, foreign.File("foreign")),
	} {
		if _, err := action.JSON(t.Context()); err == nil {
			t.Fatal("invalid or foreign capability action produced a command")
		}
	}
}

func TestRefCaptureRegistersTypedOutputModels(t *testing.T) {
	ref := NewRef("live-files")
	files := state.New("captured-files", []File{})
	native := state.New("captured-native", NativeElementDescriptor{})
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	for _, test := range []struct {
		command     event.Command
		query, dest string
		codec       string
	}{
		{Capture(ref.GetFileList(), files), "file-list", "captured-files", "array"},
		{Capture(ref.GetNativeElement(), native), "native-element", "captured-native", "object"},
		{Capture(ref.GetFileList(), files), "file-list", "captured-files", "array"},
	} {
		raw, err := test.command.JSON(ctx)
		if err != nil {
			t.Fatal(err)
		}
		command, err := protocol.Decode[protocol.Command]("Command", raw)
		if err != nil {
			t.Fatal(err)
		}
		read, err := protocol.Decode[protocol.UploadRead]("UploadRead", command.Data)
		if err != nil {
			t.Fatal(err)
		}
		if command.Type != "upload.read" || command.Target != ref.RootID() || read.Query.Kind != test.query || read.Destination != test.dest || read.Result.Kind != test.codec {
			t.Fatal("capture lost its typed query or target", command, read)
		}
		if test.codec == "array" && (read.Result.Items == nil || read.Result.Items.Kind != "value") {
			t.Fatal("fileList output did not retain File's atomic metadata codec")
		}
	}
	if len(scope.Models()) != 2 {
		t.Fatal("capture created an additional Upload business model")
	}
	model, err := scope.Model("captured-files")
	if err != nil || string(model.Initial) != "[]" || model.Codec.Kind != "array" || model.Codec.Items == nil || model.Codec.Items.Kind != "value" {
		t.Fatal("capture changed the caller's output model", model, err)
	}
	for _, command := range []event.Command{
		Capture(Query[[]File]{}, files),
		Capture((Ref{}).GetFileList(), files),
		Capture(NewRef("bad owner").GetNativeElement(), native),
		Capture(ref.GetFileList(), state.Ref[[]File]{}),
	} {
		if _, err := command.JSON(ctx); err == nil {
			t.Fatal("invalid query produced a capture command")
		}
	}
}

func TestRefCallbackCommandsKeepMutationCaptureOrder(t *testing.T) {
	ref := NewRef("live-files")
	snapshot := state.New("ref-snapshot", []File{})
	ctx := render.WithScope(t.Context(), render.NewScope())
	// Exercise the real local-action binding, which keeps the mutation and typed
	// read adjacent for the browser's single command transaction.
	binding := event.Do[struct{}](ref.OnProgress(option.Some(float64(25)), ref.File("current")), Capture(ref.GetFileList(), snapshot))
	raw, err := binding.JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var wire struct {
		Kind     string             `json:"kind"`
		Commands []protocol.Command `json:"commands"`
	}
	if err := json.Unmarshal(raw, &wire); err != nil {
		t.Fatal(err)
	}
	if wire.Kind != "local" || len(wire.Commands) != 2 || wire.Commands[0].Type != "upload.control" || wire.Commands[1].Type != "upload.read" || !strings.Contains(string(wire.Commands[0].Data), `"action":"progress"`) {
		t.Fatal("the local binding reordered or split the Ref transaction", string(raw))
	}
}
