package datepicker

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

var parts = []string{"root", "prefix", "input", "suffix", "popup.root", "popup.header", "popup.body", "popup.content", "popup.item", "popup.footer", "popup.container"}

func clone(p Props) Props {
	p.Components.Panels = maps.Clone(p.Components.Panels)
	p.Presets = slices.Clone(p.Presets)
	if p.rangeState != nil {
		r := *p.rangeState
		r.props = cloneRange(r.props)
		p.rangeState = &r
	}
	p.Style = maps.Clone(p.Style)
	p.PopupStyle = maps.Clone(p.PopupStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Cells = slices.Clone(p.Cells)
	p.TimeCells = slices.Clone(p.TimeCells)
	if p.multiple != nil {
		m := *p.multiple
		m.props = cloneMultiple(m.props)
		m.values = slices.Clone(m.values)
		p.multiple = &m
	}
	if v, ok := p.ShowTime.(*TimeOptions); ok && v != nil {
		c := *v
		p.ShowTime = &c
	}
	p.Format = cloneFormat(p.Format)
	return p
}
func wireDate(v date.Value) (protocol.DateValue, error) {
	b, e := json.Marshal(v)
	if e != nil {
		return protocol.DateValue{}, e
	}
	var dto protocol.DateValue
	e = json.Unmarshal(b, &dto)
	return dto, e
}
func cloneFormat(raw any) any {
	switch v := raw.(type) {
	case []string:
		return slices.Clone(v)
	case []any:
		return slices.Clone(v)
	}
	return raw
}

type inputConfig struct {
	Placeholder      string
	RangePlaceholder [2]string
	FormatList       []string
	NeedConfirm      bool
}

func resolveInputs(ctx context.Context, scope *render.Scope, input map[string]any) (inputConfig, error) {
	if err := ctx.Err(); err != nil {
		return inputConfig{}, err
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return inputConfig{}, err
	}
	// Match the exact input sent to the shared program, including explicit
	// false, locale overrides, custom formats and time options.
	type inputKey string
	return render.Memoize(scope, inputKey(raw), func() (inputConfig, error) {
		var result inputConfig
		err := run(ctx, "resolveInputs", json.RawMessage(raw), &result)
		return result, err
	})
}

func formats(raw any) ([]string, []protocol.DatePickerFormat, bool, error) {
	if mask, ok := raw.(MaskFormat); ok {
		if mask == "" {
			return nil, nil, false, fmt.Errorf("datepicker: Format cannot contain an empty string")
		}
		return []string{string(mask)}, nil, true, nil
	}
	var values []any
	switch v := raw.(type) {
	case []any:
		values = v
	case []string:
		for _, format := range v {
			values = append(values, format)
		}
	default:
		values = []any{raw}
	}
	if len(values) == 0 {
		return nil, nil, false, fmt.Errorf("datepicker: Format cannot be empty")
	}
	var text []string
	items := make([]protocol.DatePickerFormat, 0, len(values))
	for _, item := range values {
		switch format := item.(type) {
		case string:
			if format == "" {
				return nil, nil, false, fmt.Errorf("datepicker: Format cannot contain an empty string")
			}
			text = append(text, format)
			items = append(items, protocol.DatePickerFormat{Text: &format})
		case expr.Expression:
			raw, err := format.JSON(false)
			if err != nil {
				return nil, nil, false, err
			}
			if raw == nil {
				return nil, nil, false, fmt.Errorf("datepicker: empty format expression")
			}
			wire, err := protocol.Decode[protocol.Expression]("Expression", raw)
			if err != nil {
				return nil, nil, false, err
			}
			items = append(items, protocol.DatePickerFormat{Expression: &wire})
		default:
			return nil, nil, false, fmt.Errorf("datepicker: Format requires strings, expressions, or MaskFormat")
		}
	}
	if len(text) == len(items) {
		items = nil
	}
	return text, items, false, nil
}
func accepted(v date.Value, empty bool) error {
	if empty && (v.IsNull() || v.IsUndefined()) {
		return nil
	}
	switch v.Kind() {
	case date.KindDateOnly, date.KindLocalDateTime:
		return nil
	case date.KindZonedInstant:
		if _, err := v.ToTime(date.ToTimeOptions{Resolver: time.LoadLocation}); err != nil {
			return fmt.Errorf("datepicker: invalid zone projection: %w", err)
		}
		fallthrough
	case date.KindOffsetDateTime:
		offset, _ := v.OffsetSeconds()
		if offset%60 == 0 {
			return nil
		}
	}
	return fmt.Errorf("datepicker: expected a civil date or a whole-minute fixed or IANA zone offset")
}

type valueSources struct {
	clockCursors                      [2]bool
	RangeValues                       *RangeValue
	RangePickerValues                 RangeValue
	RangeModes                        [2]PanelMode
	Value, PickerValue                date.Value
	Values                            []date.Value
	ValueControlled, PickerControlled bool
	ValueBinding, PickerBinding       *protocol.ValueBinding
	Mode                              PanelMode
	ModeControlled                    bool
	ModeBinding                       *protocol.ValueBinding
	Open, OpenControlled              bool
	OpenBinding                       *protocol.ValueBinding
}

func sources(ctx context.Context, p Props, now date.Value) (valueSources, error) {
	if p.rangeState != nil {
		return rangeSources(ctx, p, now)
	}
	var out valueSources
	var e error
	if p.multiple != nil {
		out.Values, out.ValueControlled, out.ValueBinding, e = multipleSource(ctx, p.multiple.props)
		if e != nil {
			return out, e
		}
		out.Value = date.Null()
		for _, v := range out.Values {
			if e = accepted(v, false); e != nil {
				return out, e
			}
		}
	} else {
		value, def := option.Value[date.Value]{}, option.Value[date.Value]{}
		if !p.Value.IsUndefined() {
			value = option.Some(p.Value)
		}
		if !p.DefaultValue.IsUndefined() {
			def = option.Some(p.DefaultValue)
		}
		out.Value, out.ValueControlled, out.ValueBinding, e = control.Resolve(ctx, value, def, p.Bind, date.Null())
		if e != nil {
			return out, e
		}
		if out.Value.IsUndefined() {
			out.Value = date.Null()
		}
		if e = accepted(out.Value, true); e != nil {
			return out, e
		}

	}
	ctx = control.WithoutField(ctx)
	cursor, defaultCursor := option.Value[date.Value]{}, option.Value[date.Value]{}
	if !p.PickerValue.IsUndefined() {
		cursor = option.Some(p.PickerValue)
	}
	initial := p.DefaultPickerValue
	if initial.IsUndefined() || initial.IsNull() {
		initial = out.Value
		if p.multiple != nil && len(out.Values) > 0 {
			initial = out.Values[0]
		}
	}
	if initial.IsNull() || initial.IsUndefined() {
		out.clockCursors[0] = !cursor.IsSet() && !p.BindPickerValue.IsSet()
		initial = now
	}
	out.PickerValue, out.PickerControlled, out.PickerBinding, e = control.Resolve(ctx, cursor, defaultCursor, p.BindPickerValue, initial)
	if e != nil {
		return out, e
	}
	if out.PickerValue.IsNull() || out.PickerValue.IsUndefined() {
		out.PickerValue = initial
	}
	if e = accepted(out.PickerValue, false); e != nil {
		return out, e
	}
	if p.timePicker {
		out.Mode = Time
	} else {
		picker, err := resolvedPicker(p)
		if err != nil {
			return out, err
		}
		out.Mode, out.ModeControlled, out.ModeBinding, e = control.Resolve(ctx, p.Mode, option.Value[PanelMode]{}, p.BindMode, picker)
	}
	if e != nil {
		return out, e
	}
	if !validPanelMode(out.Mode, p.timePicker) {
		return out, fmt.Errorf("datepicker: invalid mode")
	}
	out.Open, out.OpenControlled, out.OpenBinding, e = control.Resolve(ctx, p.Open, option.Value[bool]{}, p.BindOpen, p.DefaultOpen)
	return out, e
}
func semanticStates(ctx context.Context, p Props, d *semantic.Config) ([]protocol.SemanticState, error) {
	out := []protocol.SemanticState{}
	for _, disabled := range []bool{false, true} {
		modes := []PanelMode{Date, Month, Year, Decade, Quarter, Week}
		if p.timePicker {
			modes = []PanelMode{Time}
		}
		for _, mode := range modes {
			// With no resolver the slots are identical for every mode, including
			// the two disabled states. Do not clone props or merge empty styles again.
			key := fmt.Sprintf("%t:%s", disabled, mode)
			if len(out) > 0 && !d.Resolve.IsSet() && p.ResolveSemantic == nil {
				state := out[0]
				state.Key = key
				out = append(out, state)
				continue
			}
			raw := clone(p)
			raw.Disabled = option.Some(disabled)
			raw.Mode = option.Some(mode)
			base := semantic.Slots{ClassNames: d.ClassNames, Styles: d.Styles}
			own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
			provider, local := semantic.Slots{}, semantic.Slots{}
			if d.Resolve.IsSet() {
				v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: semanticProps(p, raw)})
				if e != nil {
					return nil, e
				}
				provider = v
			}
			if p.ResolveSemantic != nil {
				local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
			}
			layers := []semantic.Slots{base, provider, own, local}
			for i, s := range layers {
				normalized, e := semanticstyles.DatePickerSlots(s)
				if e != nil {
					return nil, e
				}
				layers[i] = normalized
			}
			base, provider, own, local = layers[0], layers[1], layers[2], layers[3]
			allowed := parts
			if p.timePicker {
				allowed = timeParts
			}
			for _, s := range layers {
				if e := semanticstyles.ValidateSlots(s, allowed...); e != nil {
					return nil, e
				}
			}
			legacy := p.PopupClassName
			if legacy == "" {
				legacy = p.DropdownClassName
			}
			if legacy != "" {
				local.ClassNames = semanticstyles.MergeClasses(local.ClassNames, semantic.ClassNames{"popup.root": legacy})
			}
			if p.timePicker {
				// TimePicker first merges its public wrapper, then InternalTimePicker
				// merges the same Provider against that resolved declaration.
				outer := semantic.Slots{ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: semantic.Styles{}}
				for _, part := range parts {
					if strings.HasPrefix(part, "popup.") {
						outer.Styles[part] = semanticstyles.DatePickerPopupPart(part, base.Styles, provider.Styles, own.Styles, local.Styles)
						if part == "popup.root" {
							outer.Styles[part] = semanticstyles.MergeStyle(outer.Styles[part], p.PopupStyle)
						}
					} else {
						layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
						if part == "root" {
							layers = append(layers, d.Style)
						}
						layers = append(layers, own.Styles[part], local.Styles[part])
						outer.Styles[part] = semanticstyles.MergeStyle(layers...)
					}
				}
				own, local = outer, semantic.Slots{}
				if d.Resolve.IsSet() {
					inner := clone(raw)
					inner.ClassNames = outer.ClassNames
					inner.Styles = outer.Styles
					inner.PopupClassName = ""
					inner.DropdownClassName = ""
					inner.PopupStyle = nil
					inner.ResolveSemantic = nil
					v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: semanticProps(p, inner)})
					if e != nil {
						return nil, e
					}
					provider, e = semanticstyles.DatePickerSlots(v)
					if e != nil {
						return nil, e
					}
					if e = semanticstyles.ValidateSlots(provider, timeParts...); e != nil {
						return nil, e
					}
				}
			}
			state := protocol.SemanticState{Key: key, ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
			for _, part := range parts {
				if strings.HasPrefix(part, "popup.") {
					selected := semanticstyles.DatePickerPopupPart(part, base.Styles, provider.Styles, own.Styles, local.Styles)
					extra := semantic.Style(nil)
					if part == "popup.root" {
						extra = p.PopupStyle
					}
					style := semanticstyles.OrderedStyle(part, selected, extra)
					if z, ok := style.Properties["z-index"]; ok {
						v, e := strconv.ParseFloat(strings.TrimSpace(z), 64)
						if !regexp.MustCompile(`^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$`).MatchString(strings.TrimSpace(z)) {
							return nil, fmt.Errorf("datepicker: popup z-index requires a finite numeric literal")
						}
						if e != nil || math.IsNaN(v) || math.IsInf(v, 0) {
							return nil, fmt.Errorf("datepicker: popup z-index requires a finite numeric literal")
						}
					}
					if len(style.Properties) > 0 {
						state.Styles = append(state.Styles, style)
					}
					continue
				}
				layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
				if part == "root" {
					layers = append(layers, d.Style)
				}
				layers = append(layers, own.Styles[part], local.Styles[part])
				if part == "root" {
					layers = append(layers, p.Style)
				}
				if style := semanticstyles.OrderedStyle(part, layers...); len(style.Properties) > 0 {
					state.Styles = append(state.Styles, style)
				}
			}
			out = append(out, state)
		}
	}
	return out, semanticstyles.Validate(out, parts...)
}
func unsetNode(n content.Node) bool { return !n.IsSet() }

