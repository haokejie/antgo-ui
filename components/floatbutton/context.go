package floatbutton

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

type groupFrame = protocol.FloatGroupContext

func withGroup(ctx context.Context, frame *groupFrame) context.Context {
	return floatcontext.With(ctx, frame)
}
func currentGroup(ctx context.Context) *groupFrame { return floatcontext.Current(ctx) }

func partStyle(styles []protocol.SemanticStyle, part string) protocol.SemanticStyle {
	for _, style := range styles {
		if style.Part == part {
			return style
		}
	}
	return protocol.SemanticStyle{Part: part, Properties: map[string]string{}}
}

func childFrame(shape Shape, individual bool, state protocol.SemanticState, trigger bool) *groupFrame {
	name := "item"
	if trigger {
		name = "trigger"
	}
	frame := &groupFrame{Shape: string(shape), Individual: individual, ClassNames: semantic.ClassNames{}}
	for _, part := range []string{"root", "icon", "content"} {
		source := name
		if part == "icon" {
			source += "Icon"
		}
		if part == "content" {
			source += "Content"
		}
		frame.ClassNames[part] = state.ClassNames[source]
		style := partStyle(state.Styles, source)
		style.Part = part
		frame.Styles = append(frame.Styles, style)
	}
	return frame
}
