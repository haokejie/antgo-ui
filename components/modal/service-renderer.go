package modal

import (
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"

	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"net/http"
	"strings"
)

type MethodRenderInfo struct {
	Key  key.Value
	Data value.Value
}
type MethodRendererConfig struct {
	Version string
	Render  func(context.Context, MethodRenderInfo) (MethodProps, error)
}
type methodRendererRequest struct {
	Version string      `json:"version"`
	Key     value.Value `json:"key"`
	Data    value.Value `json:"data"`
}
type methodRendererState struct {
	version string
	binding event.Binding[methodRendererRequest]
}
type MethodRenderer struct {
	props    HolderProps
	source   *methodRendererState
	endpoint *event.Endpoint[methodRendererRequest]
}

func NewMethodRenderer(path string, props HolderProps, c MethodRendererConfig) (*MethodRenderer, error) {
	if props.Ref.ID() == "" || strings.ContainsAny(props.Ref.ID(), " \t\r\n\x00") {
		return nil, fmt.Errorf("modal method: Renderer requires a stable Ref")
	}
	if props.ID != "" && props.ID != props.Ref.ID() {
		return nil, fmt.Errorf("modal method: ID and Ref disagree")
	}
	if c.Version == "" || len(c.Version) > 512 || strings.ContainsRune(c.Version, '\x00') || c.Render == nil {
		return nil, fmt.Errorf("modal method: Renderer requires Version and Render")
	}
	r := &MethodRenderer{props: cloneMethodHolder(props), source: &methodRendererState{version: c.Version}}
	endpoint, e := event.NewEndpoint(path, func(ctx context.Context, q methodRendererRequest) (event.Result, error) {
		if q.Version != c.Version {
			return event.Result{}, fmt.Errorf("modal method: obsolete Renderer")
		}
		k, e := methodRequestKey(q.Key)
		if e != nil {
			return event.Result{}, e
		}
		p, e := c.Render(ctx, MethodRenderInfo{k, q.Data})
		if e != nil {
			return event.Result{}, e
		}
		if p.Key.IsSet() && p.Key.Canonical() != k.Canonical() {
			return event.Result{}, fmt.Errorf("modal method: Renderer cannot replace another key")
		}
		p.Key = k
		return event.Result{Commands: []event.Command{event.Send(methodAction{ref: props.Ref, props: cloneMethod(p), source: "http-" + rand.Text(), scoped: true})}}, nil
	}, event.WithKind(event.Query))
	if e != nil {
		return nil, e
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	r.props.renderer = r.source
	return r, nil
}
func (r *MethodRenderer) Path() string { return r.endpoint.Path() }
func (r *MethodRenderer) ServeHTTP(w http.ResponseWriter, q *http.Request) {
	r.endpoint.ServeHTTP(w, q)
}
func (r *MethodRenderer) Holder() templ.Component { return NewHolder(r.props) }
func (r *MethodRenderer) Open(k key.Value, data any) event.Command {
	return event.Send(methodRenderAction{ref: r.props.Ref, version: r.source.version, key: k, data: data})
}
func (s *methodRendererState) wire(ctx context.Context) (map[string]any, error) {
	b, e := control.Event(ctx, s.binding)
	if e != nil {
		return nil, e
	}
	if b == nil {
		return nil, fmt.Errorf("modal method: missing Renderer binding")
	}
	return map[string]any{"version": s.version, "binding": b}, nil
}
func methodRequestKey(v value.Value) (key.Value, error) {
	if v.Kind() == "string" {
		var s string
		if e := v.Decode(&s); e != nil {
			return key.Value{}, e
		}
		return key.String(s), nil
	}
	if v.Kind() == "number" {
		n, e := v.Float64()
		if e != nil || !methodFinite(n) || math.Trunc(n) != n || math.Abs(n) > 9007199254740991 {
			return key.Value{}, fmt.Errorf("modal method: key must be safe integer or string")
		}
		return key.Int(int64(n)), nil
	}
	return key.Value{}, fmt.Errorf("modal method: key must be safe integer or string")
}

type methodRenderAction struct {
	ref     Ref
	version string
	key     key.Value
	data    any
}

func (a methodRenderAction) JSON(ctx context.Context) (json.RawMessage, error) {
	k, e := methodKeyWire(a.key)
	if e != nil || k == nil {
		return nil, fmt.Errorf("modal method: Renderer.Open needs key")
	}
	v, e := methodValue(a.data)
	if e != nil {
		return nil, e
	}
	return event.NewCommand("modal.service.render", a.ref.ID(), map[string]any{"key": k, "data": v, "version": a.version}).JSON(ctx)
}
