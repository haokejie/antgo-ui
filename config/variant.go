package config

import (
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
)

// Variant is shared by the global configuration, Form and input components.
type Variant = variantcontext.Variant

const (
	Outlined   = variantcontext.Outlined
	Borderless = variantcontext.Borderless
	Filled     = variantcontext.Filled
	Underlined = variantcontext.Underlined
)

// InputConfig supplies the native Input variant default.
// A non-nil empty object replaces the inherited component default.
type InputConfig = configuration.InputConfig

// InputNumberConfig supplies five-part semantics and a variant default.
// A non-nil empty object replaces inherited InputNumber defaults.
type InputNumberConfig = configuration.InputNumberConfig

// InputClearOptions supplies a custom clear icon and its visibility override.
// AllowClear accepts either this object or a boolean.
type InputClearOptions = configuration.InputClearOptions

// InputSearchConfig supplies independent Search semantic, icon and variant defaults.
type InputSearchConfig = configuration.InputSearchConfig

// InputPasswordConfig supplies independent Password semantics, variant and icons.
type InputPasswordConfig = configuration.InputPasswordConfig

// ButtonConfig supplies whole-object behavior and semantic defaults for Button.
type ButtonConfig = configuration.ButtonConfig
type ButtonShape = configuration.ButtonShape
type ButtonVariant = configuration.ButtonVariant

// TextAreaConfig has Input's default data shape in an independent Provider field.
type TextAreaConfig = configuration.InputConfig

// OTPConfig supplies the independent OTP three-part semantics and variant.
type OTPConfig = configuration.OTPConfig
