package checkbox

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// Ref addresses the native input. NativeElementID identifies its holder span.
type Ref struct{ id string }

func NewRef(inputID string) Ref { return Ref{id: inputID} }
func (r Ref) ID() string        { return r.id }
func (r Ref) InputID() string   { return r.id }
func (r Ref) NativeElementID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-holder"
}
func (r Ref) WrapperID() string {
	if r.id == "" {
		return ""
	}
	return r.id + "-root"
}
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("checkbox: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return p
}

func (p *Props) resolveID() error {
	if p.Ref.ID() == "" {
		return nil
	}
	if p.ID != "" && p.ID != p.Ref.ID() {
		return fmt.Errorf("checkbox: ID and Ref disagree")
	}
	p.ID = p.Ref.ID()
	return nil
}

func (p Props) listeners(ctx context.Context) ([]protocol.DOMListener, error) {
	events := slices.Clone(p.Events)
	for _, item := range []event.DOMListener{{Type: event.Focus, Binding: p.OnFocus}, {Type: event.Blur, Binding: p.OnBlur}, {Type: event.KeyDown, Binding: p.OnKeyDown}} {
		if item.Binding.IsSet() {
			events = append(events, item)
		}
	}
	return control.DOMEvents(ctx, events)
}

type appearance struct {
	owner, holder, base string
	state               protocol.SemanticState
}

func (a appearance) rootAttrs() templ.Attributes {
	attrs := templ.Attributes{}
	if a.owner != "" {
		attrs["id"] = a.owner
	}
	if a.state.Key != "" {
		attrs["data-antgo-semantic-owner"] = a.owner
		attrs["data-antgo-semantic-state"] = a.state.Key
		attrs["data-antgo-checkbox-base"] = a.base
	}
	return attrs
}
func (a appearance) part(name string) templ.Attributes {
	attrs := templ.Attributes{}
	if name == "icon" && a.holder != "" {
		attrs["id"] = a.holder
	}
	if a.state.Key != "" {
		attrs["data-antgo-semantic-part"] = name
		attrs["data-antgo-semantic-part-owner"] = a.owner
	}
	return attrs
}
func (a appearance) caller() string {
	return strings.TrimSpace(a.base + " " + a.state.ClassNames["root"])
}
func (a appearance) iconClass(prefix string, checked, disabled, indeterminate bool) string {
	return templ.Classes(prefix, a.state.ClassNames["icon"], "ant-wave-target", templ.KV(prefix+"-checked", checked), templ.KV(prefix+"-disabled", disabled), templ.KV(prefix+"-indeterminate", indeterminate)).String()
}
func (a appearance) labelClass(prefix string) string {
	return strings.TrimSpace(prefix + "-label " + a.state.ClassNames["label"])
}

func prepareAppearance(ctx context.Context, scope *render.Scope, defaults *semantic.Config, p Props, owner, prefix string, checked, disabled bool) (appearance, []protocol.SemanticState, error) {
	d := semantic.Config{}
	if defaults != nil {
		d = *defaults
	}
	base := strings.Join(strings.Fields(d.Class+" "+p.Class+" "+p.RootClass), " ")
	if control.IsFormItemInput(ctx) {
		base = strings.TrimSpace(prefix + "-wrapper-in-form-item " + base)
	}
	view := appearance{owner: owner, holder: p.Ref.NativeElementID(), base: base}
	if err := scope.ClaimID(view.holder); err != nil {
		return view, nil, err
	}
	var inherited *protocol.SemanticState
	if group, _ := ctx.Value(groupKey{}).(*renderGroup); group != nil && !p.SkipGroup {
		inherited = group.itemSemantics
	}
	dynamic := d.Resolve.IsSet() || p.ResolveSemantic != nil
	styled := dynamic || inherited != nil || len(d.Style)+len(d.ClassNames)+len(d.Styles)+len(p.Style)+len(p.ClassNames)+len(p.Styles) > 0
	if owner == "" && (p.Ref.ID() != "" || styled) {
		view.owner = p.ID + "-root"
		if err := scope.ClaimID(view.owner); err != nil {
			return view, nil, err
		}
	}
	if !styled {
		return view, nil, nil
	}
	// Evaluate finite visual states on the server. A parent such as Table can
	// update indeterminate without changing either checked or disabled.
	var states []protocol.SemanticState
	count := 1
	if dynamic {
		count = 8
	}
	for i := 0; i < count; i++ {
		c, b, m := checked, disabled, p.Indeterminate
		key := "static"
		if dynamic {
			c, b, m = i&4 != 0, i&2 != 0, i&1 != 0
			key = fmt.Sprintf("%t-%t-%t", c, b, m)
		}
		makeInfo := func() semantic.Info {
			current := cloneProps(p)
			current.Checked = option.Some(c)
			current.Disabled = option.Some(b)
			current.Indeterminate = m
			return semantic.Info{Props: current}
		}
		var provider, local semantic.Slots
		if d.Resolve.IsSet() {
			var err error
			provider, err = semanticstyles.Registry(ctx).Resolve(d.Resolve, makeInfo())
			if err != nil {
				return view, nil, err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(makeInfo()))
		}
		state, err := semanticstyles.ChoiceItemState(key, d, provider, inherited, semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, local, p.Style)
		if err != nil {
			return view, nil, err
		}
		if c == checked && b == disabled && m == p.Indeterminate {
			view.state = state
		}
		states = append(states, state)
	}
	css, err := semanticstyles.OwnedCSSPriority(view.owner, states, 6)
	if err != nil {
		return view, nil, err
	}
	return view, states, scope.RegisterStyle(semanticstyles.ID(view.owner), view.owner, css)
}
