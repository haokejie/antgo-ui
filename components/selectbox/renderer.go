package selectbox

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

// RendererConfig declares explicit Go callbacks. They run during SSR or a
// registered HTTP request, never synchronously inside browser interaction.
// Version identifies this immutable Options source; replace the Select Region
// with a new version when the host changes that source.
type RendererConfig struct {
	Version           string
	Option            func(context.Context, OptionRenderInfo) (content.Node, error)
	Label             func(context.Context, LabelRenderInfo) (content.Node, error)
	Tag               func(context.Context, TagRenderInfo) (content.Node, error)
	Popup             func(context.Context, PopupRenderInfo) (content.Node, error)
	MaxTagPlaceholder func(context.Context, RestRenderInfo) (content.Node, error)
}

type OptionRenderInfo struct {
	Value, Key, Title, Option value.Value
	Index                     int
	Disabled                  bool
	// GroupOption identifies a leaf under a native top-level option group.
	GroupOption  bool
	DefaultLabel content.Node
}

type LabelRenderInfo struct {
	Value, Key, Title, Option value.Value
	Disabled, Closable        bool
	DefaultLabel              content.Node
}

type TagRenderInfo struct {
	LabelRenderInfo
	Index    option.Value[int]
	Label    RenderLabel
	OnClose  event.Action
	IsMaxTag bool
}

// RenderLabel keeps the exact native label and its trusted renderable content.
// Kind follows content.Node's categories (undefined is "", arrays/elements are
// "view"); Value reports the precise JavaScript scalar/array kind instead.
// A Go element has no serialized JavaScript value and Value returns an error.
// Use Content to return or embed the label without decoding UTF-16 into Go runes.
type RenderLabel struct {
	node  content.Node
	owner string
}

// RestRenderInfo has no invented value, index or close action.
type RestRenderInfo struct {
	Omitted      []LabelRenderInfo
	DefaultLabel content.Node
	Disabled     bool
	IsMaxTag     bool
}

type PopupRenderInfo struct {
	Search string
	origin *popupOrigin
}

// Origin returns a placeholder for the existing menu, not a clone of that menu.
// A Popup callback may omit it, including by returning null. Rendering it more
// than once is an error because one live menu has only one owner.
func (i PopupRenderInfo) Origin() templ.Component { return i.origin.component() }

type Renderer[T any] struct {
	props    Props[T]
	state    *rendererState
	endpoint *event.Endpoint[rendererRequest]
}

type rendererState struct {
	ref       Ref
	config    RendererConfig
	fields    protocol.SelectFieldNames
	data      optionData
	banks     map[string]string
	binding   event.Binding[rendererRequest]
	labelProp string
	maxText   option.Value[float64]
	rest      content.Node
	multiple  bool
	mode      Mode
	byPath    map[string]rendererSource
	byValue   map[string]rendererSource
}

func NewRenderer[T any](path string, props Props[T], config RendererConfig) (*Renderer[T], error) {
	if props.Ref.ID() == "" || strings.ContainsAny(props.Ref.ID(), " \t\r\n\x00") {
		return nil, fmt.Errorf("selectbox: renderer requires a stable nonempty Ref")
	}
	if props.ID != "" && props.ID != props.Ref.ID() {
		return nil, fmt.Errorf("selectbox: ID and renderer Ref disagree")
	}
	if config.Version == "" || len(config.Version) > 512 || strings.ContainsRune(config.Version, '\x00') {
		return nil, fmt.Errorf("selectbox: renderer requires a nonempty source version of at most 512 bytes")
	}
	if props.PrepareContent {
		return nil, fmt.Errorf("selectbox: renderer and finite PrepareContent are separate strategies")
	}
	props = cloneSelectProps(props)
	fields, err := props.FieldNames.resolved()
	if err != nil {
		return nil, err
	}
	data, err := prepareOptions(props.Ref.RootID(), props.Options, fields)
	if err != nil {
		return nil, err
	}
	s := &rendererState{ref: props.Ref, config: config, fields: fields, data: data, labelProp: props.OptionLabelProp, maxText: props.MaxTagTextLength, rest: props.MaxTagPlaceholder, multiple: props.Mode != Single, mode: props.Mode, banks: map[string]string{}}
	for _, role := range []string{"window", "selection", "popup"} {
		s.banks[role] = props.Ref.RootID() + "-render-" + role
	}
	if err = s.indexSources(); err != nil {
		return nil, err
	}
	r := &Renderer[T]{state: s}
	r.endpoint, err = event.NewEndpoint(path, func(ctx context.Context, request rendererRequest) (event.Result, error) {
		if err := ctx.Err(); err != nil {
			return event.Result{}, err
		}
		if err := s.validateRequest(request); err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(s.banks[request.Role], s.frame(request, false))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(s.banks["window"], s.banks["selection"], s.banks["popup"]))
	if err != nil {
		return nil, err
	}
	s.binding = r.endpoint.Binding()
	props.renderer = s
	r.props = props
	return r, nil
}

func (r *Renderer[T]) Select() templ.Component { return New(r.props) }
func (r *Renderer[T]) Path() string            { return r.endpoint.Path() }
func (r *Renderer[T]) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	r.endpoint.ServeHTTP(w, request)
}

// Refresh requests the current actual renderer roles through the existing
// Select endpoint channel. It does not replace or resnapshot Options.
func (r *Renderer[T]) Refresh() event.Action { return r.state.ref.refresh() }

func (s *rendererState) wire(ctx context.Context) (*protocol.SelectRendererConfig, error) {
	binding, err := control.Event(ctx, s.binding)
	if err != nil {
		return nil, err
	}
	return &protocol.SelectRendererConfig{Version: s.config.Version, Binding: *binding, Banks: s.banks, Option: s.config.Option != nil, Label: s.config.Label != nil, Tag: s.config.Tag != nil, Popup: s.config.Popup != nil, Rest: s.config.MaxTagPlaceholder != nil}, nil
}
