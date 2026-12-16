package calendar

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/dateclock"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

var parts = []string{"root", "header", "body", "content", "item", "itemContent"}

func clone(p Props) Props {
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Cells = slices.Clone(p.Cells)
	if p.ValidRange != nil {
		v := *p.ValidRange
		p.ValidRange = &v
	}
	return p
}
func wireDate(v date.Value) (protocol.DateValue, error) {
	raw, e := json.Marshal(v)
	if e != nil {
		return protocol.DateValue{}, e
	}
	var out protocol.DateValue
	e = json.Unmarshal(raw, &out)
	return out, e
}
func now(p Props) (date.Value, protocol.DateClock, error) {
	value, clock, err := dateclock.Capture(p.Now, p.Clock)
	if err != nil {
		return value, clock, fmt.Errorf("calendar: %w", err)
	}
	return value, clock, nil
}
func sources(ctx context.Context, p Props, now date.Value) (date.Value, bool, *protocol.ValueBinding, Mode, bool, *protocol.ValueBinding, error) {
	var explicit option.Value[date.Value]
	if !p.Value.IsUndefined() {
		explicit = option.Some(p.Value)
	}
	initial := p.DefaultValue
	if initial.IsUndefined() {
		initial = now
	}
	value, controlled, binding, e := control.Resolve(ctx, explicit, option.Value[date.Value]{}, p.Bind, initial)
	if e != nil {
		return date.Value{}, false, nil, "", false, nil, e
	}
	if value.IsUndefined() {
		value = initial
	}
	if !value.IsValid() {
		return value, false, nil, "", false, nil, fmt.Errorf("calendar: Value must be a valid engine date")
	}
	mode, modeControlled, modeBinding, e := control.Resolve(control.WithoutField(ctx), p.Mode, option.Value[Mode]{}, p.BindMode, Month)
	if e != nil {
		return value, controlled, binding, mode, modeControlled, modeBinding, e
	}
	if mode != Month && mode != Year {
		return value, controlled, binding, mode, modeControlled, modeBinding, fmt.Errorf("calendar: invalid mode")
	}
	return value, controlled, binding, mode, modeControlled, modeBinding, nil
}
func semantics(ctx context.Context, p Props, d *semantic.Config, value date.Value) ([]protocol.SemanticState, error) {
	out := []protocol.SemanticState{}
	for _, mode := range []Mode{Month, Year} {
		raw := clone(p)
		raw.Fullscreen = option.Some(p.Fullscreen.Or(true))
		if p.BindMode.IsSet() {
			raw.Mode = option.Some(mode)
		}
		if p.Bind.IsSet() {
			raw.Value = value
		}
		base := semantic.Slots{ClassNames: d.ClassNames, Styles: d.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		provider, local := semantic.Slots{}, semantic.Slots{}
		if d.Resolve.IsSet() {
			v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: raw})
			if e != nil {
				return nil, e
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
		}
		for _, s := range []semantic.Slots{base, provider, own, local} {
			if e := semanticstyles.ValidateSlots(s, parts...); e != nil {
				return nil, e
			}
		}
		state := protocol.SemanticState{Key: string(mode), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
		for _, part := range parts {
			layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
			if part == "root" {
				layers = append(layers, d.Style)
			}
			layers = append(layers, own.Styles[part], local.Styles[part])
			if part == "root" {
				layers = append(layers, p.Style)
			}
			state.Styles = append(state.Styles, semanticstyles.OrderedStyle(part, layers...))
		}
		out = append(out, state)
	}
	return out, semanticstyles.Validate(out, parts...)
}
