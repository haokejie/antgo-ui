package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"slices"
)

var FormParts = []string{"root", "label", "content", "help", "helpItem", "extra"}

// FormMark keeps explicit false distinct from an omitted provider setting.
func FormMark(raw any) (string, error) {
	switch value := raw.(type) {
	case nil:
		return "", nil
	case bool:
		if value {
			return "required", nil
		}
		return "hidden", nil
	case option.Value[bool]:
		if !value.IsSet() {
			return "", nil
		}
		if v, ok := value.Get(); ok {
			return FormMark(v)
		}
	case string:
		if value == "optional" {
			return value, nil
		}
	}
	return "", fmt.Errorf("form: RequiredMark requires a boolean or optional")
}

func encodeFormPresentation(p *FormConfig) (*protocol.FormPresentationDefaults, error) {
	if p.Colon.IsNull() || p.LabelWrap.IsNull() {
		return nil, fmt.Errorf("form: colon and label wrap must be booleans")
	}
	d := &protocol.FormPresentationDefaults{Semantic: *semanticstyles.Encode(&p.Config)}
	if v, ok := p.Colon.Get(); ok {
		d.Colon = &v
	}
	if v, ok := p.LabelWrap.Get(); ok {
		d.LabelWrap = &v
	}
	if v := p.LabelAlign; v != "" {
		d.LabelAlign = &v
	}
	mark, err := FormMark(p.RequiredMark)
	if err != nil {
		return nil, err
	}
	if mark != "" {
		d.RequiredMark = &mark
	}
	if tip := p.Tooltip; tip != nil {
		if d.TooltipTitle, err = contents.Encode(tip.Title); err != nil {
			return nil, err
		}
		if d.TooltipIcon, err = contents.Encode(tip.Icon); err != nil {
			return nil, err
		}
		if v := tip.Placement; v != "" {
			d.TooltipPlacement = &v
		}
		if d.TooltipOptions, err = EncodeTooltip(tip.Options); err != nil {
			return nil, err
		}
	}
	return d, validateFormPresentation(d)
}

func validateFormPresentation(d *protocol.FormPresentationDefaults) error {
	if d == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&d.Semantic, FormParts...); err != nil {
		return err
	}
	if d.LabelAlign != nil && *d.LabelAlign != "left" && *d.LabelAlign != "right" && *d.LabelAlign != "start" && *d.LabelAlign != "end" {
		return fmt.Errorf("form: invalid LabelAlign")
	}
	if d.RequiredMark != nil && !slices.Contains([]string{"required", "hidden", "optional"}, *d.RequiredMark) {
		return fmt.Errorf("form: invalid RequiredMark")
	}
	for _, n := range []*protocol.ContentNode{d.TooltipTitle, d.TooltipIcon} {
		if n != nil && n.Kind == "builtin" {
			return fmt.Errorf("form: unsupported builtin tooltip content")
		}
		if _, err := contents.Decode(n); err != nil {
			return err
		}
	}
	return validateTooltip(d.TooltipOptions)
}

func validateFormReferences(ctx context.Context, d *protocol.FormPresentationDefaults) error {
	if d == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &d.Semantic, "Form"); err != nil {
		return err
	}
	if d.TooltipOptions != nil {
		if err := semanticstyles.ValidateReference(ctx, &d.TooltipOptions.Semantic, "Tooltip"); err != nil {
			return err
		}
	}
	for _, node := range []*protocol.ContentNode{d.TooltipTitle, d.TooltipIcon} {
		n, err := contents.Decode(node)
		if err != nil {
			return err
		}
		if n.Kind() == "ref" {
			if err := contents.Registry(ctx).Validate(n.Reference()); err != nil {
				return err
			}
		}
	}
	return nil
}

func DecodeFormPresentation(d *protocol.FormPresentationDefaults) (FormConfig, error) {
	if d == nil {
		return FormConfig{}, nil
	}
	cfg := FormConfig{Config: *semanticstyles.Decode(&d.Semantic)}
	if d.LabelAlign != nil {
		cfg.LabelAlign = *d.LabelAlign
	}
	if d.LabelWrap != nil {
		cfg.LabelWrap = option.Some(*d.LabelWrap)
	}
	if d.Colon != nil {
		cfg.Colon = option.Some(*d.Colon)
	}
	if d.RequiredMark != nil {
		switch *d.RequiredMark {
		case "hidden":
			cfg.RequiredMark = false
		case "required":
			cfg.RequiredMark = true
		case "optional":
			cfg.RequiredMark = "optional"
		default:
			return FormConfig{}, fmt.Errorf("form: invalid RequiredMark")
		}
	}
	if d.TooltipIcon != nil || d.TooltipTitle != nil || d.TooltipPlacement != nil || d.TooltipOptions != nil {
		title, err := contents.Decode(d.TooltipTitle)
		if err != nil {
			return FormConfig{}, err
		}
		icon, err := contents.Decode(d.TooltipIcon)
		if err != nil {
			return FormConfig{}, err
		}
		cfg.Tooltip = &FormTooltipConfig{Title: title, Icon: icon, Options: DecodeTooltip(d.TooltipOptions)}
		if d.TooltipPlacement != nil {
			cfg.Tooltip.Placement = *d.TooltipPlacement
		}
	}
	return cfg, nil
}
