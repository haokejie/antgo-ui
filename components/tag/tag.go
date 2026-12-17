// Package tag provides Tag, the controlled CheckableTag, and typed selection groups.
package tag

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/tagstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"maps"
	"slices"
	"strings"
)

type Variant = config.TagVariant

const (
	Filled   Variant = "filled"
	Solid    Variant = "solid"
	Outlined Variant = "outlined"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

// Icon is an explicit native-root renderer. It forwards semantic attributes to
// the actual span/SVG, without parsing or wrapping opaque Go HTML.
type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events, CloseEvents             event.DOMEvents
	Color                           option.Value[string]
	Variant                         Variant
	Bordered, Disabled, Closable    option.Value[bool]
	Href, Target                    string
	Icon, CloseRenderer             element.Renderer
	HasContent                      option.Value[bool]
	Content, CloseIcon              content.Node
	CloseAttrs                      templ.Attributes
	CancelClose                     bool
	HasAnchorChild                  bool
	CancelCloseWhen                 state.Condition
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
	OnClick, OnClose                event.Binding[event.DOMEvent]
}

var presetColors = []string{"blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "lime", "gold"}
var statusColors = []string{"success", "processing", "error", "default", "warning"}

type view struct {
	Hash                                                                                           string
	ID, StateKey, Prefix, Theme, CSSVar, Lang, Classes, Config, Kind, Variant, Color, ContentClass string
	Attrs, FieldAttrs                                                                              templ.Attributes
	Content, Icon, Close                                                                           templ.Component
	HasIcon, HasContent, Disabled, Checked, HasHref, RTL                                           bool
	Href, Target                                                                                   string
}

func validVariant(value string) bool {
	return value == "" || value == "filled" || value == "solid" || value == "outlined"
}
func resolveID(ctx context.Context, id string, ref Ref, k key.Value, kind string) (string, error) {
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", fmt.Errorf("tag: ID and Ref disagree")
		}
		id = ref.id
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", err
	}
	return scope.InstanceID(ctx, id, kind, k)
}
func partAttrs(id, part, class string) templ.Attributes {
	return templ.Attributes{"class": class, "data-antgo-semantic-part": part, "data-antgo-semantic-part-owner": id, "data-antgo-reset": "false"}
}
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		if p.CloseRenderer != nil && p.CloseIcon.IsSet() {
			return fmt.Errorf("tag: close content and renderer are mutually exclusive")
		}
		var attrErr error
		p.Attrs, attrErr = render.NativeAttributes(p.Attrs)
		if attrErr != nil {
			return attrErr
		}
		p.CloseAttrs, attrErr = render.NativeAttributes(p.CloseAttrs)
		if attrErr != nil {
			return attrErr
		}
		if _, err := render.NativeAttributes(templ.Attributes{"href": p.Href}); err != nil {
			return err
		}
		ctx, nodes := render.Children(ctx, children)
		if err := render.Attributes(p.Attrs, "id", "class", "style", "dir", "lang", "href", "target"); err != nil {
			return err
		}
		if err := render.Attributes(p.CloseAttrs, "class", "style", "role", "tabindex", "aria-disabled"); err != nil {
			return err
		}
		for _, v := range []option.Value[bool]{p.Bordered, p.Disabled} {
			if v.IsNull() {
				return fmt.Errorf("tag: boolean prop cannot be null")
			}
		}
		if !validVariant(string(p.Variant)) {
			return fmt.Errorf("tag: invalid variant")
		}
		if err := p.Content.Validate(); err != nil {
			return err
		}
		if err := p.CloseIcon.Validate(); err != nil {
			return err
		}
		if p.HasContent.IsNull() {
			return fmt.Errorf("tag: HasContent cannot be null")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Tag
		if defaults == nil {
			defaults = &config.TagConfig{}
		}
		id, err := resolveID(ctx, p.ID, p.Ref, p.Key, "tag")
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
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		originalColor := p.Color.Or("")
		color := originalColor
		inverse := strings.HasSuffix(color, "-inverse")
		variant := string(p.Variant)
		if variant == "" {
			switch {
			case inverse:
				variant = "solid"
			case p.Bordered.IsSet() && !p.Bordered.Or(true):
				variant = "filled"
			default:
				variant, _ = variantcontext.Supported(ctx, string(defaults.Variant), settings.Variant, "filled", "solid", "outlined")
			}
		}
		if inverse {
			color = strings.Replace(color, "-inverse", "", 1)
		}
		if !p.Color.IsSet() && variant == "solid" {
			color = "default"
		}
		internal := slices.Contains(presetColors, color) || slices.Contains(statusColors, color)
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		if !p.Color.IsNull() && (p.Color.IsSet() || variant == "solid") {
			p.Color = option.Some(color)
		}
		p.Variant = Variant(variant)
		p.Disabled = option.Some(disabled)
		custom := semantic.Style{}
		if !internal && color != "" && !disabled {
			raw, err := themeengine.TagColorStyle(originalColor, variant)
			if err != nil {
				return err
			}
			for name, v := range raw {
				text, ok := v.(string)
				if !ok {
					return fmt.Errorf("tag: invalid color declaration")
				}
				custom[name] = text
			}
		}
		selected, err := resolveSemantic(ctx, id, defaults.Config, func() any { return cloneProps(p) }, p.ClassNames, p.Styles, p.Style, p.ResolveSemantic, custom, "root", "icon", "content", "close")
		if err != nil {
			return err
		}
		hash, err := tagstyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		if err = registerSemantic(ctx, id, selected, "root", "icon", "content", "close"); err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		closeEvents, err := control.DOMEvents(ctx, p.CloseEvents)
		if err != nil {
			return err
		}
		click, err := control.Event(ctx, p.OnClick)
		if err != nil {
			return err
		}
		onClose, err := control.Event(ctx, p.OnClose)
		if err != nil {
			return err
		}
		cancel, _, err := control.Condition(ctx, p.CancelCloseWhen)
		if err != nil {
			return err
		}
		closeIcon, closeRenderer, closeRef, enabled := selectClose(p, defaults)
		var closeNode templ.Component = templ.NopComponent
		if enabled {
			attrs := partAttrs(id, "close", strings.TrimSpace(prefix+"-close-icon "+selected.ClassNames["close"]))
			label, err := settings.Locale.Text("global", "close")
			if err != nil {
				return err
			}
			attrs["aria-label"] = label
			for k, v := range defaults.CloseAttrs {
				attrs[k] = v
			}
			for k, v := range p.CloseAttrs {
				attrs[k] = v
			}
			attrs["role"] = "button"
			attrs["tabindex"] = 0
			if disabled {
				attrs["tabindex"] = -1
				attrs["aria-disabled"] = "true"
			}
			if closeRenderer != nil {
				closeNode = closeRenderer(attrs, nil)
			} else if closeRef != (content.Ref{}) {
				closeNode, err = contents.Registry(ctx).RenderRoot(closeRef, attrs)
				if err != nil {
					return err
				}
			} else if !closeIcon.IsSet() {
				closeNode = icons.Icon("close", attrs, closeGlyph())
			} else {
				closeNode = element.HTML("span")(attrs, contents.Render(closeIcon, nil))
			}
			if closeNode == nil {
				return fmt.Errorf("tag: close renderer returned nil")
			}
		}
		var icon templ.Component = templ.NopComponent
		if p.Icon != nil {
			icon = p.Icon(partAttrs(id, "icon", selected.ClassNames["icon"]), nil)
			if icon == nil {
				return fmt.Errorf("tag: icon renderer returned nil")
			}
		}
		body := render.Group(nodes...)
		hasContent := false
		for _, child := range children {
			if child != nil {
				hasContent = true
			}
		}
		if p.Content.IsSet() {
			body = render.Group(contents.Render(p.Content, nil), body)
			hasContent = hasContent || p.Content.Renderable()
		}
		if p.Icon != nil && !hasContent && !p.HasContent.IsSet() {
			var rendered bytes.Buffer
			if err = body.Render(ctx, &rendered); err != nil {
				return err
			}
			hasContent = rendered.Len() > 0
			body = templ.Raw(rendered.String())
		}
		if v, ok := p.HasContent.Get(); ok {
			hasContent = v
		}

		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := []protocol.DevWarning{}
		if p.Bordered.IsSet() && !p.Bordered.Or(true) {
			warnings = append(warnings, devwarning.Add(ctx, "Tag", "deprecated", "`bordered={false}` is deprecated. Please use `variant=\"filled\"` instead.", strict)...)
		}
		if inverse {
			warnings = append(warnings, devwarning.Add(ctx, "Tag", "deprecated", "`color=\"xxx-inverse\"` is deprecated. Please use `variant=\"solid\"` instead.", strict)...)
		}
		wire := protocol.TagConfig{Kind: "tag", Disabled: disabled, Checked: false, Controlled: false, Href: p.Href != "", Wave: p.OnClick.IsSet() || p.HasAnchorChild, CancelClose: p.CancelClose, CancelCloseWhen: cancel, IconPrefix: settings.IconPrefixCls, OnClick: click, OnClose: onClose, Events: listeners, CloseEvents: closeEvents, Semantics: []protocol.SemanticState{selected}, Warnings: warnings}
		encoded, err := protocol.Marshal("TagConfig", wire)
		if err != nil {
			return err
		}
		classes := []string{prefix, defaults.Class, selected.ClassNames["root"], prefix + "-" + variant, p.Class, p.RootClass}
		if internal {
			classes = append(classes, prefix+"-"+color)
		}
		if disabled {
			classes = append(classes, prefix+"-disabled")
		}
		if settings.Direction == config.RTL {
			classes = append(classes, prefix+"-rtl")
		}
		scope.Require("tag")
		return template(view{Hash: hash, ID: id, StateKey: render.StateKey(stableID(p.ID, p.Ref), p.Key), ContentClass: selected.ClassNames["content"], Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Lang: strings.ReplaceAll(settings.Locale.Name(), "_", "-"), Classes: strings.TrimSpace(strings.Join(classes, " ")), Config: string(encoded), Kind: "tag", Variant: variant, Color: color, Attrs: p.Attrs, Content: body, Icon: icon, Close: closeNode, HasIcon: p.Icon != nil, HasContent: hasContent, Disabled: disabled, HasHref: p.Href != "", Href: p.Href, Target: p.Target, RTL: settings.Direction == config.RTL}).Render(ctx, w)
	})
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.CloseAttrs = maps.Clone(p.CloseAttrs)
	p.Events = slices.Clone(p.Events)
	p.CloseEvents = slices.Clone(p.CloseEvents)
	p.ClassNames = semanticstyles.MergeClasses(p.ClassNames)
	p.Style = semanticstyles.MergeStyle(p.Style)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return p
}

