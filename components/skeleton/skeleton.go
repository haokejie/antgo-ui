// Package skeleton provides loading placeholders and transparent loaded content.
package skeleton

import (
	"context"
	"fmt"
	"io"
	"maps"
	"reflect"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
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

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Active, Round                   bool
	// Unset displays the skeleton. Explicit false or null renders children without a wrapper.
	Loading option.Value[bool]
	// Slots accept bool or their corresponding configuration struct. Nil means omitted.
	Avatar, Title, Paragraph any
	ClassNames               semantic.ClassNames
	Styles                   semantic.Styles
	Style                    semantic.Style
	ResolveSemantic          semantic.Resolver
}

// AvatarConfig configures the avatar inside New. Style is ignored by the pinned
// upstream: use Props.Styles["avatar"] instead. Class can explicitly clear a semantic class.
type AvatarConfig struct {
	PrefixCls string
	Class     option.Value[string]
	Size      any
	Shape     string
	Style     semantic.Style
}
type TitleConfig struct {
	PrefixCls string
	Class     option.Value[string]
	Width     any
	Style     semantic.Style
}
type ParagraphConfig struct {
	PrefixCls string
	Class     option.Value[string]
	Rows      option.Value[int]
	// A scalar applies only to the last row. An array/slice addresses individual rows.
	Width any
	Style semantic.Style
}

// ElementProps describes independent placeholders. Style applies to content,
// Styles["root"] to the outer div. Provider Skeleton semantics apply only to New.
type ElementProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Active, Block                   bool
	// Avatar also accepts a finite numeric pixel size. Button/Input accept presets only.
	Size       any
	Shape      string
	ClassNames semantic.ClassNames
	Styles     semantic.Styles
	Style      semantic.Style
}

type view struct {
	ID, Prefix, Theme, CSSVar, Config, Class, Kind, Hash         string
	Attrs                                                        templ.Attributes
	Active, Round, Block, RTL, HasAvatar, HasTitle, HasParagraph bool
	AvatarClass, TitleClass, ParagraphClass                      string
	AvatarStyled, TitleStyled, ParagraphStyled                   bool
	Size, Shape                                                  string
	AvatarPrefix, AvatarStyleSize, AvatarStyleShape              string
	Consumer, AvatarBox, TitleBox, ParagraphBox                  bool
	Rows                                                         int
	Semantics                                                    protocol.SemanticState
	Children                                                     templ.Component
}

var mainParts = []string{"root", "header", "section", "avatar", "title", "paragraph"}

// Styles loads structural CSS for ZeroRuntime use with the specified prefixes.
func Styles(prefixes ...string) templ.Component {
	return basiccomponentstyles.Styles("skeleton", prefixes...)
}

