package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"strings"
)

// TokenConsumer records style-hook diagnostics, independent of Warning.Strict.
// Explicit prepared content carries metadata but consumes nothing until activation.
func TokenConsumer(ctx context.Context, component string) (bool, error) {
	if !devwarning.Enabled(ctx) {
		return false, nil
	}
	manager, err := From(ctx)
	if err != nil {
		return false, err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return false, err
	}
	record, ok := manager.records[id]
	if !ok {
		return false, fmt.Errorf("theme: unknown token consumer scope %s", id)
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return false, err
	}
	if !scope.StylesDeferred() {
		for _, message := range record.result.TokenWarnings[component] {
			devwarning.Add(ctx, "theme", "token", message, true)
		}
	}
	return true, nil
}

// TokenConsumerComment preserves transparent loaded content without an element,
// component ID or CSS child-index side effect. Only development mode emits it.
func TokenConsumerComment(ctx context.Context, w io.Writer, component string) error {
	id, err := render.ThemeID(ctx)
	if err != nil {
		return err
	}
	data, err := protocol.Marshal("ThemeTokenConsumer", protocol.ThemeTokenConsumer{Component: component, Theme: id})
	if err != nil {
		return err
	}
	_, err = io.WriteString(w, "<!--antgo-token-consumer "+strings.ReplaceAll(string(data), "-", "\\u002d")+"-->")
	return err
}
