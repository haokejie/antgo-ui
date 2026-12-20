package colorpicker

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type nativeSlider struct {
	Value, Min, Max float64
	Colors          []struct {
		Color   string
		Percent float64
	}
	PointColor *string
}
type nativeStepper struct {
	Slot            string
	Value, Min, Max float64
	Text            string
}
type nativeInput struct {
	Field      string
	Format     string
	Hex        *string
	Steppers   []nativeStepper
	ShowFormat bool
}
type nativePanel struct {
	Palette struct {
		Color, Background string
		Offset            struct{ X, Y float64 }
	}
	Hue      nativeSlider
	Alpha    *nativeSlider
	Input    nativeInput
	Gradient struct {
		Visible bool
		Values  []float64
		Colors  []struct {
			Color   string
			Percent float64
		}
		ActiveIndex int
		Rail        string
	}
	Clear   struct{ Visible, Disabled bool }
	Presets []struct {
		Key         string
		DefaultOpen bool
		Colors      []struct {
			CSS             string
			Checked, Bright bool
			Key             string
		}
	}
}
type nativePresentation struct {
	EncodedColor                   Color
	Open                           bool
	Format                         *string
	Mode                           string
	ModeOptions                    []struct{ Value, Label string }
	ActiveIndex                    int
	GradientDragging, PanelMounted bool
	Trigger                        struct {
		CSS     string
		Cleared bool
		Text    []struct {
			Text     string
			Inactive bool
		}
	}
	Panel nativePanel
}
type initialView struct {
	UI                    nativePresentation
	Semantic              protocol.SemanticState
	Formats               map[string]nativeInput
	StyleCSS, GeometryCSS string
}
type sourceView struct {
	Name    string
	Content templ.Component
}
type view struct {
	RenderMode                                                                         string
	ID, Prefix, Theme, CSSVar, Hash, Config, StateKey, PopupID, TriggerID, EmptyPreset string
	Field, Attrs                                                                       templ.Attributes
	States                                                                             []protocol.SemanticState
	State                                                                              protocol.SemanticState
	UI                                                                                 nativePresentation
	ShowText, CustomText, RTL, Consumer, Rendered, TriggerGradient                     bool
	Text, Picker, Presets, Panel, Popover                                              templ.Component
	Sources                                                                            []sourceView
}
type presetBlock struct {
	CSS, Class   string
	Group, Index int
}
type presetView struct {
	Owner, Prefix string
	Group         int
	Colors        []presetBlock
	Empty         string
}
type pickerView struct {
	Owner, Prefix, Mode, ClearClass                  string
	UI                                               nativePresentation
	ModeControl, FormatControl, Hue, Alpha, Gradient templ.Component
	Input                                            templ.Component
	AllowPresets                                     bool
}

func rawComponent(body string) templ.Component { return templ.Raw(body) }
