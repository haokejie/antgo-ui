package config

import (
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
)

type FlexConfig = configuration.FlexConfig

func decodeFlex(value *protocol.FlexDefaults) *FlexConfig {
	if value == nil {
		return nil
	}
	result := &FlexConfig{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style)}
	if value.Vertical != nil {
		result.Vertical = option.Some(*value.Vertical)
	}
	return result
}
