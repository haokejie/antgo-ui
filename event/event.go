// Package event provides typed local actions and explicitly registered Go HTTP endpoints.
package event

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"path"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Action is a data description, never a JavaScript function body.
type Action interface {
	JSON(context.Context) (json.RawMessage, error)
}
type Binding[E any] struct {
	descriptor *protocol.Binding
	actions    []Action
}

func Do[E any](actions ...Action) Binding[E] {
	return Binding[E]{descriptor: &protocol.Binding{Kind: "local"}, actions: slices.Clone(actions)}
}

// ParseBinding restores a validated serialized binding, including local command
// declarations. E must be the same payload type used by the original binding.
// Restored commands are data; they do not execute Go actions during decoding.
func ParseBinding[E any](raw json.RawMessage) (Binding[E], error) {
	descriptor, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		return Binding[E]{}, err
	}
	if descriptor.Kind == "local" {
		if descriptor.Path != nil || descriptor.Schema != nil || descriptor.Targets != nil || len(descriptor.Commands) == 0 {
			return Binding[E]{}, fmt.Errorf("event: malformed local binding")
		}
	} else {
		if descriptor.Path == nil || descriptor.Schema == nil || *descriptor.Schema == "" || len(descriptor.Commands) != 0 {
			return Binding[E]{}, fmt.Errorf("event: malformed endpoint binding")
		}
		if err := validateEndpointPath(*descriptor.Path); err != nil {
			return Binding[E]{}, err
		}
		if err := validateRegionTargets(descriptor.Targets); err != nil {
			return Binding[E]{}, err
		}
	}
	binding := Binding[E]{descriptor: &descriptor}
	for _, command := range descriptor.Commands {
		binding.actions = append(binding.actions, commandAction{command: command})
	}
	return binding, nil
}
func (b Binding[E]) IsSet() bool { return b.descriptor != nil }
func (b Binding[E]) JSON(ctx context.Context) (json.RawMessage, error) {
	if b.descriptor == nil {
		return nil, fmt.Errorf("event: zero binding")
	}
	descriptor := *b.descriptor
	descriptor.Commands = make([]protocol.Command, 0, len(b.actions))
	if descriptor.Kind == "local" && len(b.actions) == 0 {
		return nil, fmt.Errorf("event: local binding requires an action")
	}
	for _, action := range b.actions {
		if action == nil {
			return nil, fmt.Errorf("event: nil action")
		}
		data, err := action.JSON(ctx)
		if err != nil {
			return nil, err
		}
		command, err := protocol.Decode[protocol.Command]("Command", data)
		if err != nil {
			return nil, err
		}
		descriptor.Commands = append(descriptor.Commands, command)
	}
	return protocol.Marshal("Binding", descriptor)
}

type Command struct{ action Action }
type commandAction struct {
	command protocol.Command
	err     error
}

func (c commandAction) JSON(_ context.Context) (json.RawMessage, error) {
	if c.err != nil {
		return nil, c.err
	}
	return protocol.Marshal("Command", c.command)
}
func NewCommand[T any](kind, target string, value T) Command {
	data, err := json.Marshal(value)
	return Send(commandAction{command: protocol.Command{Type: kind, Target: target, Data: data}, err: err})
}

// Send wraps a local action for an endpoint response.
func Send(action Action) Command { return Command{action: action} }
func (c Command) JSON(ctx context.Context) (json.RawMessage, error) {
	if c.action == nil {
		return nil, fmt.Errorf("event: zero command")
	}
	return c.action.JSON(ctx)
}

type Result struct {
	Commands   []Command
	Fragments  []Fragment
	Validation *ValidationResult
}

// ValidationResult contains validation messages, with an empty slice indicating success.
// It is only returned by a validation endpoint, without commands or fragments.
type ValidationResult struct{ Errors []string }
type Kind string

const (
	Mutation   Kind = "mutation"
	Query      Kind = "query"
	Validation Kind = "validation"
)

type EndpointOption func(*endpointOptions)
type endpointOptions struct {
	kind    Kind
	targets []string
}

func WithKind(kind Kind) EndpointOption {
	return func(options *endpointOptions) { options.kind = kind }
}

type Endpoint[E any] struct {
	path, schema string
	kind         Kind
	codec        protocol.Codec
	handler      func(context.Context, E) (Result, error)
	targets      []string
}

func validateEndpointPath(endpointPath string) error {
	u, err := url.Parse(endpointPath)
	if err != nil || !strings.HasPrefix(endpointPath, "/") || strings.HasPrefix(endpointPath, "//") || path.Clean(endpointPath) != endpointPath || u.RawQuery != "" || u.Fragment != "" || strings.ContainsAny(endpointPath, "%\\ \t\r\n") {
		return fmt.Errorf("event: endpoint must be a clean same-origin absolute path")
	}
	return nil
}
func validateRegionTargets(targets []string) error {
	seen := map[string]bool{}
	for _, id := range targets {
		if id == "" || strings.ContainsAny(id, " \t\r\n\x00") || seen[id] {
			return fmt.Errorf("event: invalid or duplicate Region target %q", id)
		}
		seen[id] = true
	}
	return nil
}

