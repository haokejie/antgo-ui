package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type FloatButtonConfig struct{ BackTopIcon content.Node }
type FloatButtonGroupConfig struct {
	Semantic  semantic.Config
	CloseIcon content.Node
}

func EncodeFloatButton(value *FloatButtonConfig) (*protocol.FloatButtonDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.BackTopIcon)
	return &protocol.FloatButtonDefaults{BackTopIcon: icon}, err
}
func DecodeFloatButton(value *protocol.FloatButtonDefaults) (*FloatButtonConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.BackTopIcon)
	return &FloatButtonConfig{BackTopIcon: icon}, err
}
func EncodeFloatButtonGroup(value *FloatButtonGroupConfig) (*protocol.FloatButtonGroupDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.CloseIcon)
	return &protocol.FloatButtonGroupDefaults{Semantic: *semanticstyles.Encode(&value.Semantic), CloseIcon: icon}, err
}
func DecodeFloatButtonGroup(value *protocol.FloatButtonGroupDefaults) (*FloatButtonGroupConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.CloseIcon)
	return &FloatButtonGroupConfig{Semantic: *semanticstyles.Decode(&value.Semantic), CloseIcon: icon}, err
}
