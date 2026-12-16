package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strings"
)

type RendererConfig struct{ Version string }
type rendererRequest struct {
	Version string      `json:"version"`
	Request string      `json:"request"`
	Context value.Value `json:"context"`
}
type rendererState struct {
	version     string
	binding     event.Binding[rendererRequest]
	declaration value.Value
}
type Renderer struct {
	props    Props
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

// NewRenderer makes Go list callbacks available to newly selected files and
// subsequent metadata changes. Version identifies the captured Go source.
func NewRenderer(path string, p Props, c RendererConfig) (*Renderer, error) {
	if p.Ref.ID() != "" {
		if p.ID != "" && p.ID != p.Ref.ID() {
			return nil, fmt.Errorf("upload: ID and Ref disagree")
		}
		p.ID = p.Ref.ID()
	}
	if p.ID == "" || strings.ContainsAny(p.ID, " \t\r\n\x00") {
		return nil, fmt.Errorf("upload: Renderer requires a stable ID or Ref")
	}
	if c.Version == "" || len(c.Version) > 512 || strings.ContainsRune(c.Version, '\x00') {
		return nil, fmt.Errorf("upload: Renderer requires a Version of at most 512 bytes")
	}
	r := &Renderer{props: cloneProps(p), source: &rendererState{version: c.Version}}
	r.props.renderer = r.source
	declared, err := rawProps(r.props)
	if err != nil {
		return nil, err
	}
	r.source.declaration, err = encodeValue(declared)
	if err != nil {
		return nil, err
	}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, q rendererRequest) (event.Result, error) {
		if q.Version != r.source.version || q.Request == "" || len(q.Request) > 512 || strings.ContainsRune(q.Request, '\x00') {
			return event.Result{}, fmt.Errorf("upload: obsolete or invalid Renderer request")
		}
		files, listType, err := renderInput(q.Context)
		if err != nil {
			return event.Result{}, err
		}
		rawDisabled, exists, err := q.Context.Lookup("disabled")
		if err != nil {
			return event.Result{}, err
		}
		var disabled bool
		if !exists || rawDisabled.Decode(&disabled) != nil {
			return event.Result{}, fmt.Errorf("upload: Renderer context requires disabled")
		}
		itemStatus, _, err := q.Context.Lookup("itemStatus")
		if err != nil {
			return event.Result{}, err
		}
		if !itemStatus.IsUndefined() && itemStatus.Kind() != "object" {
			return event.Result{}, fmt.Errorf("upload: Renderer itemStatus requires an object")
		}
		inputs, err := readProgressInputs(q.Context)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(renderContentAction{props: r.props, request: q.Request, files: files, listType: listType, disabled: disabled, itemStatus: itemStatus, progress: inputs})}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	return r, nil
}
func (r *Renderer) Path() string                                     { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, q *http.Request) { r.endpoint.ServeHTTP(w, q) }
func (r *Renderer) Upload(children ...templ.Component) templ.Component {
	return New(r.props, children...)
}
func (r *Renderer) Dragger(height option.Value[float64], children ...templ.Component) templ.Component {
	return NewDragger(DraggerProps{Props: r.props, Height: height}, children...)
}

func renderInput(input value.Value) ([]File, ListType, error) {
	if input.Kind() != "object" {
		return nil, "", fmt.Errorf("upload: Renderer context requires an object")
	}
	list, exists, err := input.Lookup("fileList")
	if err != nil {
		return nil, "", err
	}
	if !exists || list.Kind() != "array" {
		return nil, "", fmt.Errorf("upload: Renderer context requires fileList")
	}
	length, err := list.Len()
	if err != nil {
		return nil, "", err
	}
	files := make([]File, 0, length)
	for i := 0; i < length; i++ {
		raw, exists, err := list.Lookup(i)
		if err != nil {
			return nil, "", err
		}
		if !exists {
			return nil, "", fmt.Errorf("upload: Renderer fileList cannot be sparse")
		}
		file, err := FileFromValue(raw)
		if err != nil {
			return nil, "", err
		}
		files = append(files, file)
	}
	rawType, exists, err := input.Lookup("listType")
	if err != nil {
		return nil, "", err
	}
	if !exists {
		return nil, "", fmt.Errorf("upload: Renderer context requires listType")
	}
	var listType ListType
	if err = rawType.Decode(&listType); err != nil {
		return nil, "", err
	}
	if listType != Text && listType != Picture && listType != PictureCard && listType != PictureCircle {
		return nil, "", fmt.Errorf("upload: Renderer context has invalid listType")
	}
	return files, listType, nil
}
func (s *rendererState) wire(ctx context.Context, p Props) (*protocol.UploadRendererConfig, error) {
	binding, err := control.Event(ctx, s.binding)
	if err != nil {
		return nil, err
	}
	if binding == nil {
		return nil, fmt.Errorf("upload: Renderer is missing its query binding")
	}
	callbacks, err := progressCallbacks(ctx, p)
	if err != nil {
		return nil, err
	}
	return &protocol.UploadRendererConfig{Version: s.version, Binding: *binding, Roles: contentRoles(p), Progress: callbacks}, nil
}

type renderContentAction struct {
	props      Props
	request    string
	files      []File
	listType   ListType
	disabled   bool
	itemStatus value.Value
	progress   []progressInput
}

func (a renderContentAction) JSON(ctx context.Context) (json.RawMessage, error) {
	base := map[string]any{}
	fields, err := valueFields(a.props.renderer.declaration)
	if err != nil {
		return nil, err
	}
	for name, v := range fields {
		base[name] = v
	}
	base["disabled"], base["listType"] = a.disabled, string(a.listType)
	props, err := contentSSRProps(a.props, base)
	if err != nil {
		return nil, err
	}
	propsValue, err := encodeComputed(props)
	if err != nil {
		return nil, err
	}
	filesValue, err := fileListValue(a.files)
	if err != nil {
		return nil, err
	}
	contextProps := map[string]any{"disabled": a.disabled}
	if !a.itemStatus.IsUndefined() {
		contextProps["itemStatus"] = a.itemStatus
	}
	contextValue, err := encodeComputed(contextProps)
	if err != nil {
		return nil, err
	}
	calls, err := nativeRenderCalls(ctx, a.props, propsValue, contextValue, filesValue)
	if err != nil {
		return nil, err
	}
	resolved, plans, progressCalls, err := resolveProgress(ctx, a.props, a.files, a.progress)
	if err != nil {
		return nil, err
	}
	calls = append(calls, progressCalls...)
	set, err := prepareContents(ctx, resolved, a.props.ID, a.files, a.listType, calls, a.request)
	if err != nil {
		return nil, err
	}
	for _, source := range set.sources {
		if !source.wire.Rich {
			continue
		}
		prepared, err := render.PrepareContent(ctx, source.role.PhysicalOwner, source.wire.Source, templ.ComponentFunc(source.template))
		if err != nil {
			return nil, err
		}
		source.wire.Prepared = &prepared
	}
	return event.NewCommand("upload.render", a.props.ID+"-root", map[string]any{"version": a.props.renderer.version, "request": a.request, "contents": set.records(), "progress": plans}).JSON(ctx)
}

type fileAction struct{ publicID, uid, action string }

func (a fileAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.publicID == "" || strings.ContainsAny(a.publicID, " \t\r\n\x00") {
		return nil, fmt.Errorf("upload: item action requires a stable ID")
	}
	return event.NewCommand("upload.control", a.publicID+"-root", map[string]any{"action": a.action, "uid": a.uid}).JSON(ctx)
}
