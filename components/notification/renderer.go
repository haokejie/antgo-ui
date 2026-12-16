package notification

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
)

type RenderInfo struct {
	Key  key.Value
	Data value.Value
}
type RendererConfig struct {
	Version string
	Render  func(context.Context, RenderInfo) (Args, error)
}
type rendererRequest struct {
	Version string      `json:"version"`
	Key     value.Value `json:"key"`
	Data    value.Value `json:"data"`
}
type rendererState struct {
	version string
	binding event.Binding[rendererRequest]
}
type Renderer struct {
	props    HolderProps
	source   *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

// NewRenderer 为每次 open/update 提供显式 Go HTTP 来源；首次 SSR 不执行动态工厂。
func NewRenderer(path string, props HolderProps, configuration RendererConfig) (*Renderer, error) {
	if props.Ref.ID() == "" || strings.ContainsAny(props.Ref.ID(), " \t\r\n\x00") {
		return nil, fmt.Errorf("notification: Renderer requires a stable Ref")
	}
	if props.ID != "" && props.ID != props.Ref.ID() {
		return nil, fmt.Errorf("notification: ID and Ref disagree")
	}
	if configuration.Version == "" || len(configuration.Version) > 512 || strings.ContainsRune(configuration.Version, '\x00') || configuration.Render == nil {
		return nil, fmt.Errorf("notification: Renderer requires Version and Render")
	}
	r := &Renderer{props: cloneHolder(props), source: &rendererState{version: configuration.Version}}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, q rendererRequest) (event.Result, error) {
		if q.Version != configuration.Version {
			return event.Result{}, fmt.Errorf("notification: obsolete renderer source")
		}
		k, err := requestKey(q.Key)
		if err != nil {
			return event.Result{}, err
		}
		args, err := configuration.Render(ctx, RenderInfo{Key: k, Data: q.Data})
		if err != nil {
			return event.Result{}, err
		}
		if args.Key.IsSet() && args.Key.Canonical() != k.Canonical() {
			return event.Result{}, fmt.Errorf("notification: Renderer cannot replace another key")
		}
		args.Key = k
		return event.Result{Commands: []event.Command{event.Send(preparedAction{ref: props.Ref, props: props, args: cloneArgs(args)})}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	r.endpoint = endpoint
	r.source.binding = endpoint.Binding()
	r.props.renderer = r.source
	return r, nil
}
func (r *Renderer) Path() string                                     { return r.endpoint.Path() }
func (r *Renderer) ServeHTTP(w http.ResponseWriter, q *http.Request) { r.endpoint.ServeHTTP(w, q) }
func (r *Renderer) Holder() templ.Component                          { return NewHolder(r.props) }
func (r *Renderer) Open(k key.Value, data any) event.Action {
	return renderAction{ref: r.props.Ref, version: r.source.version, key: k, data: data}
}
func (s *rendererState) wire(ctx context.Context) (map[string]any, error) {
	b, err := control.Event(ctx, s.binding)
	if err != nil {
		return nil, err
	}
	if b == nil {
		return nil, fmt.Errorf("notification: missing renderer binding")
	}
	return map[string]any{"version": s.version, "binding": b}, nil
}
func requestKey(v value.Value) (key.Value, error) {
	raw, err := v.JSON()
	if err != nil {
		return key.Value{}, err
	}
	if v.Kind() == "string" {
		var s string
		if err = json.Unmarshal(raw, &s); err != nil {
			return key.Value{}, err
		}
		return key.String(s), nil
	}
	if v.Kind() == "number" {
		n, e := v.Float64()
		if e != nil || !finite(n) || math.Abs(n) > 9007199254740991 || math.Trunc(n) != n {
			return key.Value{}, fmt.Errorf("notification: renderer key must be a safe integer or string")
		}
		return key.Int(int64(n)), nil
	}
	return key.Value{}, fmt.Errorf("notification: renderer key must be string or number")
}

type renderAction struct {
	ref     Ref
	version string
	key     key.Value
	data    any
}

func (a renderAction) JSON(ctx context.Context) (json.RawMessage, error) {
	k, err := keyWire(a.key)
	if err != nil {
		return nil, err
	}
	if k == nil {
		return nil, fmt.Errorf("notification: Renderer.Open requires a key")
	}
	raw, err := json.Marshal(a.data)
	if err != nil {
		return nil, err
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var v any
	if err = decoder.Decode(&v); err != nil {
		return nil, err
	}
	data, err := computedJSON(v)
	if err != nil {
		return nil, err
	}
	return event.NewCommand("notification.render", a.ref.ID(), map[string]any{"version": a.version, "key": k, "data": data}).JSON(ctx)
}
func computedJSON(v any) (protocol.ComputedValue, error) {
	switch q := v.(type) {
	case nil:
		return protocol.ComputedValue{Kind: "null"}, nil
	case string, bool:
		raw, _ := json.Marshal(q)
		kind := "string"
		if _, ok := q.(bool); ok {
			kind = "boolean"
		}
		return protocol.ComputedValue{Kind: kind, Scalar: raw}, nil
	case json.Number:
		n, err := q.Float64()
		if err != nil || !finite(n) {
			return protocol.ComputedValue{}, fmt.Errorf("notification: renderer data number must be finite")
		}
		return number(n), nil
	case []any:
		items := map[string]protocol.ComputedValue{}
		for i, item := range q {
			encoded, err := computedJSON(item)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			items[strconv.Itoa(i)] = encoded
		}
		return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(q), Items: items}}, nil
	case map[string]any:
		fields := map[string]protocol.ComputedValue{}
		for name, item := range q {
			encoded, err := computedJSON(item)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			fields[name] = encoded
		}
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}, nil
	}
	return protocol.ComputedValue{}, fmt.Errorf("notification: unsupported renderer data")
}

type preparedAction struct {
	ref   Ref
	props HolderProps
	args  Args
}

func (a preparedAction) JSON(ctx context.Context) (json.RawMessage, error) {
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return nil, err
	}
	defaults := settings.Notification
	if defaults == nil {
		defaults = &config.NotificationConfig{}
	}
	var wire map[string]any
	child := templ.ComponentFunc(func(owned context.Context, w io.Writer) error {
		var source templ.Component
		var err error
		wire, source, err = prepareSource(owned, a.ref.ID(), a.args, a.props, defaults)
		if err != nil {
			return err
		}
		return source.Render(owned, w)
	})
	prepared, err := render.PrepareContent(ctx, ContentOwner(a.ref.ID(), a.args.Key), a.args.Key.Canonical(), child)
	if err != nil {
		return nil, err
	}
	return event.NewCommand("notification.open", a.ref.ID(), map[string]any{"args": wire, "prepared": prepared}).JSON(ctx)
}

// ContentOwner 是真实 typed-key 内容的生命周期边界，不是 Region revision。
func ContentOwner(holder string, k key.Value) string {
	sum := sha256.Sum256([]byte(k.Canonical()))
	return holder + "-notice-" + hex.EncodeToString(sum[:12])
}
