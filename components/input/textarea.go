package input

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"math"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

// AutoSizeOptions measures actual wrapped content and optionally clamps its rows.
// Finite fractional and zero rows retain the native sizing algorithm's meaning.
type AutoSizeOptions struct {
	MinRows, MaxRows option.Value[float64]
}

type Resize struct {
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

// TextAreaProps uses the same value, field and Ref contract as Input, with its
// independent four semantic parts and native multiline attributes.
type TextAreaProps struct {
	Ref                                                Ref
	Events                                             event.DOMEvents
	OnPressEnter                                       event.Binding[PressEnter]
	PressEnterOptions                                  PressEnterOptions
	Key                                                key.Value
	ID, Class, RootClass, Name, Placeholder, PrefixCls string
	Attrs                                              templ.Attributes
	Value, DefaultValue                                option.Value[string]
	Bind                                               state.Binding[string]
	Disabled                                           option.Value[bool]
	Variant                                            config.Variant
	Bordered                                           option.Value[bool]
	Status                                             string
	HasStatus                                          bool // An explicit empty Status suppresses the Form.Item status.
	ReadOnly, AutoFocus                                bool
	AllowClear                                         any
	AutoComplete                                       option.Value[string]
	ShowCount                                          any
	Count                                              *CountConfig
	DisabledWhen                                       state.Condition
	Size                                               string
	MaxLength, Rows, Cols                              option.Value[int]
	ClassNames                                         semantic.ClassNames
	Styles                                             semantic.Styles
	Style                                              semantic.Style
	ResolveSemantic                                    semantic.Resolver
	OnChange                                           event.Binding[Change]
	OnClear                                            event.Binding[Clear]
	// AutoSize accepts bool or AutoSizeOptions; nil leaves native rows/resize.
	AutoSize any
	OnResize event.Binding[Resize]
}

func (p TextAreaProps) common() Props {
	return Props{Ref: p.Ref, Events: p.Events, OnPressEnter: p.OnPressEnter, PressEnterOptions: p.PressEnterOptions, Key: p.Key, ID: p.ID, Class: p.Class, RootClass: p.RootClass, Name: p.Name, Placeholder: p.Placeholder, PrefixCls: p.PrefixCls, Attrs: p.Attrs, Value: p.Value, DefaultValue: p.DefaultValue, Bind: p.Bind, Disabled: p.Disabled, Variant: p.Variant, Bordered: p.Bordered, Status: p.Status, HasStatus: p.HasStatus, ReadOnly: p.ReadOnly, AutoFocus: p.AutoFocus, AllowClear: p.AllowClear, AutoComplete: p.AutoComplete, ShowCount: p.ShowCount, Count: p.Count, DisabledWhen: p.DisabledWhen, Size: p.Size, MaxLength: p.MaxLength, ClassNames: p.ClassNames, Styles: p.Styles, Style: p.Style, ResolveSemantic: p.ResolveSemantic, OnChange: p.OnChange, OnClear: p.OnClear}
}
func cloneTextAreaProps(p TextAreaProps) TextAreaProps {
	c := cloneProps(p.common())
	p.Events, p.Attrs, p.Count, p.AllowClear = c.Events, c.Attrs, c.Count, c.AllowClear
	p.ClassNames, p.Styles, p.Style = c.ClassNames, c.Styles, c.Style
	if a, ok := p.AutoSize.(*AutoSizeOptions); ok && a != nil {
		copy := *a
		p.AutoSize = &copy
	}
	return p
}

type textAreaKey struct{}
type textAreaState struct {
	Raw  TextAreaProps
	Wire *protocol.InputTextArea
}

func textAreaAutoSize(value any) (bool, AutoSizeOptions, error) {
	var enabled bool
	var options AutoSizeOptions
	switch v := value.(type) {
	case nil:
	case bool:
		enabled = v
	case AutoSizeOptions:
		enabled, options = true, v
	case *AutoSizeOptions:
		if v != nil {
			enabled, options = true, *v
		}
	default:
		return false, options, fmt.Errorf("input.TextArea: autoSize requires bool or AutoSizeOptions")
	}
	for _, rows := range []option.Value[float64]{options.MinRows, options.MaxRows} {
		if rows.IsNull() {
			return false, options, fmt.Errorf("input.TextArea: autoSize rows cannot be null")
		}
		if n, ok := rows.Get(); ok && (math.IsNaN(n) || math.IsInf(n, 0)) {
			return false, options, fmt.Errorf("input.TextArea: autoSize rows must be finite")
		}
	}
	return enabled, options, nil
}

func renderTextArea(p TextAreaProps) templ.Component {
	p = cloneTextAreaProps(p)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneTextAreaProps(p)
		enabled, options, err := textAreaAutoSize(p.AutoSize)
		if err != nil {
			return err
		}
		wire := &protocol.InputTextArea{AutoSize: enabled}
		wire.OnResize, err = control.Event(ctx, p.OnResize)
		if err != nil {
			return err
		}
		if n, ok := options.MinRows.Get(); ok {
			wire.MinRows = &n
		}
		if n, ok := options.MaxRows.Get(); ok {
			wire.MaxRows = &n
		}
		// Evaluate display declarations through the same Count authority, while
		// retaining the two distinct native legacy/count.show class conditions.
		_, wire.LegacyShowCount, err = resolveCount(Props{ShowCount: p.ShowCount})
		if err != nil {
			return err
		}
		wire.CountClass = wire.LegacyShowCount
		if p.Count != nil && p.Count.Show != nil {
			_, countShow, err := resolveCount(Props{Count: &CountConfig{Show: p.Count.Show}})
			if err != nil {
				return err
			}
			wire.CountClass = wire.CountClass || countShow
		}
		common := p.common()
		common.Attrs = maps.Clone(common.Attrs)
		if common.Attrs == nil {
			common.Attrs = templ.Attributes{}
		}
		for name, v := range map[string]option.Value[int]{"rows": p.Rows, "cols": p.Cols} {
			if v.IsNull() {
				return fmt.Errorf("input.TextArea: %s cannot be null", name)
			}
			if n, ok := v.Get(); ok {
				for key := range common.Attrs {
					if strings.EqualFold(key, name) {
						return fmt.Errorf("input.TextArea: %s and its attribute are mutually exclusive", name)
					}
				}
				common.Attrs[name] = strconv.Itoa(n)
			}
		}
		return New(common).Render(context.WithValue(ctx, textAreaKey{}, &textAreaState{Raw: p, Wire: wire}), w)
	})
}

