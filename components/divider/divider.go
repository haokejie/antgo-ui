// Package divider provides horizontal and vertical separators with optional titles.
package divider

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"io"
	"maps"
	"math"
	"reflect"
	"regexp"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/dividerstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type Orientation string
type Placement string
type Variant string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
	Center     Placement   = "center"
	Start      Placement   = "start"
	End        Placement   = "end"
	Left       Placement   = "left"
	Right      Placement   = "right"
	Solid      Variant     = "solid"
	Dashed     Variant     = "dashed"
	Dotted     Variant     = "dotted"
)

// Ref identifies the native separator div, also available through its HTML ID.
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Orientation                     Orientation
	// Type is deprecated; Orientation takes precedence over Vertical and Type.
	Type     Orientation
	Vertical option.Value[bool]
	// HasTitle describes opaque content without executing hidden children.
	// Horizontal defaults to nonempty rendered content; vertical defaults to non-nil Go children.
	// Set it for templ vertical slots or an intentionally empty title fragment.
	HasTitle option.Value[bool]
	// Title preserves scalar and empty-fragment renderability without inspecting
	// rendered HTML. It is exclusive with variadic and templ children.
	Title          content.Node
	TitlePlacement Placement
	// OrientationMargin is deprecated. Numeric strings use pixels; other values are CSS lengths.
	OrientationMargin option.Value[string]
	// OrientationMarginNumber retains the native numeric CSS-length branch.
	// It is exclusive with OrientationMargin, whose strings retain CSS semantics.
	OrientationMarginNumber option.Value[float64]
	Dashed, Plain           bool
	Variant                 Variant
	Size                    config.Size
	ClassNames              semantic.ClassNames
	Styles                  semantic.Styles
	Style                   semantic.Style
	ResolveSemantic         semantic.Resolver
}

type view struct {
	Props                                                                       Props
	ID, Prefix, Theme, CSSVar, Direction, Hash, StateKey, Config, ProviderClass string
	HasTitle, MarginStart, MarginEnd                                            bool
	Semantics                                                                   protocol.SemanticState
	Content                                                                     templ.Component
}

var numericMargin = regexp.MustCompile(`^\d+$`)

