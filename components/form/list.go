package form

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgoConfig "github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

// ListProps names an array in the Form store. Form initial values initialize it.
type ListProps struct {
	Name             NamePath
	Rules            []Rule
	InitialValue     option.Value[any]
	ValidateTriggers []string
}

// ListField has a current index and a stable key. Path returns an absolute path.
type ListField struct {
	Index int
	Key   string
	Value json.RawMessage
	name  NamePath
}

func (f ListField) Path(parts ...any) NamePath {
	prefix, err := f.name.Parts()
	if err != nil {
		return NamePath{}
	}
	return listName(append(prefix, parts...))
}

// ListOperations describe structural changes, performed by the registered Go renderer.
type ListOperations struct {
	form    string
	name    NamePath
	element protocol.Codec
}

func (o ListOperations) Add(value any, index ...int) event.Command {
	raw, err := json.Marshal(value)
	if err == nil {
		err = codec.Validate(o.element, raw)
	}
	if err == nil && len(index) > 1 {
		err = fmt.Errorf("form: add accepts at most one index")
	}
	return event.Send(listAction{command: o.command("add", json.RawMessage(raw), index), err: err})
}

type listAction struct {
	command event.Command
	err     error
}

func (a listAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.err != nil {
		return nil, a.err
	}
	return a.command.JSON(ctx)
}
func (o ListOperations) Remove(index ...int) event.Command { return o.command("remove", nil, index) }
func (o ListOperations) Move(from, to int) event.Command {
	return o.command("move", nil, []int{from, to})
}
func (o ListOperations) command(kind string, value any, indexes []int) event.Command {
	if indexes == nil {
		indexes = []int{}
	}
	return event.NewCommand("form.list", o.form, struct {
		Kind    string   `json:"kind"`
		Name    NamePath `json:"name"`
		Indexes []int    `json:"indexes"`
		Value   any      `json:"value"`
	}{kind, o.name, indexes, value})
}

type listRenderKey struct{}
type listRender struct {
	region     string
	form       string
	values     json.RawMessage
	lists      []protocol.FormList
	binding    *protocol.Binding
	registered map[string]NamePath
}

// List calls content with current fields and operations. NewListRenderer supplies
// the explicit HTTP boundary needed to execute Go content again after a change.
func List(props ListProps, content func([]ListField, ListOperations) templ.Component) templ.Component {
	triggerNames := cloneTriggers(props.ValidateTriggers)
	initial, initialErr := initialJSON(props.InitialValue)
	rules := make([]protocol.FormRule, len(props.Rules))
	var ruleErr error
	for i, rule := range props.Rules {
		if !rule.Validator.IsSet() || rule.EqualTo.IsSet() || rule.Type != "" || rule.Pattern != "" || rule.Required.IsSet() || rule.Whitespace.IsSet() || rule.Min.IsSet() || rule.Max.IsSet() || rule.Len.IsSet() || rule.Enum != nil || rule.Fields != nil || rule.DefaultField != nil || rule.Transform.IsSet() {
			ruleErr = fmt.Errorf("form: List rules only support custom validators, message and warningOnly")
			break
		}
		rules[i], ruleErr = rule.wire()
		if ruleErr != nil {
			break
		}
	}
	ruleSnapshot, err := json.Marshal(rules)
	if ruleErr == nil {
		ruleErr = err
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if initialErr != nil {
			return initialErr
		}
		if ruleErr != nil {
			return ruleErr
		}
		parent, _ := ctx.Value(formKey{}).(*renderForm)
		if parent == nil || parent.dynamic == nil {
			return fmt.Errorf("form: List requires NewListRenderer context")
		}
		if content == nil {
			return fmt.Errorf("form: List content is nil")
		}
		if parent.dynamic.region != "" && !render.WithinRegion(ctx, parent.dynamic.region) {
			return fmt.Errorf("form: List must be inside its renderer field Region")
		}
		parts, err := props.Name.Parts()
		if err != nil {
			return err
		}
		path := wireListPath(parts)
		for _, list := range parent.lists {
			if sameListPath(list.Name, path) {
				return fmt.Errorf("form: duplicate List name")
			}
		}
		identity, err := parent.fieldIdentity(props.Name)
		if err != nil {
			return err
		}
		triggers, err := validationTriggers("", triggerNames, parent.triggers)
		if err != nil {
			return err
		}
		list := protocol.FormList{Id: parent.id + "-list-" + identity, Name: path, Keys: []int{}, InitialValue: initial}
		if err = parent.initialize(ctx, list.Id, props.Name, initial, true); err != nil {
			return err
		}
		root, err := codec.Data(parent.model.Codec, parent.store)
		if err != nil {
			return err
		}
		arrayCodec, value, _, err := codec.At(parent.model.Codec, root, listParts(path))
		if err != nil {
			return err
		}
		if arrayCodec.Kind != "array" || codec.IsSparse(arrayCodec) {
			return fmt.Errorf("form: List requires a continuous array")
		}
		values, _ := value.([]any) // Missing and nullable arrays render an empty list.
		for _, saved := range parent.dynamic.lists {
			if saved.Id == list.Id {
				if !sameListPath(saved.Name, path) || len(saved.Keys) != len(values) {
					return fmt.Errorf("form: List key snapshot does not match its values")
				}
				list = saved
				list.Name = path
				list.Keys = slices.Clone(saved.Keys)
				break
			}
			if sameListPath(saved.Name, path) {
				return fmt.Errorf("form: List stable identity mismatch")
			}
		}
		for len(list.Keys) < len(values) {
			list.Keys = append(list.Keys, list.Next)
			list.Next++
		}
		list.InitialValue = initial
		list.Triggers = protocol.FormTriggers{Events: triggers}
		if err = json.Unmarshal(ruleSnapshot, &list.Rules); err != nil {
			return err
		}
		for _, rule := range list.Rules {
			if err = validateRuleCodec(rule, parent.model.Codec); err != nil {
				return err
			}
			if rule.Triggers != nil {
				for _, event := range rule.Triggers.Events {
					if !slices.Contains(triggers, event) {
						return fmt.Errorf("form: rule triggers must be a subset of List triggers")
					}
				}
			}
		}
		parent.lists = append(parent.lists, list)
		fields := make([]ListField, len(values))
		for i, value := range values {
			encoded, err := json.Marshal(value)
			if err != nil {
				return err
			}
			fields[i] = ListField{Index: i, Key: list.Id + "-" + strconv.Itoa(list.Keys[i]), Value: encoded, name: listName(append(slices.Clone(parts), i))}
		}
		child := content(fields, ListOperations{form: parent.id, name: props.Name, element: *arrayCodec.Items})
		if child == nil {
			return fmt.Errorf("form: List content returned nil")
		}
		encoded, err := protocol.Marshal("FormList", list)
		if err != nil {
			return err
		}
		return listTemplate(list.Id, string(encoded), child).Render(control.WithoutField(templ.ClearChildren(ctx)), w)
	})
}

