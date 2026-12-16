// Package treefamily connects composite controls to the existing Tree controller.
package treefamily

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Frame 把组合组件的原 Tree props 交给同一个 Tree controller。
// 空 Kind 保留 TreeSelect 来源，table-filter 直接使用 Table 的原有限计划。
type Frame struct {
	Kind          string
	Initial       json.RawMessage
	Source        *protocol.TreeSelectConfig
	State         json.RawMessage
	SemanticOwner string
	SemanticState string
}

type contextKey struct{}

func With(ctx context.Context, frame Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, frame)
}

func Consume(ctx context.Context) (context.Context, *Frame, error) {
	frame, ok := ctx.Value(contextKey{}).(Frame)
	if !ok {
		return ctx, nil, nil
	}
	if len(frame.Initial) == 0 || frame.SemanticOwner == "" || frame.SemanticState == "" {
		return ctx, nil, fmt.Errorf("tree: invalid private parent frame")
	}
	switch frame.Kind {
	case "":
		if frame.Source == nil || len(frame.State) == 0 {
			return ctx, nil, fmt.Errorf("tree: legacy parent requires its TreeSelect source and state")
		}
	case "table-filter":
		if frame.Source != nil || len(frame.State) != 0 {
			return ctx, nil, fmt.Errorf("tree: Table parent cannot declare a TreeSelect source or state")
		}
	default:
		return ctx, nil, fmt.Errorf("tree: unknown private parent kind")
	}
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil)), &frame, nil
}