func NewEndpoint[E any](endpointPath string, handler func(context.Context, E) (Result, error), options ...EndpointOption) (*Endpoint[E], error) {
	if err := validateEndpointPath(endpointPath); err != nil {
		return nil, err
	}
	if handler == nil {
		return nil, fmt.Errorf("event: nil endpoint handler")
	}
	settings := endpointOptions{kind: Mutation}
	for _, option := range options {
		if option == nil {
			return nil, fmt.Errorf("event: nil endpoint option")
		}
		option(&settings)
	}
	if settings.kind != Mutation && settings.kind != Query && settings.kind != Validation {
		return nil, fmt.Errorf("event: invalid endpoint kind")
	}
	if err := validateRegionTargets(settings.targets); err != nil {
		return nil, err
	}
	c, err := codec.For[E]()
	if err != nil {
		return nil, err
	}
	encoded, err := json.Marshal(c)
	if err != nil {
		return nil, err
	}
	hash := sha256.Sum256(encoded)
	return &Endpoint[E]{path: endpointPath, schema: hex.EncodeToString(hash[:16]), kind: settings.kind, codec: c, handler: handler, targets: slices.Clone(settings.targets)}, nil
}
func (e *Endpoint[E]) Path() string { return e.path }
func (e *Endpoint[E]) Binding() Binding[E] {
	return Binding[E]{descriptor: &protocol.Binding{Kind: string(e.kind), Path: &e.path, Schema: &e.schema, Targets: slices.Clone(e.targets)}}
}
func (e *Endpoint[E]) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != e.path {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "event: method not allowed", 405)
		return
	}
	application, err := render.ApplicationFrom(r.Context())
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "application/json" {
		http.Error(w, "event: application/json required", 415)
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<10))
	if err != nil {
		http.Error(w, "event: request exceeds limit or cannot be read", 413)
		return
	}
	envelope, err := protocol.Decode[protocol.Envelope]("Envelope", data)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	if envelope.Protocol != protocol.Version || envelope.Build != application.Build || envelope.Schema != e.schema {
		http.Error(w, "event: build, protocol or event schema mismatch", 409)
		return
	}
	if envelope.Scope == "" || envelope.Request == "" || envelope.Instance == "" || envelope.Event == "" || envelope.Sequence < 1 || envelope.Revision < 0 {
		http.Error(w, "event: invalid event identifiers", 400)
		return
	}
	if envelope.Region == "" && envelope.Revision != 0 || envelope.Region != "" && (envelope.Revision < 1 || envelope.Regions[envelope.Region] != envelope.Revision) {
		http.Error(w, "event: invalid origin Region revision", 400)
		return
	}
	for _, id := range e.targets {
		if envelope.Regions[id] < 1 {
			http.Error(w, "event: missing target Region revision", 400)
			return
		}
	}
	for id, revision := range envelope.Regions {
		if revision < 1 || revision >= 9007199254740991 || (id != envelope.Region && !slices.Contains(e.targets, id)) {
			http.Error(w, "event: invalid Region metadata", 400)
			return
		}
	}
	if err = codec.Validate(e.codec, envelope.Data); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	var value E
	if err = json.Unmarshal(envelope.Data, &value); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	scope := render.NewScope()
	scope.ID = envelope.Scope
	ctx := render.WithScope(r.Context(), scope)
	if application.Restore == nil {
		http.Error(w, "event: missing configuration runtime", 500)
		return
	}
	ctx, err = application.Restore(ctx, envelope)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	result, err := e.handler(ctx, value)
	if err != nil {
		http.Error(w, "event: handler failed: "+err.Error(), 500)
		return
	}
	if result.Validation != nil && (e.kind != Validation || len(result.Commands) != 0 || len(result.Fragments) != 0) {
		http.Error(w, "event: validation messages cannot accompany commands or fragments", 500)
		return
	}
	commands := make([]protocol.Command, 0, len(result.Commands))
	for _, command := range result.Commands {
		encoded, err := command.JSON(ctx)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		operation, err := protocol.Decode[protocol.Command]("Command", encoded)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		if operation.Type == "event.after" {
			http.Error(w, "event: After requires a local Do binding", 500)
			return
		}
		commands = append(commands, operation)
	}
	response := protocol.Response{Protocol: protocol.Version, Build: application.Build, Scope: envelope.Scope, Request: envelope.Request, Region: envelope.Region, Revision: envelope.Revision, Sequence: envelope.Sequence, Outcome: "ok", Operations: commands}
	if result.Validation != nil {
		response.Validation = &protocol.ValidationResult{Errors: append([]string{}, result.Validation.Errors...)}
	}
	response.Fragments, response.Resources, err = e.renderFragments(ctx, envelope, result.Fragments)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	encoded, err := protocol.Marshal("Response", response)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	devwarning.Publish(ctx)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(encoded)
}