// ErrorList displays either a List's live validation messages or static errors.
type ErrorListProps struct {
	Name   NamePath
	Errors []string
}

func ErrorList(props ErrorListProps) templ.Component {
	errors := slices.Clone(props.Errors)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		parent, _ := ctx.Value(formKey{}).(*renderForm)
		if props.Name.IsSet() && props.Errors != nil {
			return fmt.Errorf("form: ErrorList Name and Errors are mutually exclusive")
		}
		target := ""
		if props.Name.IsSet() {
			if parent == nil {
				return fmt.Errorf("form: live ErrorList requires Form context")
			}
			parts, err := props.Name.Parts()
			if err != nil {
				return err
			}
			target = string(mustListJSON(wireListPath(parts)))
			parent.errorLists = append(parent.errorLists, props.Name)
		}
		prefix, err := antgoConfig.Prefix(ctx, "form", "")
		if err != nil {
			return err
		}
		if parent != nil {
			prefix = parent.prefix
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("form")
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		settings, err := antgoConfig.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		attrs := templ.Attributes{"data-antgo-theme": themeID, "dir": string(settings.Direction), "lang": strings.ReplaceAll(settings.Locale.Name(), "_", "-")}
		return errorListTemplate(prefix, target, errors, attrs).Render(templ.ClearChildren(ctx), w)
	})
}

func (r *renderForm) fieldIdentity(path NamePath) (string, error) {
	parts, err := path.Parts()
	if err != nil {
		return "", err
	}
	stable := slices.Clone(parts)
	for i, part := range parts {
		index, ok := part.(float64)
		if !ok {
			continue
		}
		prefix := wireListPath(parts[:i])
		for _, list := range r.lists {
			if sameListPath(list.Name, prefix) && int(index) < len(list.Keys) {
				stable[i] = float64(list.Keys[int(index)])
				break
			}
		}
	}
	return fieldIdentity(listName(stable))
}

func (r *renderForm) inList(path NamePath) bool {
	parts, err := path.Parts()
	if err != nil {
		return false
	}
	for _, list := range r.lists {
		if listPathPrefix(wireListPath(parts), list.Name) {
			return true
		}
	}
	return false
}

