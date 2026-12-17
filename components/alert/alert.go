// Package alert provides status messages with actions and dismiss animation.
package alert

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/alertstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strings"
)

type Type string
type Variant = config.AlertVariant

const (
	Success  Type    = "success"
	Info     Type    = "info"
	Warning  Type    = "warning"
	Error    Type    = "error"
	Outlined Variant = "outlined"
	Filled   Variant = "filled"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type CloseConfig struct {
	Icon       content.Node
	Disabled   bool
	Attrs      templ.Attributes
	OnClose    event.Binding[event.DOMEvent]
	AfterClose event.Binding[struct{}]
}
type Props struct {
	Role                                      option.Value[string]
	ID, Class, RootClass, PrefixCls           string
	Key                                       key.Value
	Ref                                       Ref
	Attrs                                     templ.Attributes
	Type                                      Type
	Variant                                   Variant
	Title, Message, Description, Icon, Action content.Node
	Banner                                    bool
	ShowIcon                                  option.Value[bool]
	Closable                                  option.Value[bool]
	Close                                     *CloseConfig
	// Deprecated aliases retain the fixed upstream priority.
	CloseText, CloseIcon                content.Node
	OnClose                             event.Binding[event.DOMEvent]
	AfterClose                          event.Binding[struct{}]
	Events, CloseEvents                 event.DOMEvents
	OnClick, OnMouseEnter, OnMouseLeave event.Binding[event.DOMEvent]
	ClassNames                          semantic.ClassNames
	Styles                              semantic.Styles
	Style                               semantic.Style
	ResolveSemantic                     semantic.Resolver
}
type view struct {
	Hash                                                                                string
	CallerClass                                                                         string
	Role                                                                                option.Value[string]
	ID, Controller, StateKey, Prefix, Theme, CSSVar, Lang, Classes, Config              string
	Type                                                                                Type
	Variant                                                                             Variant
	Attrs, CloseAttrs                                                                   templ.Attributes
	HasTitle, HasDescription, HasAction, ShowIcon, Closable, CloseDisabled, Banner, RTL bool
	Title, Description, Action, Icon, CloseIcon                                         templ.Component
	Semantics                                                                           protocol.SemanticState
}

var parts = []string{"root", "icon", "section", "title", "description", "actions", "close"}

func truth(n content.Node) bool {
	switch n.Kind() {
	case "", "null":
		return false
	case "bool":
		return n.BoolValue()
	case "text":
		return n.TextValue() != ""
	case "number":
		return n.NumberValue() != 0
	default:
		return true
	}
}
func nullish(a, b content.Node) content.Node {
	if a.IsNullish() {
		return b
	}
	return a
}
func selectClose(p Props, d *config.AlertConfig) (bool, content.Node, templ.Attributes) {
	enabled := d.Close != nil || d.Closable.Or(false)
	switch {
	case p.Close != nil:
		enabled = true
	case truth(p.CloseText):
		enabled = true
	case p.Closable.IsSet() && !p.Closable.IsNull():
		enabled = p.Closable.Or(false)
	case p.CloseIcon.IsSet() && !p.CloseIcon.IsNullish() && !(p.CloseIcon.Kind() == "bool" && !p.CloseIcon.BoolValue()):
		enabled = true
	}
	icon := d.CloseIcon
	if d.Close != nil && truth(d.Close.Icon) {
		icon = d.Close.Icon
	}
	if p.CloseIcon.IsSet() {
		icon = p.CloseIcon
	}
	if truth(p.CloseText) {
		icon = p.CloseText
	}
	if p.Close != nil && truth(p.Close.Icon) {
		icon = p.Close.Icon
	}
	attrs := templ.Attributes{}
	if p.Close != nil {
		attrs = maps.Clone(p.Close.Attrs)
	} else if (!p.Closable.IsSet() || p.Closable.IsNull()) && d.Close != nil {
		for k, v := range d.Close.Attrs {
			attrs[k] = v
		}
	}
	return enabled, icon, attrs
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.CloseEvents = slices.Clone(p.CloseEvents)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		styles := make(semantic.Styles, len(p.Styles))
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	p.Style = maps.Clone(p.Style)
	if p.Close != nil {
		c := *p.Close
		c.Attrs = maps.Clone(c.Attrs)
		p.Close = &c
	}
	return p
}
func New(props Props) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		ctx = templ.ClearChildren(ctx) // Alert has named slots; native children are not rendered.
		if p.Close != nil && p.Closable.IsSet() {
			return fmt.Errorf("alert: Close and Closable are mutually exclusive")
		}

		if p.Type != "" && p.Type != Success && p.Type != Info && p.Type != Warning && p.Type != Error {
			return fmt.Errorf("alert: invalid type")
		}
		if p.Variant != "" && p.Variant != Outlined && p.Variant != Filled {
			return fmt.Errorf("alert: invalid variant")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "dir", "lang", "role"); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if p.Close != nil {
			for k := range p.Close.Attrs {
				if !strings.HasPrefix(k, "aria-") && !strings.HasPrefix(k, "data-") {
					return fmt.Errorf("alert: close attributes must be aria/data")
				}
			}
			if err = render.Attributes(p.Close.Attrs); err != nil {
				return err
			}
		}
		for _, n := range []content.Node{p.Title, p.Message, p.Description, p.Action, p.Icon, p.CloseText, p.CloseIcon} {
			if err = n.Validate(); err != nil {
				return err
			}
		}
		if p.Close != nil {
			if err = p.Close.Icon.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Alert
		if defaults == nil {
			defaults = &config.AlertConfig{}
		}
		prefix, err := config.Prefix(ctx, "alert", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("alert: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		stable := p.ID
		id, err := scope.InstanceID(ctx, p.ID, "alert", p.Key)
		if err != nil {
			return err
		}
		controller := id + "-controller"
		if err = scope.ClaimID(controller); err != nil {
			return err
		}
		if p.Type == "" {
			p.Type = Info
			if p.Banner {
				p.Type = Warning
			}
		}
		if p.Variant == "" {
			value, _ := variantcontext.Supported(ctx, string(defaults.Variant), settings.Variant, "outlined", "filled")
			p.Variant = Variant(value)
		}
		show := p.ShowIcon.Or(p.Banner)
		if p.ShowIcon.IsNull() {
			show = false
		}
		enabled, closeIcon, closeAttrs := selectClose(p, defaults)
		semanticProps := cloneProps(p)
		semanticProps.PrefixCls = prefix
		semanticProps.ShowIcon = p.ShowIcon
		if p.Banner && !p.ShowIcon.IsSet() {
			semanticProps.ShowIcon = option.Some(true)
		}
		semanticProps.Closable = option.Some(enabled)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(semanticProps)})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(semanticProps)}))
		}
		for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(s, parts...); err != nil {
				return err
			}
		}
		styles := semantic.Styles{}
		for _, part := range parts {
			styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
		}
		styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
		selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
		if err = semanticstyles.Validate([]protocol.SemanticState{selected}, parts...); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, []protocol.SemanticState{selected})
		if err != nil {
			return err
		}
		hash, err := alertstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		allEvents := slices.Clone(p.Events)
		for _, entry := range []struct {
			kind    event.DOMType
			binding event.Binding[event.DOMEvent]
		}{{"click", p.OnClick}, {event.MouseEnter, p.OnMouseEnter}, {event.MouseLeave, p.OnMouseLeave}} {
			if entry.binding.IsSet() {
				allEvents = append(allEvents, event.DOMListener{Type: entry.kind, Binding: entry.binding})
			}
		}
		listeners, err := control.DOMEvents(ctx, allEvents)
		if err != nil {
			return err
		}
		closeEvents, err := control.DOMEvents(ctx, p.CloseEvents)
		if err != nil {
			return err
		}
		onClose, afterClose := p.OnClose, p.AfterClose
		disabled := false
		if p.Close != nil {
			disabled = p.Close.Disabled
			if p.Close.OnClose.IsSet() {
				onClose = p.Close.OnClose
			}
			if p.Close.AfterClose.IsSet() {
				afterClose = p.Close.AfterClose
			}
		}
		closeBinding, err := control.Event(ctx, onClose)
		if err != nil {
			return err
		}
		afterBinding, err := control.Event(ctx, afterClose)
		if err != nil {
			return err
		}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := []protocol.DevWarning{}
		for _, v := range []struct {
			present  bool
			old, new string
		}{{p.CloseText.IsSet(), "closeText", "closable.closeIcon"}, {p.Message.IsSet(), "message", "title"}} {
			if v.present {
				warnings = append(warnings, devwarning.Add(ctx, "Alert", "deprecated", "`"+v.old+"` is deprecated. Please use `"+v.new+"` instead.", strict)...)
			}
		}
		wire := protocol.AlertConfig{IconPrefix: settings.IconPrefixCls, Closable: enabled, CloseDisabled: disabled, Events: listeners, CloseEvents: closeEvents, Semantics: []protocol.SemanticState{selected}, OnClose: closeBinding, AfterClose: afterBinding, Warnings: warnings}
		encoded, err := protocol.Marshal("AlertConfig", wire)
		if err != nil {
			return err
		}
		title := nullish(p.Title, p.Message)
		hasDescription := p.Description.Renderable()
		classes := templ.Classes(prefix, prefix+"-"+string(p.Type), prefix+"-"+string(p.Variant), defaults.Class, p.Class, p.RootClass, selected.ClassNames["root"], templ.KV(prefix+"-with-description", hasDescription), templ.KV(prefix+"-no-icon", !show), templ.KV(prefix+"-banner", p.Banner), templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		icon := p.Icon
		if icon.IsNullish() {
			switch p.Type {
			case Success:
				icon = defaults.SuccessIcon
			case Info:
				icon = defaults.InfoIcon
			case Warning:
				icon = defaults.WarningIcon
			case Error:
				icon = defaults.ErrorIcon
			}
		}
		var iconView templ.Component = contents.Render(icon, nil)
		if icon.IsNullish() {
			iconView = statusIcon(p.Type)
		}
		var closeView templ.Component = contents.Render(closeIcon, nil)
		if !closeIcon.IsSet() || closeIcon.Kind() == "bool" && closeIcon.BoolValue() {
			closeView = closeGlyph()
		}
		scope.Require("alert")
		return template(view{Hash: hash, CallerClass: templ.Classes(defaults.Class, p.Class, p.RootClass, selected.ClassNames["root"]).String(), Role: p.Role, ID: id, Controller: controller, StateKey: render.StateKey(stable, p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Classes: classes, Banner: p.Banner, RTL: settings.Direction == config.RTL, Config: string(encoded), Attrs: p.Attrs, CloseAttrs: closeAttrs, Type: p.Type, Variant: p.Variant, HasTitle: title.Renderable(), HasDescription: hasDescription, HasAction: p.Action.Renderable(), ShowIcon: show, Closable: enabled, CloseDisabled: disabled, Title: contents.Render(title, nil), Description: contents.Render(p.Description, nil), Action: contents.Render(p.Action, nil), Icon: iconView, CloseIcon: closeView, Semantics: selected}).Render(ctx, w)
	})
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return alertstyles.Sheet.Styles(prefixes...)
}
