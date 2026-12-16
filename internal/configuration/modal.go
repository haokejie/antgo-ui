package configuration

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"strings"

	"github.com/a-h/templ"
)

// Modal与Drawer使用相同的原生mask与focusable对象。
type ModalMaskConfig = DrawerMaskConfig
type ModalFocusableConfig = DrawerFocusableConfig

type ModalClosableConfig struct {
	Disabled  option.Value[bool]
	CloseIcon content.Node
	Attrs     templ.Attributes
	// 固定上游仅消费局部Modal Props中的回调，Provider忽略这两项。
	OnClose, AfterClose event.Binding[struct{}]
}
type ModalConfig struct {
	InfoIcon, SuccessIcon, ErrorIcon, WarningIcon content.Node
	semantic.Config
	Centered       option.Value[bool]
	Mask, Closable any
	CloseIcon      content.Node
	Focusable      *ModalFocusableConfig
}

func modalBool(value option.Value[bool]) (*bool, error) {
	if value.IsNull() {
		return nil, fmt.Errorf("modal: boolean option cannot be null")
	}
	if v, ok := value.Get(); ok {
		return &v, nil
	}
	return nil, nil
}

func EncodeModalMask(raw any) (*protocol.DrawerMaskDefaults, error) {
	return EncodeDrawerMask(raw)
}

func DecodeModalMask(value *protocol.DrawerMaskDefaults) any {
	return DecodeDrawerMask(value)
}

func EncodeModalClosable(raw any) (*protocol.ModalClosableDefaults, error) {
	if raw == nil {
		return nil, nil
	}
	var config ModalClosableConfig
	switch value := raw.(type) {
	case bool:
		return &protocol.ModalClosableDefaults{Boolean: &value, Attrs: map[string]json.RawMessage{}}, nil
	case ModalClosableConfig:
		config = value
	case *ModalClosableConfig:
		if value == nil {
			return nil, nil
		}
		config = *value
	default:
		return nil, fmt.Errorf("modal: Closable requires bool or ClosableConfig")
	}
	disabled, err := modalBool(config.Disabled)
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
	if err = modalCloseAttrs(attrs); err != nil {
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
	return &protocol.ModalClosableDefaults{Disabled: disabled, CloseIcon: icon, Attrs: wire}, nil
}

func modalCloseAttrs(attrs templ.Attributes) error {
	for key := range attrs {
		if !strings.HasPrefix(key, "aria-") && !strings.HasPrefix(key, "data-") {
			return fmt.Errorf("modal: close attrs require aria/data attributes")
		}
	}
	return render.Attributes(attrs)
}

func DecodeModalClosable(value *protocol.ModalClosableDefaults) (any, error) {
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
			return nil, fmt.Errorf("modal: invalid close attribute %s: %w", key, err)
		}
		attrs[key] = decoded
	}
	config := ModalClosableConfig{CloseIcon: icon, Attrs: maps.Clone(attrs)}
	if value.Disabled != nil {
		config.Disabled = option.Some(*value.Disabled)
	}
	return config, nil
}

func EncodeModal(value *ModalConfig) (*protocol.ModalDefaults, error) {
	if value == nil {
		return nil, nil
	}
	mask, err := EncodeModalMask(value.Mask)
	if err != nil {
		return nil, err
	}
	closable, err := EncodeModalClosable(value.Closable)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Encode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	centered, err := modalBool(value.Centered)
	if err != nil {
		return nil, err
	}
	result := &protocol.ModalDefaults{Semantic: *semanticstyles.Encode(&value.Config), Centered: centered, Mask: mask, Closable: closable, CloseIcon: icon}
	for _, entry := range []struct {
		node   content.Node
		target **protocol.ContentNode
	}{
		{value.InfoIcon, &result.InfoIcon},
		{value.SuccessIcon, &result.SuccessIcon},
		{value.ErrorIcon, &result.ErrorIcon},
		{value.WarningIcon, &result.WarningIcon},
	} {
		*entry.target, err = contents.Encode(entry.node)
		if err != nil {
			return nil, err
		}
	}
	if value.Focusable != nil {
		trap, err := modalBool(value.Focusable.Trap)
		if err != nil {
			return nil, err
		}
		restore, err := modalBool(value.Focusable.FocusTriggerAfterClose)
		if err != nil {
			return nil, err
		}
		result.Focusable = &protocol.DrawerFocusableDefaults{Trap: trap, FocusTriggerAfterClose: restore}
	}
	return result, nil
}

func DecodeModal(value *protocol.ModalDefaults) (*ModalConfig, error) {
	if value == nil {
		return nil, nil
	}
	closable, err := DecodeModalClosable(value.Closable)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Decode(value.CloseIcon)
	if err != nil {
		return nil, err
	}
	result := &ModalConfig{Config: *semanticstyles.Decode(&value.Semantic), Mask: DecodeModalMask(value.Mask), Closable: closable, CloseIcon: icon}
	for _, entry := range []struct {
		node   *protocol.ContentNode
		target *content.Node
	}{
		{value.InfoIcon, &result.InfoIcon},
		{value.SuccessIcon, &result.SuccessIcon},
		{value.ErrorIcon, &result.ErrorIcon},
		{value.WarningIcon, &result.WarningIcon},
	} {
		*entry.target, err = contents.Decode(entry.node)
		if err != nil {
			return nil, err
		}
	}
	if value.Centered != nil {
		result.Centered = option.Some(*value.Centered)
	}
	if value.Focusable != nil {
		result.Focusable = &ModalFocusableConfig{}
		if value.Focusable.Trap != nil {
			result.Focusable.Trap = option.Some(*value.Focusable.Trap)
		}
		if value.Focusable.FocusTriggerAfterClose != nil {
			result.Focusable.FocusTriggerAfterClose = option.Some(*value.Focusable.FocusTriggerAfterClose)
		}
	}
	return result, nil
}

func validateModal(value *protocol.ModalDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, "root", "header", "body", "footer", "container", "title", "wrapper", "mask", "close"); err != nil {
		return err
	}
	if mask := value.Mask; mask != nil && mask.Boolean != nil && (mask.Enabled != nil || mask.Blur != nil || mask.Closable != nil) {
		return fmt.Errorf("modal: mask boolean and object are exclusive")
	}
	if close := value.Closable; close != nil {
		if close.Boolean != nil && (close.Disabled != nil || close.CloseIcon != nil || len(close.Attrs) != 0) {
			return fmt.Errorf("modal: closable boolean and object are exclusive")
		}
		attrs := templ.Attributes{}
		for key, value := range close.Attrs {
			var decoded any
			if err := json.Unmarshal(value, &decoded); err != nil {
				return fmt.Errorf("modal: invalid close attribute %s: %w", key, err)
			}
			attrs[key] = decoded
		}
		if _, err := render.NativeAttributes(attrs); err != nil {
			return err
		}
		if err := modalCloseAttrs(attrs); err != nil {
			return err
		}
	}
	_, err := DecodeModal(value)
	return err
}
