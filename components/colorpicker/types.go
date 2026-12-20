package colorpicker

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Format string

const (
	FormatHex Format = "hex"
	FormatRGB Format = "rgb"
	FormatHSB Format = "hsb"
)

type Mode string

const (
	Single       Mode = "single"
	GradientMode Mode = "gradient"
)

type Preset struct {
	// Key accepts a string or finite number. Nil keeps the source's index key.
	Key         any
	Label       content.Node
	Colors      []Color
	DefaultOpen option.Value[bool]
}
type Change struct {
	Value Color  `json:"value"`
	CSS   string `json:"css"`
}
type ChangeComplete struct {
	Value Color `json:"value"`
}
type OpenChange struct {
	Open bool `json:"open"`
}
type FormatChange struct {
	Format value.Value `json:"format"`
}
type Clear struct{}
type Role struct {
	Owner, Part, PresetKey string
	Index                  int
}
type roleKey struct{}

func ContentRole(ctx context.Context) Role { r, _ := ctx.Value(roleKey{}).(Role); return r }

// PanelParts are actual Go declarations from this panel's source context.
// Their original IDs and child ownership remain subject to the normal Scope checks.
type PanelParts struct{ Picker, Presets content.Node }
type PanelRender func(context.Context, content.Node, PanelParts) (content.Node, error)
type Props struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                      rendering.Mode
	ID, PrefixCls, Class, RootClass string
	Key                             key.Value
	Attrs                           templ.Attributes
	Value, DefaultValue             option.Value[Color]
	Bind                            state.Binding[Color]
	// Mode accepts Mode or []Mode. Membership is resolved by the original hook.
	Mode                                      any
	Format, DefaultFormat                     option.Value[Format]
	Open                                      option.Value[bool]
	BindOpen                                  state.Binding[bool]
	Disabled                                  option.Value[bool]
	DisabledWhen                              state.Condition
	AllowClear, DisabledAlpha, DisabledFormat bool
	ShowText                                  bool
	TextRender                                func(context.Context, Color) (content.Node, error)
	PanelRender                               PanelRender
	Presets                                   []Preset
	Size                                      config.Size
	Trigger                                   string
	Placement                                 popover.Placement
	Arrow, PointAtCenter, AutoAdjustOverflow  option.Value[bool]
	DestroyOnHidden, DestroyTooltipOnHide     option.Value[bool]
	PopupContainer                            string
	RenderTrigger                             element.Renderer
	Style                                     semantic.Style
	ClassNames                                semantic.ClassNames
	Styles                                    semantic.Styles
	ResolveSemantic                           semantic.Resolver
	OnChange                                  event.Binding[Change]
	OnChangeComplete                          event.Binding[ChangeComplete]
	OnOpenChange                              event.Binding[OpenChange]
	OnFormatChange                            event.Binding[FormatChange]
	OnClear                                   event.Binding[Clear]
	renderer                                  *rendererState
}
type RendererConfig struct{ Version string }
