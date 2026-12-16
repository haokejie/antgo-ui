// Package empty displays a localized empty state with an illustration and optional footer.
package empty

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/basiccomponentstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

// PresentedImageDefault and PresentedImageSimple preserve the upstream constant
// identity. Rendering SimpleImage as content.View intentionally has no normal class.
func PresentedImageDefault() content.Node { return content.Builtin("empty.default") }
func PresentedImageSimple() content.Node  { return content.Builtin("empty.simple") }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Image, Description              content.Node
	// HasFooter describes opaque Go/templ children, including an empty fragment.
	// Unset uses non-nil explicit Go children or nonempty rendered templ output.
	HasFooter option.Value[bool]
	// ImageStyle is deprecated and has lower priority than all semantic image styles.
	// A non-nil empty map still emits the development deprecation warning.
	ImageStyle      semantic.Style
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
type view struct {
	Props                                              Props
	ID, Prefix, Theme, CSSVar, Direction, Config, Hash string
	Normal, Small, URL, HasDescription, HasFooter      bool
	Src                                                templ.SafeURL
	Alt                                                string
	Image, Description, Footer                         templ.Component
	Semantics                                          protocol.SemanticState
}

// Styles loads structural CSS for ZeroRuntime use with the specified prefixes.
func Styles(prefixes ...string) templ.Component {
	return basiccomponentstyles.Styles("empty", prefixes...)
}

// New consumes selected Go and templ children once; HasFooter=false skips them.
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		slots := append([]templ.Component{}, children...)
		if child := templ.GetChildren(ctx); child != nil {
			slots = append(slots, child)
		}
		ctx = templ.ClearChildren(ctx)
		if err := render.Attributes(p.Attrs, "id", "class", "style", "lang"); err != nil {
			return err
		}
		if p.HasFooter.IsNull() {
			return fmt.Errorf("empty: null HasFooter")
		}
		if err := p.Image.Validate(); err != nil {
			return err
		}
		if err := p.Description.Validate(); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "empty", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		hash, err := basiccomponentstyles.Prepare(ctx, scope, "empty", prefix, settings.CSSVar.Prefix)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("empty: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "empty", p.Key)
		if err != nil {
			return err
		}
		defaults := settings.Empty
		if defaults == nil {
			defaults = &config.EmptyConfig{}
		}
		image := p.Image
		if image.IsNullish() {
			image = defaults.Image
		}
		if image.IsNullish() {
			image = PresentedImageDefault()
		}
		// Validate selected content capabilities and URL before invoking any slot.
		if image.Kind() == "ref" {
			if err = contents.Registry(ctx).Validate(image.Reference()); err != nil {
				return err
			}
		}
		if p.Description.Kind() == "ref" {
			if err = contents.Registry(ctx).Validate(p.Description.Reference()); err != nil {
				return err
			}
		}
		var src templ.SafeURL
		if image.Kind() == "text" {
			src, err = contents.ImageURL(image.TextValue())
			if err != nil {
				return err
			}
		}
		locale, err := settings.Locale.Text("Empty", "description")
		if err != nil {
			return err
		}
		description := p.Description
		if !description.IsSet() {
			description = content.Text(locale)
		}
		alt := "empty"
		if description.Kind() == "text" {
			alt = description.TextValue()
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		// Function semantics always receive raw caller props, before defaults, locale or IDs.
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(props)})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(props)}))
		}
		for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(s, "root", "image", "description", "footer"); err != nil {
				return err
			}
		}
		styles := semantic.Styles{}
		for _, part := range []string{"root", "image", "description", "footer"} {
			styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
		}
		styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
		styles["image"] = semanticstyles.MergeStyle(p.ImageStyle, styles["image"])
		selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
		states := []protocol.SemanticState{selected}
		if err = semanticstyles.Validate(states, "root", "image", "description", "footer"); err != nil {
			return err
		}
		css, err := semanticstyles.DirectCSS(id, states)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		listeners, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		descriptor := protocol.EmptyConfig{Semantics: states, Events: listeners}
		if p.ImageStyle != nil {
			descriptor.Warnings = devwarning.Add(ctx, "Empty", "deprecated", "`imageStyle` is deprecated. Please use `styles.image` instead.", settings.Warning == nil || settings.Warning.Strict.Or(true))
		}
		encoded, err := protocol.Marshal("EmptyConfig", descriptor)
		if err != nil {
			return err
		}
		var footer bytes.Buffer
		hasFooter, explicit := p.HasFooter.Get()
		if !explicit || hasFooter {
			if err = render.Group(slots...).Render(ctx, &footer); err != nil {
				return err
			}
			if !explicit {
				hasFooter = footer.Len() > 0
				for _, child := range children {
					if child != nil {
						hasFooter = true
						break
					}
				}
			}
		}
		builtin := func(name string) templ.Component {
			switch name {
			case "empty.default":
				return DefaultImage()
			case "empty.simple":
				return SimpleImage()
			}
			return nil
		}
		p.Class = strings.TrimSpace(defaults.Class + " " + p.Class)
		classes := strings.Fields(p.Class + " " + p.RootClass + " " + selected.ClassNames["root"])
		small := false
		for _, c := range classes {
			if c == prefix+"-small" {
				small = true
			}
		}
		scope.Require("empty")
		return template(view{Props: p, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Direction: string(settings.Direction), Config: string(encoded), Normal: image.Kind() == "builtin" && image.TextValue() == "empty.simple", Small: small, URL: image.Kind() == "text", Src: src, Alt: alt, HasDescription: description.Renderable(), HasFooter: hasFooter, Image: contents.Render(image, builtin), Description: contents.Render(description, builtin), Footer: templ.Raw(footer.String()), Semantics: selected}).Render(ctx, w)
	})
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ImageStyle = maps.Clone(p.ImageStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	if p.Styles != nil {
		styles := semantic.Styles{}
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	p.Style = maps.Clone(p.Style)
	return p
}
func (v view) rootClasses() string {
	return templ.Classes(v.Prefix, v.Props.Class, v.Props.RootClass, v.Semantics.ClassNames["root"], templ.KV(v.Prefix+"-normal", v.Normal), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl")).String()
}
