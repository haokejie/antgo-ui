// Package devwarning buffers diagnostics in the current render, independently of App and other requests.
package devwarning

import (
	"context"
	"fmt"
	"log"
	"maps"
	"slices"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Message contains either one strict diagnostic or the complete deprecated aggregate.
// Level is "error" for strict diagnostics and "warn" for the aggregate.
// Deprecated is an independent snapshot; handlers may retain or modify it.
type Message struct {
	Level      string
	Component  string
	Message    string
	Deprecated map[string][]string
}
type contextKey struct{}
type collector struct {
	pending []protocol.DevWarning
	handler func(Message)
}

func WithContext(ctx context.Context, enabled bool, handler func(Message)) context.Context {
	var value *collector
	if enabled {
		value = &collector{handler: handler}
	}
	return context.WithValue(ctx, contextKey{}, value)
}
func Enabled(ctx context.Context) bool {
	value, _ := ctx.Value(contextKey{}).(*collector)
	return value != nil
}
func Add(ctx context.Context, component, kind, message string, strict bool) []protocol.DevWarning {
	value, _ := ctx.Value(contextKey{}).(*collector)
	if value == nil {
		return nil
	}
	warning := protocol.DevWarning{Component: component, Kind: kind, Message: message, Strict: strict}
	// A finite prepared branch carries its descriptor to its first browser mount.
	// Standalone collectors without a render Scope still publish normally.
	if scope, err := render.FromContext(ctx); err != nil || !scope.StylesDeferred() {
		value.pending = append(value.pending, warning)
	}
	return []protocol.DevWarning{warning}
}

// Publish is called only after Go has successfully prepared the complete page or response.
// Its lifetime is one request, never a process-wide or application-wide mutable warning list.
func Publish(ctx context.Context) {
	value, _ := ctx.Value(contextKey{}).(*collector)
	if value == nil {
		return
	}
	messages := []Message{}
	seen := map[string]bool{}
	aggregate := map[string][]string{}
	aggregateIndex := -1
	for _, warning := range value.pending {
		if !warning.Strict && warning.Kind == "deprecated" {
			if aggregateIndex < 0 {
				aggregateIndex = len(messages)
				messages = append(messages, Message{Level: "warn", Message: "[antgo] There exists deprecated usage in your code:"})
			}
			if !slices.Contains(aggregate[warning.Component], warning.Message) {
				aggregate[warning.Component] = append(aggregate[warning.Component], warning.Message)
			}
			continue
		}
		message := fmt.Sprintf("[antgo: %s] %s", warning.Component, warning.Message)
		if !seen[message] {
			seen[message] = true
			messages = append(messages, Message{Level: "error", Component: warning.Component, Message: message})
		}
	}
	if aggregateIndex >= 0 {
		messages[aggregateIndex].Deprecated = maps.Clone(aggregate)
	}
	value.pending = nil
	for _, message := range messages {
		if value.handler != nil {
			value.handler(message)
		} else if message.Deprecated != nil {
			log.Printf("%s %v", message.Message, message.Deprecated)
		} else {
			log.Print(message.Message)
		}
	}
}