// New consumes visible Go and templ children once, in that order. Vertical children are never rendered.
func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		content := append([]templ.Component{}, children...)
		if child := templ.GetChildren(ctx); child != nil {
			v := reflect.ValueOf(child)
			if v.Kind() != reflect.Func || v.Pointer() != reflect.ValueOf(templ.NopComponent).Pointer() {
				content = append(content, child)
			}
		}
		ctx = templ.ClearChildren(ctx)
		p := props
		rawID := p.ID
		if p.Title.IsSet() {
			if len(content) != 0 {
				return fmt.Errorf("divider: Title and children are mutually exclusive")
			}
			if err := p.Title.Validate(); err != nil {
				return err
			}
			content = append(content, contents.Render(p.Title, nil))
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		if p.Vertical.IsNull() || p.HasTitle.IsNull() || p.OrientationMargin.IsNull() || p.OrientationMarginNumber.IsNull() {
			return fmt.Errorf("divider: null option")
		}
		if p.Type != "" && p.Type != Horizontal && p.Type != Vertical {
			return fmt.Errorf("divider: invalid type %q", p.Type)
		}
		legacyPlacement := Placement(p.Orientation)
		legacyTitle := legacyPlacement == Left || legacyPlacement == Right || legacyPlacement == Start || legacyPlacement == End || legacyPlacement == Center
		if p.Orientation != "" && p.Orientation != Horizontal && p.Orientation != Vertical && !legacyTitle {
			return fmt.Errorf("divider: invalid orientation %q", p.Orientation)
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "divider", p.PrefixCls)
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
				return fmt.Errorf("divider: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "divider", p.Key)
		if err != nil {
			return err
		}
		placement := p.TitlePlacement
		if placement == "" {
			placement = Center
			if legacyTitle {
				placement = legacyPlacement
			}
		}
		if placement != Center && placement != Start && placement != End && placement != Left && placement != Right {
			return fmt.Errorf("divider: invalid title placement %q", placement)
		}
		if placement == Left {
			placement = Start
			if settings.Direction == config.RTL {
				placement = End
			}
		} else if placement == Right {
			placement = End
			if settings.Direction == config.RTL {
				placement = Start
			}
		}
		orientation := p.Orientation
		if orientation != Horizontal && orientation != Vertical {
			orientation = p.Type
			if orientation == "" {
				orientation = Horizontal
			}
			if vertical, ok := p.Vertical.Get(); ok {
				orientation = Horizontal
				if vertical {
					orientation = Vertical
				}
			}
		}
		size := p.Size
		if size == "" {
			size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		if size != "" && size != config.Small && size != config.Medium && size != config.Middle && size != config.Large {
			return fmt.Errorf("divider: invalid size %q", size)
		}
		if p.Variant == "" {
			value, _ := variantcontext.Supported(ctx, settings.DividerVariant, settings.Variant, "solid", "dashed", "dotted")
			p.Variant = Variant(value)
		}
		variant := p.Variant
		if variant != Solid && variant != Dashed && variant != Dotted {
			return fmt.Errorf("divider: invalid variant %q", variant)
		}
		var html bytes.Buffer
		hasTitle, explicitTitle := p.HasTitle.Get()
		if !explicitTitle && p.Title.IsSet() {
			hasTitle, explicitTitle = p.Title.Renderable(), true
		}
		if !explicitTitle && orientation == Vertical {
			for _, child := range children {
				if child != nil {
					hasTitle = true
					break
				}
			}
		}
		if orientation == Horizontal && (!explicitTitle || hasTitle) {
			if err = render.Group(content...).Render(ctx, &html); err != nil {
				return err
			}
			if !explicitTitle {
				hasTitle = html.Len() > 0
			}
		}
		p.Orientation, p.TitlePlacement, p.Size = orientation, placement, size
		semanticProps := cloneProps(p)
		semanticProps.ID = rawID
		defaults := settings.Divider
		if defaults == nil {
			defaults = &semantic.Config{}
		}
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
		for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(slots, "root", "rail", "content"); err != nil {
				return err
			}
		}
		margin, marginSet := p.OrientationMargin.Get()
		if n, ok := p.OrientationMarginNumber.Get(); ok {
			if marginSet || math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
				return fmt.Errorf("divider: invalid or conflicting numeric orientation margin")
			}
			margin, marginSet = themeengine.NumberString(n)+"px", true
		}
		marginStart, marginEnd := marginSet && placement == Start, marginSet && placement == End
		if marginSet && numericMargin.MatchString(margin) {
			margin += "px"
		}
		marginStyle := semantic.Style{}
		if marginStart {
			marginStyle["margin-inline-start"] = margin
		}
		if marginEnd {
			marginStyle["margin-inline-end"] = margin
		}
		rootStyle := semanticstyles.OrderedStyle("root", defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"])
		railStyle := semanticstyles.OrderedStyle("rail", defaults.Styles["rail"], provider.Styles["rail"], p.Styles["rail"], local.Styles["rail"])
		// With no title the root is also the rail. Preserve the rail object's
		// original declaration positions before the final ordinary Style.
		if !hasTitle {
			rootStyle = semanticstyles.MergeOrderedStyles("root", rootStyle, railStyle)
		}
		rootStyle = semanticstyles.MergeOrderedStyles("root", rootStyle, semanticstyles.OrderedStyle("root", p.Style))
		ordered := []protocol.SemanticStyle{
			rootStyle,
			railStyle,
			semanticstyles.OrderedStyle("content", marginStyle, defaults.Styles["content"], provider.Styles["content"], p.Styles["content"], local.Styles["content"]),
		}
		selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: ordered}
		states := []protocol.SemanticState{selected}
		if err = semanticstyles.Validate(states, "root", "rail", "content"); err != nil {
			return err
		}
		css, err := semanticstyles.DirectCSSPriority(id, states, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := []protocol.DevWarning{}
		warnTitle := hasTitle
		if p.Title.IsSet() {
			warnTitle = p.Title.Truthy()
		}
		if warnTitle && orientation == Vertical {
			warnings = append(warnings, devwarning.Add(ctx, "Divider", "usage", "`children` not working in `vertical` mode.", strict)...)
		}
		if legacyTitle {
			warnings = append(warnings, devwarning.Add(ctx, "Divider", "usage", "`orientation` is used for direction, please use `titlePlacement` replace this", strict)...)
		}
		if p.Type != "" {
			warnings = append(warnings, devwarning.Add(ctx, "Divider", "deprecated", "`type` is deprecated. Please use `orientation` instead.", strict)...)
		}
		if marginSet {
			warnings = append(warnings, devwarning.Add(ctx, "Divider", "deprecated", "`orientationMargin` is deprecated. Please use `styles.content.margin` instead.", strict)...)
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		// HTTP fragments mount through the runtime. The preserved component's
		// first-mount mode is projected before its hook activates, so an SSR
		// fragment must not eagerly introduce a contradictory structural hook.
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(dividerstyles.ID(prefix, hash, settings.CSSVar.Prefix), dividerstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		descriptor := protocol.DividerConfig{Semantics: states, HashClass: hash, ZeroRuntime: zero}
		if len(warnings) > 0 {
			descriptor.Warnings = warnings
		}
		encoded, err := protocol.Marshal("DividerConfig", descriptor)
		if err != nil {
			return err
		}
		scope.Require("divider")
		return template(view{Props: p, ID: id, ProviderClass: defaults.Class, StateKey: render.StateKey(p.ID, p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Direction: string(settings.Direction), Config: string(encoded), HasTitle: hasTitle, MarginStart: marginStart, MarginEnd: marginEnd, Semantics: selected, Content: templ.Raw(html.String())}).Render(ctx, w)
	})
}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = maps.Clone(p.Styles)
	for part, style := range p.Styles {
		p.Styles[part] = maps.Clone(style)
	}
	p.Style = maps.Clone(p.Style)
	return p
}

func (v view) attrs() templ.Attributes {
	attrs := maps.Clone(v.Props.Attrs)
	delete(attrs, "role") // The native component always publishes role=separator.
	return attrs
}

func (v view) callerClasses() string {
	classes := []string{v.ProviderClass, v.Props.Class, v.Props.RootClass, v.Semantics.ClassNames["root"]}
	if !v.HasTitle {
		classes = append(classes, v.Semantics.ClassNames["rail"])
	}
	return strings.Join(classes, " ")
}

// Styles explicitly loads the built static default-prefix stylesheet. Pair it
// with theme.Config.ZeroRuntime; components never implicitly load it.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("divider-static")
		return nil
	})
}
func (v view) rootClasses(hash, cssVar string) string {
	p := v.Props
	return templ.Classes(v.Prefix, v.ProviderClass, hash, cssVar, v.Prefix+"-"+string(p.Orientation),
		templ.KV(v.Prefix+"-with-text", v.HasTitle), templ.KV(v.Prefix+"-with-text-"+string(p.TitlePlacement), v.HasTitle),
		templ.KV(v.Prefix+"-dashed", p.Dashed), templ.KV(v.Prefix+"-"+string(p.Variant), p.Variant != "" && p.Variant != Solid),
		templ.KV(v.Prefix+"-plain", p.Plain), templ.KV(v.Prefix+"-rtl", v.Direction == "rtl"),
		templ.KV(v.Prefix+"-sm", p.Size == config.Small), templ.KV(v.Prefix+"-md", p.Size == config.Middle || p.Size == config.Medium),
		templ.KV(v.Prefix+"-no-default-orientation-margin-start", v.MarginStart), templ.KV(v.Prefix+"-no-default-orientation-margin-end", v.MarginEnd),
		templ.KV(v.Prefix+"-rail", !v.HasTitle), templ.KV(v.Semantics.ClassNames["rail"], !v.HasTitle), p.Class, p.RootClass, v.Semantics.ClassNames["root"]).String()
}
