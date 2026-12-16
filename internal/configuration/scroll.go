package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
)

// ScrollOptions describes serializable scrolling and focus preferences.
type ScrollOptions struct {
	Behavior, Block, Inline, ScrollMode string
	Boundary                            string
	Focus, SkipOverflowHiddenElements   bool
}

func (s ScrollOptions) Wire() (protocol.FormScrollOptions, error) {
	out := protocol.FormScrollOptions{Behavior: "auto", Block: "nearest", Inline: "nearest", ScrollMode: "if-needed", Focus: s.Focus, Boundary: s.Boundary, SkipOverflowHiddenElements: s.SkipOverflowHiddenElements}
	for _, part := range []struct {
		value  string
		target *string
	}{{s.Behavior, &out.Behavior}, {s.Block, &out.Block}, {s.Inline, &out.Inline}, {s.ScrollMode, &out.ScrollMode}} {
		if part.value != "" {
			*part.target = part.value
		}
	}
	_, err := protocol.Marshal("FormScrollOptions", out)
	return out, err
}

func Scroll(enabled option.Value[bool], options ScrollOptions) (*protocol.FormScroll, error) {
	if enabled.IsNull() {
		return nil, fmt.Errorf("form: ScrollToFirstError cannot be null")
	}
	value, set := enabled.Get()
	if !set && options != (ScrollOptions{}) {
		return nil, fmt.Errorf("form: ScrollOptions requires ScrollToFirstError")
	}
	wire, err := options.Wire()
	if err != nil {
		return nil, err
	}
	if !set {
		return nil, nil
	}
	return &protocol.FormScroll{Enabled: value, Options: wire}, nil
}