var textAreaParts = []string{"root", "textarea", "clear", "count"}

// TextArea's semantic functions receive raw caller props, before the disabled,
// size and variant resolution. Input's callback/default layer does not apply.
func resolveTextAreaSemantics(ctx context.Context, raw TextAreaProps, defaults *config.TextAreaConfig, baseDisabled, conditional, initialDisabled, affix, parentDisabled bool) ([]protocol.SemanticState, protocol.SemanticState, error) {
	d := &semantic.Config{}
	if defaults != nil {
		d = &defaults.Config
	}
	provider, local := semantic.Slots{}, semantic.Slots{}
	if d.Resolve.IsSet() {
		registry := semanticstyles.Registry(ctx)
		if err := registry.Validate(d.Resolve, "TextArea"); err != nil {
			return nil, protocol.SemanticState{}, err
		}
		var err error
		provider, err = registry.Resolve(d.Resolve, semantic.Info{Props: cloneTextAreaProps(raw)})
		if err != nil {
			return nil, protocol.SemanticState{}, err
		}
	}
	if raw.ResolveSemantic != nil {
		local = semantic.Clone(raw.ResolveSemantic(semantic.Info{Props: cloneTextAreaProps(raw)}))
	}
	for _, layer := range []semantic.Slots{{ClassNames: d.ClassNames, Styles: d.Styles}, provider, {ClassNames: raw.ClassNames, Styles: raw.Styles}, local} {
		if err := semanticstyles.ValidateSlots(layer, textAreaParts...); err != nil {
			return nil, protocol.SemanticState{}, err
		}
	}
	styles := []protocol.SemanticStyle{}
	for _, part := range textAreaParts {
		layers := []semantic.Style{d.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, d.Style)
		}
		layers = append(layers, raw.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, raw.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	if resize, exists := styles[0].Properties["resize"]; exists {
		styles[1] = semanticstyles.MergeOrderedStyles("textarea", semanticstyles.OrderedStyle("textarea", semantic.Style{"resize": resize}), styles[1])
	}
	if !affix {
		styles[0] = semanticstyles.MergeOrderedStyles("root", styles[1], styles[0])
		styles[1] = semanticstyles.OrderedStyle("textarea")
	}
	classes := semanticstyles.MergeClasses(d.ClassNames, provider.ClassNames, raw.ClassNames, local.ClassNames)
	disabledStates := []bool{baseDisabled}
	if parentDisabled || conditional && !baseDisabled {
		disabledStates = []bool{false, true}
	}
	states := []protocol.SemanticState{}
	var selected protocol.SemanticState
	for _, disabled := range disabledStates {
		state := protocol.SemanticState{Key: strconv.FormatBool(disabled), ClassNames: classes, Styles: styles}
		states = append(states, state)
		if disabled == initialDisabled {
			selected = state
		}
	}
	return states, selected, semanticstyles.Validate(states, textAreaParts...)
}

func (v view) nativePart() string {
	if v.TextArea != nil {
		return "textarea"
	}
	return "input"
}
func (v view) textAreaAttributes() templ.Attributes {
	attrs := v.inputAttributes()
	if v.AutoComplete != nil {
		attrs["type"] = "text"
	} else {
		delete(attrs, "type")
	}
	delete(attrs, "value")
	// Focus after runtime listeners are installed, as the native CSR commit does.
	delete(attrs, "autofocus")
	if v.Affix {
		delete(attrs, "hidden")
	}
	return attrs
}
func (v view) textAreaValue() string {
	value := strings.ReplaceAll(strings.ReplaceAll(v.Value, "\r\n", "\n"), "\r", "\n")
	if strings.HasPrefix(value, "\n") {
		return "\n" + value
	}
	return value
}

func (v view) countClass() string {
	if v.TextArea != nil {
		return v.Prefix + "-data-count"
	}
	return v.Prefix + "-show-count-suffix"
}

func (v view) suffixAttributes() templ.Attributes {
	attrs := templ.Attributes{"data-antgo-part": "input-suffix"}
	if v.TextArea == nil {
		attrs["data-antgo-semantic-part"] = "suffix"
		attrs["data-antgo-semantic-part-owner"] = v.RootID
	}
	return attrs
}