func representation(p Props, value date.Value) (date.Kind, *int, error) {
	kind := p.ValueKind
	clocked := p.timePicker || p.showTime != nil
	if clocked && (kind == date.KindDateOnly || value.Kind() == date.KindDateOnly) {
		return "", nil, fmt.Errorf("datepicker: time values require local-datetime, offset-datetime or zoned-instant")
	}
	if kind != "" && kind != date.KindDateOnly && kind != date.KindLocalDateTime && kind != date.KindOffsetDateTime && kind != date.KindZonedInstant {
		return "", nil, fmt.Errorf("datepicker: invalid ValueKind")
	}
	if p.ValueZone != "" {
		if kind != date.KindZonedInstant {
			return "", nil, fmt.Errorf("datepicker: ValueZone requires explicit zoned-instant")
		}
		if _, err := date.Zoned(0, p.ValueZone, time.LoadLocation); err != nil {
			return "", nil, fmt.Errorf("datepicker: ValueZone: %w", err)
		}
		if value.IsValid() {
			zone, ok := value.Zone()
			if !ok || zone != p.ValueZone {
				return "", nil, fmt.Errorf("datepicker: ValueZone conflicts with value")
			}
		}
	}
	if p.ValueOffsetSeconds.IsNull() {
		return "", nil, fmt.Errorf("datepicker: ValueOffsetSeconds cannot be null")
	}
	offset, hasOffset := p.ValueOffsetSeconds.Get()
	if hasOffset && (kind != date.KindOffsetDateTime || offset%60 != 0 || int64(offset) > 9007199254740991 || int64(offset) < -9007199254740991) {
		return "", nil, fmt.Errorf("datepicker: ValueOffsetSeconds requires explicit offset-datetime and a safe whole-minute offset")
	}
	if value.IsValid() {
		if kind != "" && kind != value.Kind() {
			return "", nil, fmt.Errorf("datepicker: ValueKind conflicts with value")
		}
		kind = value.Kind()
		if kind == date.KindOffsetDateTime {
			v, _ := value.OffsetSeconds()
			if hasOffset && offset != v {
				return "", nil, fmt.Errorf("datepicker: ValueOffsetSeconds conflicts with value")
			}
			return kind, &v, nil
		}
		return kind, nil, nil
	}
	if kind == "" {
		kind = date.KindDateOnly
		if clocked {
			kind = date.KindLocalDateTime
		}
	}
	if kind == date.KindZonedInstant && p.ValueZone == "" {
		return "", nil, fmt.Errorf("datepicker: empty zoned date requires ValueZone")
	}
	if kind == date.KindOffsetDateTime {
		if !hasOffset {
			return "", nil, fmt.Errorf("datepicker: empty offset date requires ValueOffsetSeconds")
		}
		return kind, &offset, nil
	}
	return kind, nil, nil
}

var timeParts = []string{"root", "prefix", "input", "suffix", "popup.root", "popup.content", "popup.item", "popup.footer", "popup.container"}

func semanticProps(p Props, raw Props) any {
	var props any = raw
	if p.rangeState != nil {
		props = rangeSemanticProps(p, raw)
	}
	if p.semanticProps != nil {
		return p.semanticProps(props)
	}
	return props
}