func closeCase(closable option.Value[bool], icon content.Node, renderer bool) int {
	truth := closable.Or(false)
	if !truth && (closable.IsSet() && !closable.IsNull() || icon.Kind() == "null" || icon.Kind() == "bool" && !icon.BoolValue()) {
		return -1
	}
	if !truth && !renderer && (icon.Kind() == "" || icon.Kind() == "null") {
		return 0
	}
	return 1
}
func closeValue(icon content.Node) bool {
	return icon.IsSet() && icon.Kind() != "null" && icon.Kind() != "bool"
}
func selectClose(p Props, d *config.TagConfig) (content.Node, element.Renderer, content.Ref, bool) {
	local := closeCase(p.Closable, p.CloseIcon, p.CloseRenderer != nil)
	context := closeCase(d.Closable, d.CloseIcon, d.CloseRenderer != (content.Ref{}))
	if local < 0 || local == 0 && context <= 0 {
		return content.Node{}, nil, content.Ref{}, false
	}
	if p.CloseRenderer != nil {
		return content.Node{}, p.CloseRenderer, content.Ref{}, true
	}
	if closeValue(p.CloseIcon) {
		return p.CloseIcon, nil, content.Ref{}, true
	}
	if context > 0 {
		if d.CloseRenderer != (content.Ref{}) {
			return content.Node{}, nil, d.CloseRenderer, true
		}
		if closeValue(d.CloseIcon) {
			return d.CloseIcon, nil, content.Ref{}, true
		}
	}
	return content.Node{}, nil, content.Ref{}, true
}

func stableID(id string, ref Ref) string {
	if ref.id != "" {
		return ref.id
	}
	return id
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return tagstyles.Sheet.Styles(prefixes...)
}
