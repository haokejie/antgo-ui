package colorpicker

import (
	"encoding/json"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

type channelBank struct {
	Formats map[string]nativeInput
	Hue     nativeSlider
	Alpha   *nativeSlider
}

// Control metadata is immutable. The browser parent provides the live values
// before mounting its inputs and sliders, including when a popover is reused.
var channelBanks = func() [2]channelBank {
	var data [2]channelBank
	if err := json.Unmarshal([]byte(channelControls), &data); err != nil {
		panic(err)
	}
	return data
}()

func browserControls(p Props, states []protocol.SemanticState, open, disabled bool) initialView {
	bank := channelBanks[0]
	if p.DisabledAlpha {
		bank = channelBanks[1]
	}
	out := initialView{Formats: bank.Formats, Semantic: states[0]}
	if disabled {
		out.Semantic = states[1]
	}
	out.UI.Open = open && !disabled
	out.UI.Mode = "single"
	panel := &out.UI.Panel
	panel.Hue, panel.Alpha = bank.Hue, bank.Alpha
	panel.Input = bank.Formats[string(p.Format.Or(p.DefaultFormat.Or(FormatHex)))]
	panel.Input.ShowFormat = !p.DisabledFormat
	panel.Clear.Visible = p.AllowClear
	panel.Clear.Disabled = disabled
	return out
}
