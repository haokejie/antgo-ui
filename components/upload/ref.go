package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"slices"
	"strings"
)

// Ref identifies Upload's native file input. RootID identifies its wrapping
// nativeElement; File and XHR refer to capabilities held by that live Upload.
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }
func (r Ref) RootID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}

// FileRef selects a real browser File by its Upload owner and uid. File metadata
// declared with FileList does not create a browser File capability.
type FileRef struct{ owner, uid string }

// XHRRef selects a completed real XMLHttpRequest held by its Upload owner. A
// descriptor or customRequest response does not create an XHR capability.
type XHRRef struct{ owner, uid string }

func (r Ref) File(uid string) FileRef { return FileRef{owner: r.id, uid: uid} }
func (r Ref) XHR(uid string) XHRRef   { return XHRRef{owner: r.id, uid: uid} }
func (f FileRef) Owner() string       { return f.owner }
func (f FileRef) UID() string         { return f.uid }
func (x XHRRef) Owner() string        { return x.owner }
func (x XHRRef) UID() string          { return x.uid }

func (f FileRef) wire(owner string) (protocol.UploadFileRef, error) {
	if err := validateRef(Ref{id: f.owner}); err != nil {
		return protocol.UploadFileRef{}, fmt.Errorf("upload: FileRef requires a stable owner")
	}
	if f.owner != owner {
		return protocol.UploadFileRef{}, fmt.Errorf("upload: FileRef belongs to another Upload")
	}
	return protocol.UploadFileRef{Owner: f.owner, Uid: f.uid}, nil
}
func (x XHRRef) wire(owner string) (protocol.UploadXHRRef, error) {
	if err := validateRef(Ref{id: x.owner}); err != nil {
		return protocol.UploadXHRRef{}, fmt.Errorf("upload: XHRRef requires a stable owner")
	}
	if x.owner != owner {
		return protocol.UploadXHRRef{}, fmt.Errorf("upload: XHRRef belongs to another Upload")
	}
	return protocol.UploadXHRRef{Owner: x.owner, Uid: x.uid}, nil
}

// BatchStartFile mirrors one onBatchStart entry. A nil ParsedFile selects the
// original keep branch; a non-nil value refers to a real parsed File. BatchStart
// updates the existing list and emits OnChange; it does not start an HTTP upload.
type BatchStartFile struct {
	File       FileRef
	ParsedFile *FileRef
}

func (r Ref) OnBatchStart(files []BatchStartFile) event.Action {
	batch := make([]protocol.UploadBatchStartFile, len(files))
	for i, entry := range slices.Clone(files) {
		file, err := entry.File.wire(r.id)
		if err != nil {
			return r.control(protocol.UploadControl{}, err)
		}
		batch[i].File = file
		if entry.ParsedFile != nil {
			parsed, err := entry.ParsedFile.wire(r.id)
			if err != nil {
				return r.control(protocol.UploadControl{}, err)
			}
			batch[i].ParsedFile = &parsed
		}
	}
	return r.control(protocol.UploadControl{Action: "batch-start", Batch: &batch}, nil)
}

// OnSuccess invokes the original state update with a live File. Omitting xhr
// preserves undefined; supplying XHRRef requires that real completed request.
func (r Ref) OnSuccess(response any, file FileRef, xhr ...XHRRef) event.Action {
	selected, err := file.wire(r.id)
	if err != nil {
		return r.control(protocol.UploadControl{}, err)
	}
	if len(xhr) > 1 {
		return r.control(protocol.UploadControl{}, fmt.Errorf("upload: OnSuccess accepts at most one XHRRef"))
	}
	value, err := encodeComputed(response)
	if err != nil {
		return r.control(protocol.UploadControl{}, err)
	}
	data := protocol.UploadControl{Action: "success", File: &selected, Response: &value}
	if len(xhr) == 1 {
		selectedXHR, err := xhr[0].wire(r.id)
		if err != nil {
			return r.control(protocol.UploadControl{}, err)
		}
		data.Xhr = &selectedXHR
	}
	return r.control(data, nil)
}

// OnProgress preserves an omitted, null or numeric percent, including NaN and
// infinities, and invokes Upload's original onProgress state update.
func (r Ref) OnProgress(percent option.Value[float64], file FileRef) event.Action {
	selected, err := file.wire(r.id)
	return r.control(protocol.UploadControl{Action: "progress", File: &selected, Event: &protocol.UploadRefProgressEvent{Percent: optionNumberWire(percent)}}, err)
}

// OnError preserves callback data. A Go error uses the same {name,message}
// descriptor as RequestStreamWriter.Error; it does not manufacture browser IO.
func (r Ref) OnError(failure any, response any, file FileRef) event.Action {
	selected, err := file.wire(r.id)
	if err != nil {
		return r.control(protocol.UploadControl{}, err)
	}
	if failure, ok := failure.(error); ok {
		return r.onErrorValue(map[string]any{"name": "Error", "message": failure.Error()}, response, selected)
	}
	return r.onErrorValue(failure, response, selected)
}

func (r Ref) onErrorValue(failure any, response any, file protocol.UploadFileRef) event.Action {
	errorValue, err := encodeComputed(failure)
	if err != nil {
		return r.control(protocol.UploadControl{}, err)
	}
	responseValue, err := encodeComputed(response)
	return r.control(protocol.UploadControl{Action: "error", File: &file, Error: &errorValue, Response: &responseValue}, err)
}

type refAction struct {
	ref  Ref
	data json.RawMessage
	err  error
}

func (r Ref) control(data protocol.UploadControl, err error) event.Action {
	if err == nil {
		err = validateRef(r)
	}
	var raw json.RawMessage
	if err == nil {
		// Encoding now freezes nested callback values, batch entries and optional
		// selectors before callers can mutate their original maps or pointers.
		raw, err = protocol.Marshal("UploadControl", data)
	}
	return refAction{ref: r, data: raw, err: err}
}
func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	return event.NewCommand("upload.control", a.ref.RootID(), a.data).JSON(ctx)
}
func validateRef(r Ref) error {
	if r.id == "" || strings.ContainsAny(r.id, " \t\r\n\x00") {
		return fmt.Errorf("upload: a stable Ref is required")
	}
	return nil
}

// Abort cancels one native request by uid, or all requests when omitted.
func (r Ref) Abort(uid ...string) event.Action { return abortAction{r: r, uid: slices.Clone(uid)} }

type abortAction struct {
	r   Ref
	uid []string
}

func (a abortAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.r.id == "" || strings.ContainsAny(a.r.id, " \t\r\n\x00") {
		return nil, fmt.Errorf("upload: Abort requires a stable Ref")
	}
	if len(a.uid) > 1 {
		return nil, fmt.Errorf("upload: Abort accepts at most one uid")
	}
	data := map[string]any{"action": "abort"}
	if len(a.uid) == 1 {
		data["uid"] = a.uid[0]
	}
	return event.NewCommand("upload.control", a.r.RootID(), data).JSON(ctx)
}
