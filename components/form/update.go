package form

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/state"
)

// UpdateInfo is a per-render snapshot of the entire store, including preserved
// fields. On the first render Previous and Current start with the same values.
type UpdateInfo[T any] struct {
	Form              Ref[T]
	Previous, Current T
	Initial           bool
	previous, current json.RawMessage
}

func (s UpdateInfo[T]) Field(path NamePath) (json.RawMessage, bool, error) {
	return submittedField(s.Current, s.current, path, false)
}
func (s UpdateInfo[T]) PreviousField(path NamePath) (json.RawMessage, bool, error) {
	return submittedField(s.Previous, s.previous, path, false)
}

// UpdateProps describes a render-function Item without a Name. Set Dependencies
// to select paths on the client, or ShouldUpdate to compare snapshots in Go.
// With neither set, all changes to the store trigger a render.
type UpdateProps[T any] struct {
	ItemProps
	ShouldUpdate func(previous, current T) bool
	Render       func(UpdateInfo[T]) templ.Component
}

type updateRequest[T any] struct {
	Previous   json.RawMessage    `json:"previous"`
	Current    json.RawMessage    `json:"current"`
	Registered []listRegistration `json:"registered"`
}

func (updateRequest[T]) AntGoDataSchema() (json.RawMessage, error) {
	values, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	registration, err := codec.For[listRegistration]()
	if err != nil {
		return nil, err
	}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{
		"previous": values, "current": values, "registered": {Kind: "array", Items: &registration},
	}, Required: []string{"previous", "current", "registered"}})
}

type updateKey struct{}
type updateSnapshot struct {
	form       string
	current    json.RawMessage
	registered map[string]NamePath
}

// UpdateRenderer is the query endpoint for a single Item. Register it with
// App.EventHandler and insert Item() inside the Form using the same Ref.
type UpdateRenderer[T any] struct {
	endpoint     *event.Endpoint[updateRequest[T]]
	region       string
	props        Props[T]
	item         UpdateProps[T]
	dependencies [][]json.RawMessage
}

func NewUpdateRenderer[T any](path, region string, props Props[T], item UpdateProps[T]) (*UpdateRenderer[T], error) {
	if props.Ref.id == "" || !state.Bind(props.Ref.model).IsSet() || props.ID != "" && props.ID != props.Ref.id || props.InitialValues.IsSet() {
		return nil, fmt.Errorf("form: update renderer requires the owning Form Ref")
	}
	if region == "" || item.Name.IsSet() || item.Render == nil {
		return nil, fmt.Errorf("form: update renderer requires a Region and an unnamed render-function Item")
	}
	if len(item.Dependencies) > 0 && item.ShouldUpdate != nil {
		return nil, fmt.Errorf("form: choose either Dependencies or ShouldUpdate")
	}
	shape, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	item.Dependencies = slices.Clone(item.Dependencies)
	item.LabelCol, item.WrapperCol = cloneCol(item.LabelCol), cloneCol(item.WrapperCol)
	item.Tooltip = cloneItemTooltip(item.Tooltip)
	if item.ID == "" {
		item.ID = region + "-item"
	}
	r := &UpdateRenderer[T]{region: region, props: cloneFormLayout(props), item: item, dependencies: [][]json.RawMessage{}}
	for _, dep := range item.Dependencies {
		parts, err := dep.Parts()
		if err != nil || len(parts) == 0 {
			return nil, fmt.Errorf("form: invalid update dependency")
		}
		if _, _, _, err = codec.At(shape, nil, parts); err != nil {
			return nil, err
		}
		r.dependencies = append(r.dependencies, wireListPath(parts))
	}
	r.endpoint, err = event.NewEndpoint(path, r.change, event.WithKind(event.Query), event.WithRegions(region))
	if err != nil {
		return nil, err
	}
	return r, nil
}

func (r *UpdateRenderer[T]) Path() string { return r.endpoint.Path() }
func (r *UpdateRenderer[T]) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}

func (r *UpdateRenderer[T]) info(previous, current json.RawMessage, initial bool) (UpdateInfo[T], error) {
	info := UpdateInfo[T]{Form: r.props.Ref, Initial: initial, previous: previous, current: current}
	if err := json.Unmarshal(previous, &info.Previous); err != nil {
		return info, err
	}
	return info, json.Unmarshal(current, &info.Current)
}

func (r *UpdateRenderer[T]) content(info UpdateInfo[T]) templ.Component {
	// Resolve Render inside the actual Region render context, after the
	// response and inherited configuration have been validated.
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		child := r.item.Render(info)
		if child == nil {
			return fmt.Errorf("form: update renderer returned nil; use templ.NopComponent for empty content")
		}
		return Item(r.item.ItemProps, child).Render(ctx, w)
	})
}

func (r *UpdateRenderer[T]) change(_ context.Context, request updateRequest[T]) (event.Result, error) {
	info, err := r.info(request.Previous, request.Current, false)
	if err != nil {
		return event.Result{}, err
	}
	if r.item.ShouldUpdate != nil && !r.item.ShouldUpdate(info.Previous, info.Current) {
		return event.Result{}, nil
	}
	snapshot := &updateSnapshot{form: r.props.Ref.id, current: request.Current, registered: map[string]NamePath{}}
	for _, field := range request.Registered {
		if _, seen := snapshot.registered[field.ID]; field.ID == "" || seen || field.Reset {
			return event.Result{}, fmt.Errorf("form: invalid update registration")
		}
		snapshot.registered[field.ID] = field.Name
	}
	child := Items(r.props, r.content(info))
	fragment := event.Replace(r.region, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return child.Render(context.WithValue(ctx, updateKey{}, snapshot), w)
	}))
	return event.Result{Fragments: []event.Fragment{fragment}}, nil
}

func (r *UpdateRenderer[T]) Item() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		parent, _ := ctx.Value(formKey{}).(*renderForm)
		if parent == nil || parent.id != r.props.Ref.id {
			return fmt.Errorf("form: update Item requires the owning Form")
		}
		name, err := r.props.Ref.source(ctx)
		if err != nil {
			return err
		}
		if parent.model.Name != name {
			return fmt.Errorf("form: update store mismatch")
		}
		binding, err := control.Event(ctx, r.endpoint.Binding())
		if err != nil {
			return err
		}
		data, err := protocol.Marshal("FormUpdate", protocol.FormUpdate{Region: r.region, Dependencies: r.dependencies, Initial: parent.store, Binding: *binding})
		if err != nil {
			return err
		}
		info, err := r.info(parent.store, parent.store, true)
		if err != nil {
			return err
		}
		return updateTemplate(string(data), render.Region(r.region, r.content(info))).Render(templ.ClearChildren(ctx), w)
	})
}