func listName(parts []any) NamePath {
	converted := slices.Clone(parts)
	for i, part := range converted {
		if number, ok := part.(float64); ok {
			converted[i] = int64(number)
		}
	}
	return Path(converted...)
}

func wireListPath(parts []any) []json.RawMessage {
	result := make([]json.RawMessage, len(parts))
	for i, part := range parts {
		result[i], _ = json.Marshal(part)
	}
	return result
}
func listParts(path []json.RawMessage) []any {
	parts := make([]any, len(path))
	for i, part := range path {
		_ = json.Unmarshal(part, &parts[i])
	}
	return parts
}
func sameListPath(a, b []json.RawMessage) bool {
	return slices.EqualFunc(a, b, func(x, y json.RawMessage) bool { return string(x) == string(y) })
}

// ListRenderer keeps immutable Form configuration. Each request carries its own
// model and key snapshot; no user values or counters live on the shared handler.
type ListRenderer[T any] struct {
	fieldRegion string
	endpoint    *event.Endpoint[listRequest[T]]
	props       Props[T]
	content     func() templ.Component
}

func NewListRenderer[T any](endpointPath, region string, props Props[T], content func() templ.Component) (*ListRenderer[T], error) {
	return newListRenderer(endpointPath, region, props, content, false)
}

// NewListFieldsRenderer updates a Region inside its Form, preserving the Form
// instance and the persistent children passed to Form. The Region is created by
// Form itself; do not wrap it in another Region with the same ID.
func NewListFieldsRenderer[T any](endpointPath, region string, props Props[T], content func() templ.Component) (*ListRenderer[T], error) {
	return newListRenderer(endpointPath, region, props, content, true)
}

func newListRenderer[T any](endpointPath, region string, props Props[T], content func() templ.Component, fieldsOnly bool) (*ListRenderer[T], error) {
	props.ValidateTriggers = cloneTriggers(props.ValidateTriggers)
	if props.Ref.id == "" || !state.Bind(props.Ref.model).IsSet() || content == nil {
		return nil, fmt.Errorf("form: List renderer requires a Ref and content")
	}
	if props.ID != "" && props.ID != props.Ref.id {
		return nil, fmt.Errorf("form: ID and Ref disagree")
	}
	r := &ListRenderer[T]{props: props, content: content}
	if fieldsOnly {
		r.fieldRegion = region
	}
	endpoint, err := event.NewEndpoint[listRequest[T]](endpointPath, func(ctx context.Context, request listRequest[T]) (event.Result, error) {
		var c protocol.Codec
		var err error
		c, err = valuesCodec[T]()
		if err != nil {
			return event.Result{}, err
		}
		op := request.Operation
		fullReset := fieldsOnly && op.Kind == "reset" && op.ResetNames == nil
		if fullReset {
			op.Value = json.RawMessage(`null`)
		}
		values, lists, err := applyListOperation(c, request.values, request.Lists, op)
		if err != nil {
			return event.Result{}, err
		}
		if fullReset {
			if err = codec.Validate(c, request.Operation.Value); err != nil {
				return event.Result{}, err
			}
			values = append(json.RawMessage{}, request.Operation.Value...)
		}
		reset := request.Operation.Kind == "reset" && request.Operation.ResetNames == nil
		registered := map[string]NamePath{}
		if !reset {
			ids := map[string]bool{}
			for _, field := range request.Registered {
				if field.ID == "" || ids[field.ID] {
					return event.Result{}, fmt.Errorf("form: invalid registered field snapshot")
				}
				ids[field.ID] = true
				if field.Reset && request.Operation.ResetNames == nil {
					return event.Result{}, fmt.Errorf("form: reset registration on non-reset operation")
				}
				if !field.Reset {
					registered[field.ID] = field.Name
				}
			}
		}
		if request.Operation.Kind == "move" && reflect.DeepEqual(lists, request.Lists) || request.Operation.Kind == "remove" && len(request.Operation.Indexes) == 0 {
			return event.Result{}, nil
		}
		commands := []event.Command{event.NewCommand[any]("form.sync", props.Ref.id, nil)}
		if fieldsOnly {
			commands[0] = event.NewCommand("form.sync", props.Ref.id, protocol.FormSync{Marker: region + "-form-sync"})
			if reset {
				commands = append(commands, event.NewCommand[any]("form.reset-state", props.Ref.id, nil))
			}
		}
		if request.Operation.ResetNames != nil {
			commands = append(commands, event.NewCommand("form.reset-state", props.Ref.id, *request.Operation.ResetNames))
		}
		if kind := request.Operation.Kind; kind == "add" || kind == "remove" || kind == "move" {
			commands = append(commands, event.NewCommand("form.change", props.Ref.id, request.Operation.Name))
		}
		fragment := event.Replace(region, r.component(values, lists, registered, false, nil))
		fragment.Reset = reset
		return event.Result{Commands: commands, Fragments: []event.Fragment{fragment}}, nil
	}, event.WithKind(event.Query), event.WithRegions(region))
	if err != nil {
		return nil, err
	}
	r.endpoint = endpoint
	return r, nil
}
func (r *ListRenderer[T]) Path() string { return r.endpoint.Path() }
func (r *ListRenderer[T]) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.endpoint.ServeHTTP(w, req)
}
func (r *ListRenderer[T]) Form(persistent ...templ.Component) templ.Component {
	return r.component(nil, nil, nil, true, slices.Clone(persistent))
}

