package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type BreadcrumbConfig struct {
	semantic.Config
	Separator, DropdownIcon content.Node
}

func EncodeBreadcrumb(value *BreadcrumbConfig) (*protocol.BreadcrumbDefaults, error) {
	if value == nil {
		return nil, nil
	}
	separator, err := contents.Encode(value.Separator)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Encode(value.DropdownIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.BreadcrumbDefaults{Semantic: *semanticstyles.Encode(&value.Config), Separator: separator, DropdownIcon: icon}, nil
}

func DecodeBreadcrumb(value *protocol.BreadcrumbDefaults) (*BreadcrumbConfig, error) {
	if value == nil {
		return nil, nil
	}
	separator, err := contents.Decode(value.Separator)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Decode(value.DropdownIcon)
	if err != nil {
		return nil, err
	}
	return &BreadcrumbConfig{Config: *semanticstyles.Decode(&value.Semantic), Separator: separator, DropdownIcon: icon}, nil
}