func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		slots := append([]templ.Component{}, children...)
		slots = append(slots, templ.GetChildren(ctx))
		ctx = templ.ClearChildren(ctx)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "skeleton", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("skeleton")
		consumer, err := configuration.TokenConsumer(ctx, "Skeleton")
		if err != nil {
			return err
		}
		defaults := settings.Skeleton
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		merged := cloneProps(p)
		if merged.Avatar == nil {
			merged.Avatar = false
		}
		if merged.Title == nil {
			merged.Title = true
		}
		if merged.Paragraph == nil {
			merged.Paragraph = true
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(merged)})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(merged)}))
		}
		for _, value := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(value, mainParts...); err != nil {
				return err
			}
		}
		// Hooks and semantic resolution run even for loaded content; hidden child bodies do not.
		if p.Loading.IsSet() && !p.Loading.Or(false) {
			if consumer {
				if err := configuration.TokenConsumerComment(ctx, w, "Skeleton"); err != nil {
					return err
				}
			}
			return render.Group(slots...).Render(ctx, w)
		}
		hasAvatar, avatar, err := avatarOption(p.Avatar)
		if err != nil {
			return err
		}
		hasTitle, title, err := titleOption(p.Title)
		if err != nil {
			return err
		}
		hasParagraph, paragraph, err := paragraphOption(p.Paragraph)
		if err != nil {
			return err
		}
		styles := semantic.Styles{}
		for _, part := range mainParts {
			styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
		}
		styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
		classes := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
		v := view{Consumer: consumer, Prefix: prefix, Attrs: p.Attrs, Active: p.Active, Round: p.Round, RTL: settings.Direction == config.RTL, Kind: "main", HasAvatar: hasAvatar, HasTitle: hasTitle, HasParagraph: hasParagraph, CSSVar: settings.CSSVar.Key}
		warnings := []protocol.DevWarning{}
		if hasAvatar {
			size := avatar.Size
			if size == nil {
				size = "large"
			}
			v.Shape = avatar.Shape
			if v.Shape == "" {
				v.Shape = "circle"
				if hasTitle && !hasParagraph {
					v.Shape = "square"
				}
			}
			if v.Shape != "circle" && v.Shape != "square" {
				return fmt.Errorf("skeleton: invalid avatar shape %q", v.Shape)
			}
			var numeric semantic.Style
			v.Size, numeric, err = elementSize(size, true)
			if err != nil {
				return err
			}
			styles["avatar"] = semanticstyles.MergeStyle(numeric, styles["avatar"])
			v.AvatarPrefix, err = nestedPrefix(ctx, prefix, "avatar", avatar.PrefixCls)
			if err != nil {
				return err
			}
			v.AvatarClass, v.AvatarStyled = slotClass(prefix+"-avatar", v.AvatarPrefix, classes["avatar"], avatar.Class)
			names := strings.Fields(v.avatarClasses())
			if slices.Contains(names, prefix+"-avatar-lg") {
				v.AvatarStyleSize = "large"
			}
			if slices.Contains(names, prefix+"-avatar-sm") {
				v.AvatarStyleSize = "small"
			}
			if slices.Contains(names, prefix+"-avatar-circle") {
				v.AvatarStyleShape = "circle"
			}
			v.AvatarBox = commonBox(prefix, v.avatarClasses())
			if v.Size == "default" {
				warnings = sizeWarning(ctx, settings.Warning)
			}
		}
		if hasTitle {
			width := title.Width
			if width == nil && hasParagraph {
				width = "38%"
				if hasAvatar {
					width = "50%"
				}
			}
			style, err := widthStyle(width)
			if err != nil {
				return err
			}
			styles["title"] = semanticstyles.MergeStyle(style, styles["title"])
			titlePrefix, err := nestedPrefix(ctx, prefix, "title", title.PrefixCls)
			if err != nil {
				return err
			}
			v.TitleClass, v.TitleStyled = slotClass(prefix+"-title", titlePrefix, classes["title"], title.Class)
			v.TitleBox = commonBox(prefix, v.TitleClass)
		}
		if hasParagraph {
			rows := 2
			if !hasAvatar && hasTitle {
				rows = 3
			}
			if paragraph.Rows.IsSet() {
				rows = paragraph.Rows.Or(0)
			}
			if rows < 0 {
				rows = 0
			} // Array.from({length: negative}) has no rows.
			v.Rows = rows
			width := paragraph.Width
			if width == nil && (!hasAvatar || !hasTitle) {
				width = "61%"
			}
			for i := 0; i < rows; i++ {
				rowWidth := any(nil)
				if width != nil {
					value := reflect.ValueOf(width)
					if value.Kind() == reflect.Slice || value.Kind() == reflect.Array {
						if i < value.Len() {
							rowWidth = value.Index(i).Interface()
						}
					} else if i == rows-1 {
						rowWidth = width
					}
				}
				style, err := widthStyle(rowWidth)
				if err != nil {
					return err
				}
				styles[fmt.Sprintf("row-%d", i)] = style
			}
			paragraphPrefix, err := nestedPrefix(ctx, prefix, "paragraph", paragraph.PrefixCls)
			if err != nil {
				return err
			}
			v.ParagraphClass, v.ParagraphStyled = slotClass(prefix+"-paragraph", paragraphPrefix, classes["paragraph"], paragraph.Class)
			v.ParagraphBox = commonBox(prefix, v.ParagraphClass)
		}
		v.Class = strings.TrimSpace(classes["root"] + " " + defaults.Class + " " + p.Class + " " + p.RootClass)
		v.Semantics = protocol.SemanticState{Key: "static", ClassNames: classes, Styles: semanticstyles.EncodeStyles(styles)}
		return finish(ctx, w, p.ID, p.Ref, p.Key, v, warnings)
	})
}