// Refresh executes Go content again using the latest model and List keys.
func (r *ListRenderer[T]) Refresh() event.Command {
	return event.NewCommand("form.list", r.props.Ref.id, protocol.FormListOperation{Kind: "refresh", Name: wireListPath([]any{""}), Indexes: []int{}, Value: json.RawMessage(`null`)})
}
func (r *ListRenderer[T]) component(values json.RawMessage, lists []protocol.FormList, registered map[string]NamePath, initial bool, persistent []templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		raw, err := r.endpoint.Binding().JSON(ctx)
		if err != nil {
			return err
		}
		binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
		if err != nil {
			return err
		}
		if len(persistent) > 0 && r.fieldRegion == "" {
			return fmt.Errorf("form: persistent content requires NewListFieldsRenderer")
		}
		ctx = context.WithValue(ctx, listRenderKey{}, &listRender{region: r.fieldRegion, form: r.props.Ref.id, values: values, lists: lists, binding: &binding, registered: registered})
		child := r.content()
		if child == nil {
			return fmt.Errorf("form: List renderer content returned nil")
		}
		if r.fieldRegion != "" {
			if initial {
				scope, err := render.FromContext(ctx)
				if err != nil {
					return err
				}
				if err = scope.ClaimID(r.fieldRegion + "-form-sync"); err != nil {
					return err
				}
				return New(r.props, append(persistent, render.Region(r.fieldRegion, child))...).Render(ctx, w)
			}
			return Items(r.props, child).Render(ctx, w)
		}
		return New(r.props, child).Render(ctx, w)
	})
}

type listRegistration struct {
	ID    string   `json:"id"`
	Name  NamePath `json:"name"`
	Reset bool     `json:"reset,omitempty"`
}

type listRequest[T any] struct {
	values     json.RawMessage
	Lists      []protocol.FormList        `json:"lists"`
	Registered []listRegistration         `json:"registered"`
	Operation  protocol.FormListOperation `json:"operation"`
}

func (listRequest[T]) AntGoDataSchema() (json.RawMessage, error) {
	values, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	registration, err := codec.For[listRegistration]()
	if err != nil {
		return nil, err
	}
	integer := protocol.Codec{Kind: "number", Format: func() *string { v := "integer"; return &v }()}
	indexes := protocol.Codec{Kind: "array", Items: &integer}
	list := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"id": {Kind: "string"}, "name": {Kind: "path"}, "keys": indexes, "next": integer}, Required: []string{"id", "name", "keys", "next"}}
	// The operation's JSON text is checked against its target element codec before use.
	names := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"paths": {Kind: "array", Items: &protocol.Codec{Kind: "path"}}}, Required: []string{"paths"}}
	op := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"kind": {Kind: "string"}, "name": {Kind: "path"}, "indexes": indexes, "value": {Kind: "string"}, "resetNames": names, "resetLists": names}, Required: []string{"kind", "name", "indexes", "value"}}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"values": values, "lists": {Kind: "array", Items: &list}, "registered": {Kind: "array", Items: &registration}, "operation": op}, Required: []string{"values", "lists", "registered", "operation"}})
}
func (r *listRequest[T]) UnmarshalJSON(raw []byte) error {
	var wire struct {
		Values     json.RawMessage            `json:"values"`
		Lists      []protocol.FormList        `json:"lists"`
		Registered []listRegistration         `json:"registered"`
		Operation  protocol.FormListOperation `json:"operation"`
	}
	if err := json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	var text string
	if err := json.Unmarshal(wire.Operation.Value, &text); err != nil {
		return err
	}
	wire.Operation.Value = json.RawMessage(text)
	r.values = wire.Values
	r.Lists = wire.Lists
	r.Registered = wire.Registered
	r.Operation = wire.Operation
	return nil
}
