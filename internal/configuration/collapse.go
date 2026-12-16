package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type CollapseConfig struct {
	semantic.Config
	ExpandIcon content.Ref
}

func EncodeCollapse(value *CollapseConfig) (*protocol.CollapseDefaults, error) {
	if value == nil {
		return nil, nil
	}
	result := &protocol.CollapseDefaults{Semantic: *semanticstyles.Encode(&value.Config)}
	if value.ExpandIcon != (content.Ref{}) {
		result.ExpandIcon = &protocol.ContentRef{Name: value.ExpandIcon.Name, Registry: value.ExpandIcon.Registry}
	}
	return result, nil
}

func DecodeCollapse(value *protocol.CollapseDefaults) (*CollapseConfig, error) {
	if value == nil {
		return nil, nil
	}
	result := &CollapseConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.ExpandIcon != nil {
		result.ExpandIcon = content.Ref{Name: value.ExpandIcon.Name, Registry: value.ExpandIcon.Registry}
	}
	return result, nil
}
