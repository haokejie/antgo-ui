package configuration

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"

	"github.com/a-h/templ"
)

type DrawerMaskConfig struct {
	Enabled, Blur, Closable option.Value[bool]
}
type DrawerClosableConfig struct {
	Disabled  option.Value[bool]
	Placement string
	CloseIcon content.Node
	Attrs     templ.Attributes
}
type DrawerFocusableConfig struct {
	Trap, FocusTriggerAfterClose option.Value[bool]
}
type DrawerConfig struct {
	semantic.Config
	Mask, Closable any
	CloseIcon      content.Node
	Focusable      *DrawerFocusableConfig
}

func drawerBool(value option.Value[bool]) (*bool, error) {
	if value.IsNull() {
		return nil, fmt.Errorf("drawer: boolean option cannot be null")
	}
	if v, ok := value.Get(); ok {
		return &v, nil
	}
	return nil, nil
}

func EncodeDrawerMask(raw any) (*protocol.DrawerMaskDefaults, error) {
	if raw == nil {
		return nil, nil
	}
	var config DrawerMaskConfig
	switch value := raw.(type) {
	case bool:
		return &protocol.DrawerMaskDefaults{Boolean: &value}, nil
	case DrawerMaskConfig:
		config = value
	case *DrawerMaskConfig:
		if value == nil {
			return nil, nil
		}
		config = *value
	default:
		return nil, fmt.Errorf("drawer: Mask requires bool or MaskConfig")
	}
	enabled, err := drawerBool(config.Enabled)
	if err != nil {
		return nil, err
	}
	blur, err := drawerBool(config.Blur)
	if err != nil {
		return nil, err
	}
	closable, err := drawerBool(config.Closable)
	if err != nil {
		return nil, err
	}
	return &protocol.DrawerMaskDefaults{Enabled: enabled, Blur: blur, Closable: closable}, nil
}

func DecodeDrawerMask(value *protocol.DrawerMaskDefaults) any {
	if value == nil {
		return nil
	}
	if value.Boolean != nil {
		return *value.Boolean
	}
	config := DrawerMaskConfig{}
	if value.Enabled != nil {
		config.Enabled = option.Some(*value.Enabled)
	}
	if value.Blur != nil {
		config.Blur = option.Some(*value.Blur)
	}
	if value.Closable != nil {
		config.Closable = option.Some(*value.Closable)
	}
	return config
}

func EncodeDrawerClosable(raw any) (*protocol.DrawerClosableDefaults, error) {
	if raw == nil {
		return nil, nil
	}
	var config DrawerClosableConfig
	switch value := raw.(type) {
	case bool:
		return &protocol.DrawerClosableDefaults{Boolean: &value, Attrs: map[string]json.RawMessage{}}, nil
	case DrawerClosableConfig:
		config = value
	case *DrawerClosableConfig:
		if value == nil {
			return nil, nil
		}
		config = *value
	default:
		return nil, fmt.Errorf("drawer: Closable requires bool or ClosableConfig")
	}
	if config.Placement != "" && config.Placement != "start" && config.Placement != "end" {
		return nil, fmt.Errorf("drawer: invalid close placement")
	}
	disabled, err := drawerBool(config.Disabled)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Encode(config.CloseIcon)
	if err != nil {
		return nil, err
	}
	attrs, err := render.NativeAttributes(config.Attrs)
	if err != nil {
		return nil, err
	}
	if err = render.Attributes(attrs); err != nil {
		return nil, err
	}
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	encoded, err := json.Marshal(attrs)
	if err != nil {
		return nil, err
	}
	wire := map[string]json.RawMessage{}
	if err = json.Unmarshal(encoded, &wire); err != nil {
		return nil, err
	}
	return &protocol.DrawerClosableDefaults{Disabled: disabled, Placement: config.Placement, CloseIcon: icon, Attrs: wire}, nil
}

func DecodeDrawerClosable(value *protocol.DrawerClosableDefaults) (any, error) {
	if value == nil {
		return nil, nil
	}
	if value.Boolean != nil {
		return *value.Boolean, nil
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	attrs := templ.Attributes{}
	for key, value := range value.Attrs {
		var decoded any
		if err := json.Unmarshal(value, &decoded); err != nil {
			return nil, fmt.Errorf("drawer: invalid close attribute %s: %w", key, err)
		}
		attrs[key] = decoded
	}
	config := DrawerClosableConfig{Placement: value.Placement, CloseIcon: icon, Attrs: maps.Clone(attrs)}
	if value.Disabled != nil {
		config.Disabled = option.Some(*value.Disabled)
	}
	return config, nil
}

func EncodeDrawer(value *DrawerConfig) (*protocol.DrawerDefaults, error) {
	if value == nil {
		return nil, nil
	}
	mask, err := EncodeDrawerMask(value.Mask)
	if err != nil {
		return nil, err
	}
	closable, err := EncodeDrawerClosable(value.Closable)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Encode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	result := &protocol.DrawerDefaults{Semantic: *semanticstyles.Encode(&value.Config), Mask: mask, Closable: closable, CloseIcon: icon}
	if value.Focusable != nil {
		trap, err := drawerBool(value.Focusable.Trap)
		if err != nil {
			return nil, err
		}
		restore, err := drawerBool(value.Focusable.FocusTriggerAfterClose)
		if err != nil {
			return nil, err
		}
		result.Focusable = &protocol.DrawerFocusableDefaults{Trap: trap, FocusTriggerAfterClose: restore}
	}
	return result, nil
}

func DecodeDrawer(value *protocol.DrawerDefaults) (*DrawerConfig, error) {
	if value == nil {
		return nil, nil
	}
	closable, err := DecodeDrawerClosable(value.Closable)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	result := &DrawerConfig{Config: *semanticstyles.Decode(&value.Semantic), Mask: DecodeDrawerMask(value.Mask), Closable: closable, CloseIcon: icon}
	if value.Focusable != nil {
		result.Focusable = &DrawerFocusableConfig{}
		if value.Focusable.Trap != nil {
			result.Focusable.Trap = option.Some(*value.Focusable.Trap)
		}
		if value.Focusable.FocusTriggerAfterClose != nil {
			result.Focusable.FocusTriggerAfterClose = option.Some(*value.Focusable.FocusTriggerAfterClose)
		}
	}
	return result, nil
}

func validateDrawer(value *protocol.DrawerDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, "root", "mask", "header", "title", "extra", "section", "body", "footer", "wrapper", "dragger", "close", "content"); err != nil {
		return err
	}
	if mask := value.Mask; mask != nil && mask.Boolean != nil && (mask.Enabled != nil || mask.Blur != nil || mask.Closable != nil) {
		return fmt.Errorf("drawer: mask boolean and object are exclusive")
	}
	if close := value.Closable; close != nil {
		if close.Boolean != nil && (close.Disabled != nil || close.Placement != "" || close.CloseIcon != nil || len(close.Attrs) != 0) {
			return fmt.Errorf("drawer: closable boolean and object are exclusive")
		}
		if close.Placement != "" && close.Placement != "start" && close.Placement != "end" {
			return fmt.Errorf("drawer: invalid close placement")
		}
		attrs := templ.Attributes{}
		for key, value := range close.Attrs {
			var decoded any
			if err := json.Unmarshal(value, &decoded); err != nil {
				return fmt.Errorf("drawer: invalid close attribute %s: %w", key, err)
			}
			attrs[key] = decoded
		}
		if _, err := render.NativeAttributes(attrs); err != nil {
			return err
		}
		if err := render.Attributes(attrs); err != nil {
			return err
		}
	}
	_, err := DecodeDrawer(value)
	return err
}
