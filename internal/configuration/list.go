package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type ListConfig struct {
	Class string
	Style semantic.Style
	// Item supplies only the actions/extra semantic defaults of List.Item.
	Item *semantic.Config
}

func EncodeList(value *ListConfig) (*protocol.ListDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.Item != nil && (value.Item.Class != "" || len(value.Item.Style) != 0 || value.Item.Resolve.IsSet()) {
		return nil, fmt.Errorf("config: List.Item supports ClassNames/Styles for actions and extra")
	}
	return &protocol.ListDefaults{Class: value.Class, Style: semanticstyles.OrderedStyle("", value.Style), Item: semanticstyles.Encode(value.Item)}, nil
}
func DecodeList(value *protocol.ListDefaults) *ListConfig {
	if value == nil {
		return nil
	}
	return &ListConfig{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style.Properties), Item: semanticstyles.Decode(value.Item)}
}
