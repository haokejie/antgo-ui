package datepicker

import (
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"

	"github.com/a-h/templ"
)

// PresetDays is a whole-day offset from the picker's clock at the interaction.
type PresetDays int

type Preset struct {
	Label content.Node
	// Value accepts date.Value, PresetDays or an expression mapping the current date to a date.Value.
	Value any
}

type RangePreset struct {
	Label content.Node
	Value [2]any
}

func encodePresetValue(value any) (wire protocol.DatePickerPresetValue, err error) {
	switch v := value.(type) {
	case date.Value:
		if err = accepted(v, false); err != nil {
			return
		}
		var encoded protocol.DateValue
		encoded, err = wireDate(v)
		wire.Date = &encoded
	case PresetDays:
		if int64(v) < -9007199254740991 || int64(v) > 9007199254740991 {
			return wire, fmt.Errorf("datepicker: PresetDays requires a safe integer")
		}
		days := int(v)
		wire.Days = &days
	case expr.Expression:
		var expression protocol.Expression
		raw, e := v.JSON(false)
		if e != nil {
			return wire, e
		}
		expression, err = protocol.Decode[protocol.Expression]("Expression", raw)
		wire.Expression = &expression
	default:
		err = fmt.Errorf("datepicker: Preset.Value requires date.Value, PresetDays or an expression")
	}
	return
}

func pickerPresets(p Props) ([]protocol.DatePickerPreset, []templ.Component, error) {
	var encoded []protocol.DatePickerPreset
	var labels []templ.Component
	add := func(label content.Node, values ...any) error {
		if !label.Renderable() {
			return fmt.Errorf("datepicker: each preset requires a label")
		}
		items := make([]protocol.DatePickerPresetValue, len(values))
		for index, value := range values {
			wire, err := encodePresetValue(value)
			if err != nil {
				return err
			}
			items[index] = wire
		}
		encoded = append(encoded, protocol.DatePickerPreset{Values: items})
		labels = append(labels, contents.Render(label, nil))
		return nil
	}
	if p.rangeState != nil {
		for _, preset := range p.rangeState.props.Presets {
			if err := add(preset.Label, preset.Value[:]...); err != nil {
				return nil, nil, err
			}
		}
		return encoded, labels, nil
	}
	for _, preset := range p.Presets {
		if err := add(preset.Label, preset.Value); err != nil {
			return nil, nil, err
		}
	}
	return encoded, labels, nil
}
