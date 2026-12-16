package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
)

func EncodeButton(value *ButtonConfig) (*protocol.ButtonDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.LoadingIcon.Kind() == "builtin" {
		return nil, fmt.Errorf("config: Button loadingIcon does not support builtin content")
	}
	if value.AutoInsertSpace.IsNull() {
		return nil, fmt.Errorf("config: Button autoInsertSpace cannot be null")
	}
	icon, err := contents.Encode(value.LoadingIcon)
	if err != nil {
		return nil, err
	}
	result := &protocol.ButtonDefaults{Semantic: *semanticstyles.Encode(ButtonSemantic(value)), Color: value.Color, Variant: string(value.Variant), Shape: string(value.Shape), LoadingIcon: icon}
	if v, ok := value.AutoInsertSpace.Get(); ok {
		result.AutoInsertSpace = &v
	}
	return result, nil
}