func Avatar(p ElementProps) templ.Component { return element("avatar", p) }
func Button(p ElementProps) templ.Component { return element("button", p) }
func Input(p ElementProps) templ.Component  { return element("input", p) }
func Image(p ElementProps) templ.Component  { return element("image", p) }
func Node(p ElementProps, children ...templ.Component) templ.Component {
	return element("node", p, children...)
}

func element(kind string, props ElementProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := props
		p.Attrs = maps.Clone(p.Attrs)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "skeleton", p.PrefixCls)
		if err != nil {
			return err
		}
		consumer, err := configuration.TokenConsumer(ctx, "Skeleton")
		if err != nil {
			return err
		}
		v := view{Consumer: consumer, Kind: kind, Prefix: prefix, Attrs: p.Attrs, Active: p.Active, Block: p.Block, CSSVar: settings.CSSVar.Key}
		if kind != "button" && kind != "input" && p.Block {
			return fmt.Errorf("skeleton: block is only supported by Button/Input")
		}
		if (kind == "node" || kind == "image") && (p.Size != nil || p.Shape != "") {
			return fmt.Errorf("skeleton: Node/Image do not accept size or shape")
		}
		if kind == "input" && p.Shape != "" {
			return fmt.Errorf("skeleton: Input does not accept shape")
		}
		if kind == "avatar" && p.Shape != "" && p.Shape != "circle" && p.Shape != "square" {
			return fmt.Errorf("skeleton: invalid avatar shape")
		}
		if kind == "button" && p.Shape != "" && !slices.Contains([]string{"circle", "round", "square", "default"}, p.Shape) {
			return fmt.Errorf("skeleton: invalid button shape")
		}
		v.Shape = p.Shape
		if kind == "avatar" && v.Shape == "" {
			v.Shape = "circle"
		}
		if err = semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, "root", "content"); err != nil {
			return err
		}
		styles := semantic.Styles{"root": semanticstyles.MergeStyle(p.Styles["root"]), "content": semanticstyles.MergeStyle(p.Styles["content"], p.Style)}
		warnings := []protocol.DevWarning{}
		if kind == "avatar" || kind == "button" || kind == "input" {
			if p.Size == nil {
				v.Size = string(settings.ComponentSize)
			} else {
				var numeric semantic.Style
				v.Size, numeric, err = elementSize(p.Size, kind == "avatar")
				if err != nil {
					return err
				}
				styles["content"] = semanticstyles.MergeStyle(numeric, styles["content"])
			}
			if v.Size == "default" {
				warnings = sizeWarning(ctx, settings.Warning)
			}
		}
		v.Class = strings.TrimSpace(p.ClassNames["root"] + " " + p.Class + " " + p.RootClass)
		v.Semantics = protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(p.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
		if kind == "node" {
			slots := append([]templ.Component{}, children...)
			slots = append(slots, templ.GetChildren(ctx))
			v.Children = render.Group(slots...)
		}
		return finish(templ.ClearChildren(ctx), w, p.ID, p.Ref, p.Key, v, warnings)
	})
}

