package selectbox

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

// SearchOption is a text option returned by an asynchronous search.
type SearchOption struct {
	Value    any    `json:"value"`
	Label    string `json:"label"`
	Disabled bool   `json:"disabled"`
}

type searchResults struct {
	Search  string               `json:"search"`
	Options []searchResultOption `json:"options"`
}

type searchResultOption struct {
	Text     *string  `json:"text"`
	Number   *float64 `json:"number"`
	Label    string   `json:"label"`
	Disabled bool     `json:"disabled"`
}

// OptionsSource publishes results for an instance without replacing its trigger.
// Construct a separate source for each independently rendered Select.
type OptionsSource struct {
	model    state.Ref[searchResults]
	endpoint *event.Endpoint[SearchChange]
}

func NewOptionsSource(path string, search func(context.Context, SearchChange) ([]SearchOption, error)) (*OptionsSource, error) {
	if search == nil {
		return nil, fmt.Errorf("selectbox: OptionsSource requires a search function")
	}
	sum := sha256.Sum256([]byte(path))
	source := &OptionsSource{model: state.New(fmt.Sprintf("select-results-%x", sum[:12]), searchResults{})}
	endpoint, err := event.NewEndpoint(path, func(ctx context.Context, request SearchChange) (event.Result, error) {
		options, err := search(ctx, request)
		if err != nil {
			return event.Result{}, err
		}
		values := map[string]bool{}
		normalized := make([]searchResultOption, 0, len(options))
		for _, option := range options {
			raw, err := rawValue(option.Value)
			if err != nil {
				return event.Result{}, err
			}
			if option.Value == nil || values[string(raw)] {
				return event.Result{}, fmt.Errorf("selectbox: remote options require unique string or number values")
			}
			values[string(raw)] = true
			item := searchResultOption{Label: option.Label, Disabled: option.Disabled}
			if raw[0] == '"' {
				err = json.Unmarshal(raw, &item.Text)
			} else {
				err = json.Unmarshal(raw, &item.Number)
			}
			if err != nil {
				return event.Result{}, err
			}
			normalized = append(normalized, item)
		}
		result := searchResults{Search: request.Search, Options: normalized}
		return event.Result{Commands: []event.Command{event.Send(state.Set(source.model, result))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	source.endpoint = endpoint
	return source, nil
}

func (s *OptionsSource) Path() string { return s.endpoint.Path() }
func (s *OptionsSource) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.endpoint.ServeHTTP(w, r)
}

func (s *OptionsSource) wire(ctx context.Context) (*protocol.SelectOptionsSource, error) {
	if s == nil {
		return nil, nil
	}
	if s.endpoint == nil {
		return nil, fmt.Errorf("selectbox: uninitialized OptionsSource")
	}
	model, _, err := state.Bind(s.model).Resolve(ctx)
	if err != nil {
		return nil, err
	}
	binding, err := control.Event(ctx, s.endpoint.Binding())
	if err != nil {
		return nil, err
	}
	return &protocol.SelectOptionsSource{Model: model, Binding: *binding}, nil
}
