package menu

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func encodeAlign(align tooltip.Align) (protocol.TooltipAlign, error) {
	fields := map[string]any{}
	if align.Points != nil {
		fields["points"] = align.Points
	}
	if align.Offset != nil {
		fields["offset"] = align.Offset
	}
	if align.TargetOffset != nil {
		fields["targetOffset"] = align.TargetOffset
	}
	if value, ok := align.DynamicInset.Get(); ok {
		fields["dynamicInset"] = value
	}
	if value, ok := align.AutoArrow.Get(); ok {
		fields["autoArrow"] = value
	}
	if align.HTMLRegion != "" {
		fields["htmlRegion"] = align.HTMLRegion
	}
	if align.Overflow != nil {
		fields["resetOverflow"] = true
		for name, value := range map[string]any{"adjustX": align.Overflow.AdjustX, "adjustY": align.Overflow.AdjustY, "shiftX": align.Overflow.ShiftX, "shiftY": align.Overflow.ShiftY} {
			if value != nil {
				fields[name] = value
			}
		}
	}
	raw, err := json.Marshal(fields)
	if err != nil {
		return protocol.TooltipAlign{}, err
	}
	return protocol.Decode[protocol.TooltipAlign]("TooltipAlign", raw)
}