func finish(ctx context.Context, w io.Writer, id string, ref Ref, keyValue key.Value, v view, warnings []protocol.DevWarning) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	if ref.id != "" {
		if id != "" && id != ref.id {
			return fmt.Errorf("skeleton: ID and Ref disagree")
		}
		id = ref.id
	}
	v.ID, err = scope.InstanceID(ctx, id, "skeleton", keyValue)
	if err != nil {
		return err
	}
	v.Theme, err = render.ThemeID(ctx)
	if err != nil {
		return err
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return err
	}
	hash, publishStyle, err := basiccomponentstyles.PrepareDeferred(ctx, scope, "skeleton", v.Prefix, settings.CSSVar.Prefix)
	if err != nil {
		return err
	}
	v.Hash = hash
	parts := []string{"root", "content"}
	if v.Kind == "main" {
		parts = slices.Clone(mainParts)
		for i := 0; i < v.Rows; i++ {
			parts = append(parts, fmt.Sprintf("row-%d", i))
		}
	}
	states := []protocol.SemanticState{v.Semantics}
	if err = semanticstyles.Validate(states, parts...); err != nil {
		return err
	}
	css, err := semanticstyles.OwnedCSS(v.ID, states)
	if err != nil {
		return err
	}
	if err = scope.RegisterStyle(semanticstyles.ID(v.ID), v.ID, css); err != nil {
		return err
	}
	encoded, err := protocol.Marshal("SkeletonConfig", protocol.SkeletonConfig{Kind: v.Kind, Rows: v.Rows, Active: v.Active, Semantics: states, Warnings: warnings})
	if err != nil {
		return err
	}
	v.Config = string(encoded)
	scope.Require("skeleton")
	if err := template(v).Render(ctx, w); err != nil {
		return err
	}
	// The pinned style hook registers descendants first. Equal-specificity
	// active and base rules depend on this order across variable prefixes.
	return publishStyle()
}

