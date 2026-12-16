package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// EmptyConfig is the whole-object Empty context. Description belongs to each instance.
type EmptyConfig struct {
	semantic.Config
	Image content.Node
}

func EncodeEmpty(value *EmptyConfig) (*protocol.EmptyDefaults, error) {
	if value == nil {
		return nil, nil
	}
	image, err := contents.Encode(value.Image)
	if err != nil {
		return nil, err
	}
	return &protocol.EmptyDefaults{Semantic: *semanticstyles.Encode(&value.Config), Image: image}, nil
}
func DecodeEmpty(value *protocol.EmptyDefaults) (*EmptyConfig, error) {
	if value == nil {
		return nil, nil
	}
	image, err := contents.Decode(value.Image)
	if err != nil {
		return nil, err
	}
	return &EmptyConfig{Config: *semanticstyles.Decode(&value.Semantic), Image: image}, nil
}
