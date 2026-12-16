package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
)

// InputClearOptions customizes the existing clear button. A non-nil object
// enables clearing even when both fields are omitted.
type InputClearOptions struct {
	ClearIcon content.Node
	Disabled  option.Value[bool]
}

// InputClearValue is the canonical representation of the boolean/object union.
// It is also used for local Input props, whose icon may contain a Go view.
type InputClearValue struct {
	Enabled, Object bool
	Icon            content.Node
	Disabled        option.Value[bool]
}

func InputClear(value any) (*InputClearValue, error) {
	switch v := value.(type) {
	case nil:
		return nil, nil
	case bool:
		return &InputClearValue{Enabled: v}, nil
	case InputClearOptions:
		if err := v.ClearIcon.Validate(); err != nil {
			return nil, err
		}
		return &InputClearValue{Enabled: true, Object: true, Icon: v.ClearIcon, Disabled: v.Disabled}, nil
	case *InputClearOptions:
		if v == nil {
			return nil, nil
		}
		return InputClear(*v)
	default:
		return nil, fmt.Errorf("input: allowClear requires bool or ClearOptions")
	}
}

func EncodeInput(value *InputConfig) (*protocol.InputDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.AutoComplete.IsNull() {
		return nil, fmt.Errorf("config: Input autoComplete cannot be null")
	}
	out := &protocol.InputDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant)}
	if v, ok := value.AutoComplete.Get(); ok {
		out.AutoComplete = &v
	}
	clear, err := InputClear(value.AllowClear)
	if err != nil {
		return nil, err
	}
	if clear != nil {
		icon, err := contents.Encode(clear.Icon)
		if err != nil {
			return nil, err
		}
		out.AllowClear = &protocol.InputClearSpec{Enabled: clear.Enabled, Object: clear.Object, Icon: icon}
		if v, ok := clear.Disabled.Get(); ok {
			out.AllowClear.Disabled = &v
		}
	}
	return out, nil
}

func DecodeInput(value *protocol.InputDefaults) (*InputConfig, error) {
	if value == nil {
		return nil, nil
	}
	out := &InputConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}
	if value.AutoComplete != nil {
		out.AutoComplete = option.Some(*value.AutoComplete)
	}
	if clear := value.AllowClear; clear != nil {
		if !clear.Object {
			if clear.Icon != nil || clear.Disabled != nil {
				return nil, fmt.Errorf("config: boolean Input allowClear has object fields")
			}
			out.AllowClear = clear.Enabled
		} else {
			if !clear.Enabled {
				return nil, fmt.Errorf("config: Input clear object must enable clearing")
			}
			icon, err := contents.Decode(clear.Icon)
			if err != nil {
				return nil, err
			}
			opts := InputClearOptions{ClearIcon: icon}
			if clear.Disabled != nil {
				opts.Disabled = option.Some(*clear.Disabled)
			}
			out.AllowClear = opts
		}
	}
	return out, nil
}

func EncodeInputSearch(value *InputSearchConfig) (*protocol.InputSearchDefaults, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Encode(value.SearchIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.InputSearchDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant), SearchIcon: icon}, nil
}
func DecodeInputSearch(value *protocol.InputSearchDefaults) (*InputSearchConfig, error) {
	if value == nil {
		return nil, nil
	}
	icon, err := contents.Decode(value.SearchIcon)
	if err != nil {
		return nil, err
	}
	return &InputSearchConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant), SearchIcon: icon}, nil
}

func EncodeInputPassword(value *InputPasswordConfig) (*protocol.InputPasswordDefaults, error) {
	if value == nil {
		return nil, nil
	}
	out := &protocol.InputPasswordDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant)}
	if value.IconRender != nil {
		hidden, err := contents.Encode(value.IconRender(false))
		if err != nil {
			return nil, err
		}
		visible, err := contents.Encode(value.IconRender(true))
		if err != nil {
			return nil, err
		}
		out.Icons = &protocol.InputPasswordIcons{Hidden: hidden, Visible: visible}
	}
	return out, nil
}
func DecodeInputPassword(value *protocol.InputPasswordDefaults) (*InputPasswordConfig, error) {
	if value == nil {
		return nil, nil
	}
	out := &InputPasswordConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}
	if value.Icons != nil {
		hidden, err := contents.Decode(value.Icons.Hidden)
		if err != nil {
			return nil, err
		}
		visible, err := contents.Decode(value.Icons.Visible)
		if err != nil {
			return nil, err
		}
		out.IconRender = func(show bool) content.Node {
			if show {
				return visible
			}
			return hidden
		}
	}
	return out, nil
}

func EncodeOTP(value *OTPConfig) (*protocol.OTPDefaults, error) {
	if value == nil {
		return nil, nil
	}
	return &protocol.OTPDefaults{Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant)}, nil
}
func DecodeOTP(value *protocol.OTPDefaults) (*OTPConfig, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return nil, fmt.Errorf("config: invalid OTP variant")
	}
	return &OTPConfig{Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}, nil
}
