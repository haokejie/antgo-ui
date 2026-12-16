package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type MenuConfig struct {
	semantic.Config
	ExpandIcon content.Ref
}

func EncodeMenu(value *MenuConfig) (*protocol.MenuDefaults, error) {
	if value == nil {
		return nil, nil
	}
	result := &protocol.MenuDefaults{Semantic: *semanticstyles.Encode(&value.Config)}
	if value.ExpandIcon != (content.Ref{}) {
		result.ExpandIcon = &protocol.ContentRef{Name: value.ExpandIcon.Name, Registry: value.ExpandIcon.Registry}
	}
	return result, nil
}

func DecodeMenu(value *protocol.MenuDefaults) (*MenuConfig, error) {
	if value == nil {
		return nil, nil
	}
	result := &MenuConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.ExpandIcon != nil {
		result.ExpandIcon = content.Ref{Name: value.ExpandIcon.Name, Registry: value.ExpandIcon.Registry}
	}
	return result, nil
}