func elementSize(value any, numeric bool) (string, semantic.Style, error) {
	if value != nil && reflect.ValueOf(value).Kind() == reflect.String {
		s := reflect.ValueOf(value).String()
		if slices.Contains([]string{"small", "medium", "middle", "large", "default"}, s) {
			return s, nil, nil
		}
		return "", nil, fmt.Errorf("skeleton: invalid size %q", s)
	}
	if !numeric {
		return "", nil, fmt.Errorf("skeleton: Button/Input size requires preset")
	}
	s, set, err := semanticstyles.Scalar(value, "px")
	if err != nil || !set {
		return "", nil, fmt.Errorf("skeleton: invalid numeric avatar size: %v", err)
	}
	return "", semantic.Style{"width": s, "height": s, "line-height": s}, nil
}
func widthStyle(value any) (semantic.Style, error) {
	s, set, err := semanticstyles.Scalar(value, "px")
	if err != nil {
		return nil, fmt.Errorf("skeleton: invalid width: %w", err)
	}
	result := semantic.Style{}
	if set {
		result["width"] = s
	}
	return result, nil
}
func slotClass(expected, prefix, inherited string, local option.Value[string]) (string, bool) {
	if prefix == "" {
		prefix = expected
	}
	class := inherited
	if local.IsSet() {
		class = local.Or("")
	}
	styled := slices.Contains(strings.Fields(prefix+" "+class), expected)
	return strings.TrimSpace(prefix + " " + class), styled
}
func sizeWarning(ctx context.Context, warning *config.WarningConfig) []protocol.DevWarning {
	return devwarning.Add(ctx, "Skeleton", "deprecated", "`size=\"default\"` is deprecated. Please use `size=\"medium\"` instead.", warning == nil || warning.Strict.Or(true))
}
func avatarOption(value any) (bool, AvatarConfig, error) {
	switch x := value.(type) {
	case nil:
		return false, AvatarConfig{}, nil
	case bool:
		return x, AvatarConfig{}, nil
	case AvatarConfig:
		return true, x, nil
	}
	return false, AvatarConfig{}, fmt.Errorf("skeleton: avatar requires bool or AvatarConfig")
}
func titleOption(value any) (bool, TitleConfig, error) {
	switch x := value.(type) {
	case nil:
		return true, TitleConfig{}, nil
	case bool:
		return x, TitleConfig{}, nil
	case TitleConfig:
		return true, x, nil
	}
	return false, TitleConfig{}, fmt.Errorf("skeleton: title requires bool or TitleConfig")
}
func paragraphOption(value any) (bool, ParagraphConfig, error) {
	switch x := value.(type) {
	case nil:
		return true, ParagraphConfig{}, nil
	case bool:
		return x, ParagraphConfig{}, nil
	case ParagraphConfig:
		return true, x, nil
	}
	return false, ParagraphConfig{}, fmt.Errorf("skeleton: paragraph requires bool or ParagraphConfig")
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.ClassNames, p.Style = maps.Clone(p.ClassNames), maps.Clone(p.Style)
	if p.Styles != nil {
		styles := semantic.Styles{}
		for part, declarations := range p.Styles {
			styles[part] = maps.Clone(declarations)
		}
		p.Styles = styles
	}
	switch x := p.Avatar.(type) {
	case AvatarConfig:
		x.Style = maps.Clone(x.Style)
		p.Avatar = x
	}
	switch x := p.Title.(type) {
	case TitleConfig:
		x.Style = maps.Clone(x.Style)
		p.Title = x
	}
	switch x := p.Paragraph.(type) {
	case ParagraphConfig:
		x.Style = maps.Clone(x.Style)
		if x.Width != nil {
			v := reflect.ValueOf(x.Width)
			if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
				if v.Kind() == reflect.Slice {
					if !v.IsNil() {
						copied := reflect.MakeSlice(v.Type(), v.Len(), v.Len())
						reflect.Copy(copied, v)
						x.Width = copied.Interface()
					}
				} else {
					copied := reflect.New(v.Type()).Elem()
					copied.Set(v)
					x.Width = copied.Interface()
				}
			}
		}
		p.Paragraph = x
	}
	return p
}
func (v view) rootClasses() string {
	return templ.Classes(v.Prefix, templ.KV(v.Prefix+"-element", v.Kind != "main"), templ.KV(v.Prefix+"-active", v.Active), templ.KV(v.Prefix+"-block", v.Block), templ.KV(v.Prefix+"-with-avatar", v.HasAvatar), templ.KV(v.Prefix+"-round", v.Round), templ.KV(v.Prefix+"-rtl", v.RTL), v.Class).String()
}
func (v view) elementClass(base string) string {
	return templ.Classes(base, templ.KV(base+"-lg", v.Size == "large"), templ.KV(base+"-sm", v.Size == "small"), templ.KV(base+"-"+v.Shape, v.Shape != ""), v.Semantics.ClassNames["content"]).String()
}

func (v view) avatarClasses() string {
	base := v.AvatarPrefix
	return templ.Classes(v.AvatarClass, templ.KV(base+"-lg", v.Size == "large"), templ.KV(base+"-sm", v.Size == "small"), templ.KV(base+"-"+v.Shape, v.Shape != "")).String()
}

// The browser consumes the same fingerprinted schema rule on every remount.
func nestedPrefix(ctx context.Context, prefix, part, custom string) (string, error) {
	if custom == "" {
		return prefix + "-" + part, nil
	}
	return config.Prefix(ctx, "skeleton-"+part, custom)
}

func commonBox(prefix, classes string) bool {
	return slices.ContainsFunc(strings.Fields(classes), func(name string) bool { return strings.HasPrefix(name, prefix) })
}

// Joining conditional block templates in Go avoids a templ separator text node
// when the optional avatar is absent (notably Card's paragraph-only loader).
func mainContent(v view) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if v.HasAvatar {
			if err := mainHeader(v).Render(ctx, w); err != nil {
				return err
			}
		}
		if v.HasTitle || v.HasParagraph {
			return mainSection(v).Render(ctx, w)
		}
		return nil
	})
}
