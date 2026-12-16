package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func Flex(vertical option.Value[bool], class string, style semantic.Style) (*protocol.FlexDefaults, error) {
	if vertical.IsNull() {
		return nil, fmt.Errorf("config: flex.vertical cannot be null")
	}
	result := &protocol.FlexDefaults{Class: class, Style: semanticstyles.MergeStyle(style)}
	if value, ok := vertical.Get(); ok {
		result.Vertical = &value
	}
	return result, nil
}
