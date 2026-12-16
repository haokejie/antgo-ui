package contents

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func AsyncContent(ctx context.Context, source *content.AsyncSource) (*protocol.AsyncContent, error) {
	if source == nil {
		return nil, nil
	}
	binding, err := control.Event(ctx, source.Binding())
	if err != nil {
		return nil, err
	}
	if binding == nil {
		return nil, fmt.Errorf("content: uninitialized asynchronous source")
	}
	return &protocol.AsyncContent{Slot: source.ID(), Binding: *binding}, nil
}
