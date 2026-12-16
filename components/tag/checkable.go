package tag

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tagstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"strings"
)

type CheckableProps struct {
	ID, Class, PrefixCls string
	Ref                  Ref
	Key                  key.Value
	Attrs                templ.Attributes
	Events               event.DOMEvents
	Checked              option.Value[bool]
	Bind                 state.Binding[bool]
	Disabled             option.Value[bool]
	Icon                 element.Renderer
	Style                semantic.Style
	OnChange             event.Binding[bool]
	OnClick              event.Binding[event.DOMEvent]
}

// Checkable is absolutely controlled: it only proposes !Checked. Bind or Form
// supplies a controlled value; there is deliberately no DefaultChecked mode.
func Checkable(props CheckableProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, nodes := render.Children(ctx, children)
		p := props
		var attrErr error
		p.Attrs, attrErr = render.NativeAttributes(p.Attrs)
		if attrErr != nil {
			return attrErr
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "role", "aria-checked", "aria-disabled", "tabindex", "lang"); err != nil {
			return err
		}
		if p.Disabled.IsNull() || p.Checked.IsNull() {
			return fmt.Errorf("tag: checkable booleans cannot be null")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Tag
		if defaults == nil {
			defaults = &config.TagConfig{}
		}
		originalID := p.ID
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("tag: ID and Ref disagree")
			}
			originalID = p.Ref.id
		}
		p.ID, err = control.FieldID(ctx, originalID)
		if err != nil {
			return err
		}
		id, err := resolveID(ctx, p.ID, Ref{}, p.Key, "tag-checkable")
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "tag", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		checked, _, binding, err := control.Resolve(ctx, p.Checked, option.Value[bool]{}, p.Bind, false)
		if err != nil {
			return err
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		style := semanticstyles.MergeStyle(defaults.Style, p.Style)
		selected := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": style})}
		hash, err := tagstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		if err = registerSemantic(ctx, id, selected, "root"); err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		encoded, err := protocol.Marshal("TagConfig", protocol.TagConfig{Kind: "checkable", IconPrefix: settings.IconPrefixCls, Disabled: disabled, Checked: checked, Controlled: true, Binding: binding, OnChange: change, OnClick: click, Events: listeners, CloseEvents: []protocol.DOMListener{}, Semantics: []protocol.SemanticState{selected}})
		if err != nil {
			return err
		}
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["role"] = "checkbox"
		attrs["aria-checked"] = fmt.Sprint(checked)
		attrs["tabindex"] = 0
		if disabled {
			attrs["tabindex"] = -1
			attrs["aria-disabled"] = "true"
		}
		classes := strings.TrimSpace(prefix + " " + prefix + "-checkable " + defaults.Class + " " + p.Class)
		if checked {
			classes += " " + prefix + "-checkable-checked"
		}
		if disabled {
			classes += " " + prefix + "-checkable-disabled"
		}
		var icon templ.Component = templ.NopComponent
		if p.Icon != nil {
			icon = p.Icon(templ.Attributes{}, nil)
			if icon == nil {
				return fmt.Errorf("tag: icon renderer returned nil")
			}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("tag")
		return template(view{Hash: hash, ID: id, StateKey: render.StateKey(p.ID, p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Classes: classes, Config: string(encoded), Kind: "checkable", Attrs: attrs, FieldAttrs: mergeAttrs(control.FieldRoot(ctx), control.FieldAttrs(ctx, p.Attrs)), Content: render.Group(nodes...), Icon: icon, Close: templ.NopComponent, Disabled: disabled, Checked: checked}).Render(control.WithoutField(ctx), w)
	})
}
func mergeAttrs(values ...templ.Attributes) templ.Attributes {
	result := templ.Attributes{}
	for _, attrs := range values {
		for k, v := range attrs {
			result[k] = v
		}
	}
	return result
}
