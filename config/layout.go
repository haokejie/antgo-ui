package config

import (
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
)

type LayoutConfig = configuration.LayoutConfig

func decodeLayout(value *protocol.LayoutDefaults) *LayoutConfig {
	if value == nil {
		return nil
	}
	return &LayoutConfig{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style)}
}
