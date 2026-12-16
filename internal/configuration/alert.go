package configuration

import (
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"strings"
)

type AlertVariant string

// AlertCloseConfig represents the Provider's closable object. The fixed upstream
// consumes only its icon and aria/data attributes, not disabled or callbacks.
type AlertCloseConfig struct {
	Icon  content.Node
	Attrs map[string]string
}
type AlertConfig struct {
	semantic.Config
	Variant                                                  AlertVariant
	Closable                                                 option.Value[bool]
	Close                                                    *AlertCloseConfig
	CloseIcon, SuccessIcon, InfoIcon, WarningIcon, ErrorIcon content.Node
}

func alertAttrs(attrs map[string]string) error {
	native := templ.Attributes{}
	for k, v := range attrs {
		if !strings.HasPrefix(k, "aria-") && !strings.HasPrefix(k, "data-") {
			return fmt.Errorf("config: Alert close attributes must be aria/data")
		}
		native[k] = v
	}
	return render.Attributes(native)
}
func EncodeAlert(v *AlertConfig) (*protocol.AlertDefaults, error) {
	if v == nil {
		return nil, nil
	}
	if v.Closable.IsNull() {
		return nil, fmt.Errorf("config: Alert closable cannot be null")
	}
	if v.Close != nil && v.Closable.IsSet() {
		return nil, fmt.Errorf("config: Alert close object and closable are mutually exclusive")
	}
	o := &protocol.AlertDefaults{Semantic: *semanticstyles.Encode(&v.Config), Variant: string(v.Variant)}
	if x, ok := v.Closable.Get(); ok {
		o.Closable = &x
	}
	var err error
	for _, pair := range []struct {
		node content.Node
		out  **protocol.ContentNode
	}{{v.CloseIcon, &o.CloseIcon}, {v.SuccessIcon, &o.SuccessIcon}, {v.InfoIcon, &o.InfoIcon}, {v.WarningIcon, &o.WarningIcon}, {v.ErrorIcon, &o.ErrorIcon}} {
		*pair.out, err = contents.Encode(pair.node)
		if err != nil {
			return nil, err
		}
	}
	if v.Close != nil {
		icon, err := contents.Encode(v.Close.Icon)
		if err != nil {
			return nil, err
		}
		attrs := maps.Clone(v.Close.Attrs)
		if attrs == nil {
			attrs = map[string]string{}
		}
		if err = alertAttrs(attrs); err != nil {
			return nil, err
		}
		o.Close = &protocol.AlertCloseDefaults{Icon: icon, Attrs: attrs}
	}
	return o, nil
}
func DecodeAlert(v *protocol.AlertDefaults) (*AlertConfig, error) {
	if v == nil {
		return nil, nil
	}
	if v.Variant != "" && v.Variant != "outlined" && v.Variant != "filled" {
		return nil, fmt.Errorf("config: invalid Alert variant")
	}
	if v.Close != nil && v.Closable != nil {
		return nil, fmt.Errorf("config: Alert close object and closable are mutually exclusive")
	}
	o := &AlertConfig{Config: *semanticstyles.Decode(&v.Semantic), Variant: AlertVariant(v.Variant)}
	if v.Closable != nil {
		o.Closable = option.Some(*v.Closable)
	}
	var err error
	for _, pair := range []struct {
		wire *protocol.ContentNode
		out  *content.Node
	}{{v.CloseIcon, &o.CloseIcon}, {v.SuccessIcon, &o.SuccessIcon}, {v.InfoIcon, &o.InfoIcon}, {v.WarningIcon, &o.WarningIcon}, {v.ErrorIcon, &o.ErrorIcon}} {
		*pair.out, err = contents.Decode(pair.wire)
		if err != nil {
			return nil, err
		}
	}
	if v.Close != nil {
		if err = alertAttrs(v.Close.Attrs); err != nil {
			return nil, err
		}
		icon, err := contents.Decode(v.Close.Icon)
		if err != nil {
			return nil, err
		}
		o.Close = &AlertCloseConfig{Icon: icon, Attrs: maps.Clone(v.Close.Attrs)}
	}
	return o, nil
}
