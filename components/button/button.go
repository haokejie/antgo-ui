// Package button implements Ant Design buttons for Go and templ.
package button

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"io"
	"maps"
	"net/url"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/buttonstyles"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	contentrender "github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/searchcontrol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Type string

const (
	Default Type = "default"
	Primary Type = "primary"
	Dashed  Type = "dashed"
	Link    Type = "link"
	Text    Type = "text"
)

type Size string

const (
	Small  Size = "small"
	Medium Size = "medium"
	// Deprecated: 请使用 button.Medium。Ant Design 6.7.4 仍支持 middle。
	Middle Size = "middle"
	Large  Size = "large"
)

type Shape = config.ButtonShape

const (
	DefaultShape Shape = "default"
	Square       Shape = "square"
	Circle       Shape = "circle"
	Round        Shape = "round"
)

type HTMLType string

const (
	Button HTMLType = "button"
	Submit HTMLType = "submit"
	Reset  HTMLType = "reset"
)

type Variant = config.ButtonVariant

const (
	Solid         Variant = "solid"
	Outlined      Variant = "outlined"
	DashedVariant Variant = "dashed"
	Filled        Variant = "filled"
	TextVariant   Variant = "text"
	LinkVariant   Variant = "link"
)

type IconPlacement string

const (
	Start IconPlacement = "start"
	End   IconPlacement = "end"
)

type Semantic struct {
	// Root 按钮或链接的根节点。
	Root string
	// Icon 包裹图标或加载图标的节点。
	Icon string
	// Content 包裹按钮文字或子内容的节点。
	Content string
}
type LoadingConfig struct {
	// Active 开启加载状态。加载图标显示后，按钮会阻止重复点击。
	Active bool
	// Delay 延迟显示加载图标的毫秒数，不能为负数。
	Delay int
	// Icon 自定义加载图标。未指定时优先使用 Provider 的 LoadingIcon。
	Icon templ.Component
}
type Props struct {
	// Style 设置根节点样式，优先于 Styles 中的 root 样式。
	Style semantic.Style
	// Styles 按 root、icon 和 content 分别设置样式。
	Styles semantic.Styles
	// Key 标识局部更新前后的同一按钮，便于保留状态。
	Key key.Value
	// ID 设置页面内唯一的元素 ID。
	ID string
	// Class 附加到按钮根节点的 CSS 类名。
	Class string
	// PrefixCls 覆盖按钮的 CSS 类名前缀，省略时根据 Provider 的前缀生成。
	PrefixCls string
	// Attrs 透传原生属性，例如 title 和 aria-label。组件管理的属性请用对应字段设置。
	Attrs templ.Attributes
	// Type 选择预设外观。主操作使用 button.Primary。
	Type Type
	// Size 省略时继承紧凑组或全局尺寸。都未设置时显示为中号，回调中的 Size 为空字符串。
	Size Size
	// Shape 设置按钮形状，省略时继承 Provider 的按钮配置。
	Shape Shape
	// HTMLType 设置原生 button 的 type 属性。提交表单时使用 button.Submit。
	HTMLType HTMLType
	// Color 指定颜色。与 Variant 一起设置时优先于 Type 和 Danger。
	Color string
	// Variant 设置填充、描边等外观，单独指定 Solid 时使用主色。
	Variant Variant
	// Disabled 禁用按钮。用 option.Some(false) 可覆盖 Provider 的禁用设置。
	Disabled option.Value[bool]
	// DisabledWhen 条件成立时禁用按钮，与 Disabled 共同生效。
	DisabledWhen state.Condition
	// OnClick 绑定点击事件，可执行本地操作或调用 Go 端点。
	OnClick event.Binding[Click]
	// Loading 控制加载状态、显示延迟和加载图标。
	Loading LoadingConfig
	// LoadingWhen 条件为真时显示加载状态，支持自定义 Loading.Icon，不能同时设置 Active 或 Delay。
	LoadingWhen state.Condition
	// Danger 标记删除等有风险的操作，使用危险色。
	Danger bool
	// Ghost 使按钮背景透明。文本和链接按钮忽略此设置。
	Ghost bool
	// Block 让按钮宽度占满父容器。
	Block bool
	// Href 设置跳转地址。填写后渲染为链接，支持相对路径、HTTP、HTTPS、mailto 和 tel。
	Href string
	// Target 指定链接的打开方式，仅在设置 Href 时生效。
	Target string
	// Icon 在按钮内显示图标。只有图标时，请用 Attrs 提供 aria-label。
	Icon templ.Component
	// IconPlacement 将图标放在文字前面或后面。
	IconPlacement IconPlacement
	// HasContent 明确指定是否有内容。省略时按渲染结果判断，true 保留空片段的内容位置，false 跳过子内容渲染。
	HasContent option.Value[bool]
	// AutoInsertSpace 为两个汉字添加间距。带图标的按钮、文本按钮和链接按钮不自动加间距。
	AutoInsertSpace option.Value[bool]
	// ClassNames 为根节点、图标和内容分别设置类名。
	ClassNames Semantic
	// ResolveSemantic 根据按钮属性动态返回各部位的类名和样式。
	ResolveSemantic semantic.Resolver
	// Events 监听键盘、焦点、鼠标等 DOM 事件。
	Events event.DOMEvents
}
type Click struct {
	// AltKey 点击时是否按住 Alt 键。
	AltKey bool `json:"altKey"`
	// CtrlKey 点击时是否按住 Ctrl 键。
	CtrlKey bool `json:"ctrlKey"`
	// MetaKey 点击时是否按住 Meta 键，例如 macOS 的 Command 键。
	MetaKey bool `json:"metaKey"`
	// ShiftKey 点击时是否按住 Shift 键。
	ShiftKey bool `json:"shiftKey"`
	// Button 触发点击的鼠标按键编号，鼠标主按钮通常为 0。
	Button int `json:"button"`
}

type view struct {
	Prefix                   string
	Props                    Props
	SearchOwner              string
	FixedIcon, FixedContent  string
	SemanticKey              string
	Attrs                    templ.Attributes
	Classes                  string
	Content                  templ.Component
	Disabled                 bool
	Loading                  bool
	TransientLoading         bool
	Spaced                   bool
	DirectLabel, ScalarLabel bool
	Icons                    []iconView
}

func renderButton(props Props, children ...templ.Component) templ.Component {
	props = cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, family := buttonfamily.Consume(ctx)
		if err := buttonfamily.Validate(family); err != nil {
			return err
		}
		componentKind := "button"
		if family != nil {
			componentKind = family.Component
		}
		ctx, searchOwner := compact.ConsumeSearchButton(ctx)
		ctx, searchControl := searchcontrol.Consume(ctx)
		presentation, _ := ctx.Value(presentationKey{}).(*searchcontrol.Override)
		ctx, standard := searchcontrol.ConsumePresentation(ctx)
		if standard != nil {
			presentation = standard
		}
		ctx = context.WithValue(ctx, presentationKey{}, (*searchcontrol.Override)(nil))
		props := props
		raw := cloneProps(props)
		if presentation != nil {
			raw.ID = presentation.RawID
		}
		if err := validate(props); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "btn", props.PrefixCls)
		if err != nil {
			return err
		}
		baseDisabled := props.Disabled.Or(settings.ComponentDisabled)
		loadingIconSource := "default"
		if props.Loading.Icon != nil {
			loadingIconSource = "local"
		}
		condition, initialDisabled, err := control.Condition(ctx, props.DisabledWhen)
		if err != nil {
			return err
		}
		loadingWhen, initialLoading, err := control.Condition(ctx, props.LoadingWhen)
		if err != nil {
			return err
		}
		if loadingWhen != nil {
			if props.Loading.Active || props.Loading.Delay != 0 || family != nil && family.TransientLoading {
				return fmt.Errorf("button: LoadingWhen conflicts with an existing loading source")
			}
			props.Loading.Active = initialLoading
		}
		disabled := baseDisabled || initialDisabled
		if props.Size == "" {
			props.Size = Size(settings.ComponentSize)
			if state := compact.Current(ctx); state != nil {
				props.Size = Size(state.Size)
			}
		}
		var providerVariant string
		if settings.Button != nil {
			providerVariant = string(settings.Button.Variant)
		}
		inherited, configured := variantcontext.Supported(ctx, providerVariant, settings.Variant, "outlined", "solid", "dashed", "filled", "text", "link")
		if configured {
			var defaults config.ButtonConfig
			if settings.Button != nil {
				defaults = *settings.Button
			}
			defaults.Variant = Variant(inherited)
			settings.Button = &defaults
		}
		props.Color, props.Variant = resolveAppearanceWithDefaults(props, settings.Button)
		props.Danger = props.Color == "danger"
		if props.Type == "" {
			props.Type = Default
		}
		if props.Shape == "" && settings.Button != nil {
			props.Shape = settings.Button.Shape
		}
		if props.Shape == "" {
			props.Shape = DefaultShape
		}
		if settings.Button != nil {
			if !props.AutoInsertSpace.IsSet() {
				props.AutoInsertSpace = settings.Button.AutoInsertSpace
			}
			if props.Loading.Icon == nil && settings.Button.LoadingIcon.Truthy() {
				props.Loading.Icon = contentrender.Render(settings.Button.LoadingIcon, nil)
				loadingIconSource = "provider"
			}
		}
		if props.IconPlacement == "" {
			props.IconPlacement = Start
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		compactStyle := compact.Current(ctx) != nil && props.Href == ""
		hash, err := buttonstyles.Prepare(ctx, prefix, compactStyle)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, props.ID, componentKind, props.Key)
		if err != nil {
			return err
		}
		stateKey := render.StateKey(props.ID, props.Key)
		props.ID = id
		defaults := configuration.ButtonSemantic(settings.Button)
		if family != nil && family.SkipProviderSemantic && defaults != nil {
			defaults = &semantic.Config{Class: defaults.Class, Style: maps.Clone(defaults.Style)}
		}
		fixedProvider := semantic.ClassNames{}
		if defaults != nil {
			fixedProvider = defaults.ClassNames
			props.Class = strings.TrimSpace(props.Class + " " + defaults.Class)
			props.ClassNames.Root = strings.TrimSpace(fixedProvider["root"] + " " + props.ClassNames.Root)
			props.ClassNames.Icon = strings.TrimSpace(fixedProvider["icon"] + " " + props.ClassNames.Icon)
			props.ClassNames.Content = strings.TrimSpace(fixedProvider["content"] + " " + props.ClassNames.Content)
		}
		semantics := []protocol.SemanticState{}
		selectedKey := "static"
		for part := range props.Styles {
			if part != "root" && part != "icon" && part != "content" {
				return fmt.Errorf("button: invalid semantic style part")
			}
		}
		dynamicSemantics := props.ResolveSemantic != nil || defaults != nil && defaults.Resolve.IsSet() || standard != nil
		if dynamicSemantics {
			var selected protocol.SemanticState
			semantics, selected, err = resolveSemantics(ctx, raw, props, defaults, baseDisabled, disabled, presentation, settings.Button, family)
			if err != nil {
				return err
			}
			props.ClassNames = Semantic{Root: selected.ClassNames["root"], Icon: selected.ClassNames["icon"], Content: selected.ClassNames["content"]}
			selectedKey = selected.Key
		}
		if defaults != nil || props.Style != nil || len(props.Styles) > 0 || dynamicSemantics || family != nil && len(family.OrderedStyles) > 0 {
			if !dynamicSemantics {
				styles := []protocol.SemanticStyle{}
				for _, part := range []string{"root", "icon", "content"} {
					style := semanticstyles.ButtonPart(part, defaults, props.Styles[part], props.Style)
					if family != nil {
						style = semanticstyles.MergeOrderedStyles(part, semanticstyles.ButtonPart(part, defaults, props.Styles[part], nil), familyPart(family, part), semanticstyles.ButtonPart(part, nil, nil, props.Style))
					}
					styles = append(styles, style)
				}
				semantics = []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: styles}}
			}
			if err = semanticstyles.Validate(semantics, "root", "icon", "content"); err != nil {
				return err
			}
			css, err := semanticstyles.ButtonCSS(id, semantics)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
				return err
			}
		}

		listeners, err := control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		configuration := protocol.ButtonConfig{Events: listeners, Semantics: semantics, Disabled: baseDisabled, LoadingWhen: loadingWhen, Loading: loadingWhen == nil && props.Loading.Active, Delay: props.Loading.Delay, TransientLoading: loadingWhen != nil || family != nil && family.TransientLoading}
		if family != nil && family.TransientDisabled {
			value := true
			configuration.TransientDisabled = &value
		}
		if props.Href != "" {
			configuration.Href = &props.Href
		}
		if presentation != nil && dynamicSemantics {
			configuration.SearchVariants = presentation.Variants
			if presentation.Standard {
				configuration.SearchAppearances = []protocol.ButtonSearchAppearance{}
				for _, variant := range presentation.Variants {
					color, appearance := standardAppearance(presentation, variant, settings.Button)
					configuration.SearchAppearances = append(configuration.SearchAppearances, protocol.ButtonSearchAppearance{SearchVariant: variant, Color: color, Variant: string(appearance)})
				}
			}
		}
		if compactStyle {
			configuration.CompactStyle = &compactStyle
		}
		configuration.DisabledWhen = condition
		configuration.OnClick, err = control.Event(ctx, props.OnClick)
		if err != nil {
			return err
		}
		encoded, err := protocol.Marshal("ButtonConfig", configuration)
		if err != nil {
			return err
		}
		scope.Require("button")
		if componentKind != "button" {
			scope.Require(componentKind)
		}
		ctx, merged := render.Children(ctx, children)
		autoSpace := props.AutoInsertSpace.Or(true) && props.Icon == nil && props.Variant != LinkVariant && props.Variant != TextVariant
		var direct, scalar bool
		var content bytes.Buffer
		hasContent, explicitContent := props.HasContent.Get()
		if !explicitContent || hasContent {
			direct, scalar = prepareLabel(merged, buttonfamily.ContentPart{Owner: props.ID, SearchOwner: searchOwner, FixedClass: fixedProvider["content"], Class: props.ClassNames.Content, AutoSpace: autoSpace})
			if err = render.Group(merged...).Render(ctx, &content); err != nil {
				return err
			}
			if !explicitContent {
				hasContent = content.Len() > 0
			}
		}
		classes := []string{prefix}
		if props.Shape != "" && props.Shape != DefaultShape && props.Shape != Square {
			classes = append(classes, prefix+"-"+string(props.Shape))
		}
		typ := props.Type
		if typ == "" {
			typ = Default
		}
		classes = append(classes, prefix+"-"+string(typ))
		if raw.Danger {
			classes = append(classes, prefix+"-dangerous")
		}
		classColor := props.Color
		if classColor == "danger" {
			classColor = "dangerous"
		}
		if classColor != "" {
			classes = append(classes, prefix+"-color-"+classColor)
		}
		if props.Variant != "" {
			classes = append(classes, prefix+"-variant-"+string(props.Variant))
		}
		if props.Size == Small {
			classes = append(classes, prefix+"-sm")
		}
		if props.Size == Large {
			classes = append(classes, prefix+"-lg")
		}
		ghost := props.Ghost && props.Variant != TextVariant && props.Variant != LinkVariant
		if ghost {
			classes = append(classes, prefix+"-background-ghost")
		}
		if props.Block {
			classes = append(classes, prefix+"-block")
		}
		loading := props.Loading.Active && props.Loading.Delay == 0
		// FloatButton always supplies both the content and badge slots to
		// Button. Its own icon-only class follows the content slot alone.
		iconOnly := componentKind == "button" && !hasContent && (props.Icon != nil || loading)
		if iconOnly {
			classes = append(classes, prefix+"-icon-only")
		}
		if loading {
			classes = append(classes, prefix+"-loading")
		}
		if props.IconPlacement == End {
			classes = append(classes, prefix+"-icon-end")
		}
		if settings.Direction == config.RTL {
			classes = append(classes, prefix+"-rtl")
		}
		if props.Href != "" && disabled {
			classes = append(classes, prefix+"-disabled")
		}
		if compactClass := compact.Classes(prefix, compact.Current(ctx), settings.Direction == config.RTL); compactClass != "" {
			classes = append(classes, compactClass)
		}
		if props.Class != "" {
			classes = append(classes, props.Class)
		}
		if presentation != nil {
			classes = append(classes, presentation.Class)
		}
		fixedNames := classes
		if searchOwner != "" && props.Variant != "" {
			fixedNames = []string{}
			for _, name := range classes {
				if name != prefix+"-variant-"+string(props.Variant) && name != prefix+"-color-"+classColor {
					fixedNames = append(fixedNames, name)
				}
			}
		}
		fixedClasses := strings.TrimSpace(strings.Join(fixedNames, " ") + " " + fixedProvider["root"])
		if props.ClassNames.Root != "" {
			classes = append(classes, props.ClassNames.Root)
		}
		if presentation != nil && presentation.Variant != "" {
			classes = append(classes, presentation.Class+"-"+presentation.Variant)
		}
		attrs := templ.Attributes{}
		for key, value := range props.Attrs {
			attrs[key] = value
		}
		attrs["data-antgo-structural-hash"] = hash
		// Component-owned Button triggers still use the Button stylesheet.
		// FloatButton supplies its own class and structural hash.
		if hash != "" && componentKind == "button" {
			classes = append(classes, hash)
		}
		nonNamespaceClasses := strings.Join(classes, " ")
		classes = append([]string{prefix, settings.CSSVar.Key}, classes[1:]...)
		attrs["data-antgo-css-var"] = settings.CSSVar.Key
		attrs["data-antgo-css-var-user"] = nonNamespaceClasses
		attrs["data-antgo-css-var-caller"] = props.Class + " " + props.ClassNames.Root
		if presentation != nil {
			attrs["data-antgo-css-var-caller"] = strings.TrimSpace(searchClass(presentation, presentation.Variant) + " " + props.Class + " " + props.ClassNames.Root)
		}
		for key, value := range compact.Attributes(compact.Current(ctx)) {
			attrs[key] = value
		}
		if len(semantics) > 0 {
			attrs["data-antgo-button-owner"] = id
			attrs["data-antgo-button-state"] = selectedKey
			attrs["data-antgo-button-fixed-class"] = fixedClasses
			caller := props.Class
			if presentation != nil {
				caller = strings.TrimSpace(caller + " " + presentation.Class)
			}
			attrs["data-antgo-button-caller-class"] = caller
			attrs["data-antgo-semantic-owner"] = id
			attrs["data-antgo-semantic-state"] = selectedKey
		}
		for name, value := range compact.SearchPart(searchOwner, "button.root", fixedClasses) {
			attrs[name] = value
		}
		for name, value := range searchControl.Attributes() {
			attrs[name] = value
		}
		if presentation != nil {
			attrs["data-antgo-search-fixed-class"] = strings.TrimSpace(fixedClasses + " " + props.ClassNames.Root)
		}
		attrs["data-antgo-component"] = componentKind
		attrs["data-antgo-prefix"] = prefix
		attrs["data-antgo-btn-type"] = string(typ)
		attrs["data-antgo-btn-size"] = string(props.Size)
		attrs["data-antgo-btn-shape"] = string(props.Shape)
		attrs["data-antgo-btn-color"] = props.Color
		attrs["data-antgo-btn-variant"] = string(props.Variant)
		attrs["data-antgo-btn-icon-placement"] = string(props.IconPlacement)
		attrs["data-antgo-btn-danger"] = fmt.Sprint(props.Danger)
		attrs["data-antgo-btn-ghost"] = fmt.Sprint(ghost)
		attrs["data-antgo-btn-has-content"] = fmt.Sprint(hasContent)
		attrs["data-antgo-btn-has-icon"] = fmt.Sprint(props.Icon != nil)
		attrs["data-antgo-btn-custom-loading"] = fmt.Sprint(props.Loading.Icon != nil)
		attrs["data-antgo-btn-loading-icon-source"] = loadingIconSource
		attrs["data-antgo-btn-provider-loading"] = fmt.Sprint(settings.Button != nil && settings.Button.LoadingIcon.Truthy())
		attrs["data-antgo-btn-icon-only"] = fmt.Sprint(iconOnly)
		attrs["data-antgo-btn-block"] = fmt.Sprint(props.Block)
		attrs["data-antgo-btn-loading-visible"] = fmt.Sprint(loading)
		attrs["data-antgo-theme"], err = render.ThemeID(ctx)
		if err != nil {
			return err
		}
		attrs["data-antgo-state-key"] = stateKey
		attrs["data-antgo-props"] = string(encoded)
		if props.ID != "" {
			attrs["id"] = props.ID
		}
		if disabled {
			attrs["data-antgo-disabled"] = "true"
		}
		if props.Loading.Active {
			attrs["data-antgo-loading"] = "true"
			attrs["data-antgo-loading-delay"] = fmt.Sprint(props.Loading.Delay)
		}
		if props.Href != "" {
			attrs["aria-disabled"] = fmt.Sprint(disabled)
			tab, ok := attrs["tabindex"]
			if !ok || tab == nil {
				tab = "0"
			}
			attrs["tabindex"] = tab
			attrs["data-antgo-link-tabindex"] = fmt.Sprint(tab)
			if disabled {
				attrs["tabindex"] = "-1"
			}
		}
		if loading {
			attrs["aria-busy"] = "true"
		}
		if props.Href == "" {
			htmlType := props.HTMLType
			if htmlType == "" {
				htmlType = Button
			}
			attrs["type"] = string(htmlType)
		}
		if family != nil {
			maps.Copy(attrs, family.Attributes)
		}
		label := content.String()
		spaced := false
		if autoSpace && !direct {
			label, spaced = buttonfamily.SpaceLabel(label)
		}
		v := view{TransientLoading: loadingWhen != nil || family != nil && family.TransientLoading, SemanticKey: selectedKey, SearchOwner: searchOwner, FixedIcon: strings.TrimSpace(prefix + "-icon " + fixedProvider["icon"]), FixedContent: fixedProvider["content"], Prefix: prefix, Props: props, Attrs: attrs, Classes: strings.Join(classes, " "), Content: templ.Raw(label), DirectLabel: direct, ScalarLabel: scalar, Disabled: disabled, Loading: loading, Spaced: spaced}
		v.Icons, err = prepareIcons(ctx, scope, v)
		if err != nil {
			return err
		}
		return template(v).Render(ctx, w)
	})
}

func validate(p Props) error {
	if p.Disabled.IsNull() {
		return fmt.Errorf("button: disabled cannot be null")
	}
	if !slices.Contains([]Type{"", Default, Primary, Dashed, Link, Text}, p.Type) {
		return fmt.Errorf("button: invalid type %q", p.Type)
	}
	if !slices.Contains([]Size{"", Small, Medium, Middle, Large}, p.Size) {
		return fmt.Errorf("button: invalid size %q", p.Size)
	}
	if !slices.Contains([]Shape{"", DefaultShape, Square, Circle, Round}, p.Shape) {
		return fmt.Errorf("button: invalid shape %q", p.Shape)
	}
	if !slices.Contains([]HTMLType{"", Button, Submit, Reset}, p.HTMLType) {
		return fmt.Errorf("button: invalid html type %q", p.HTMLType)
	}
	if !slices.Contains([]Variant{"", Solid, Outlined, DashedVariant, Filled, TextVariant, LinkVariant}, p.Variant) {
		return fmt.Errorf("button: invalid variant %q", p.Variant)
	}
	if !slices.Contains([]string{"", "default", "primary", "danger", "blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "gold", "lime"}, p.Color) {
		return fmt.Errorf("button: invalid color %q", p.Color)
	}
	if !slices.Contains([]IconPlacement{"", Start, End}, p.IconPlacement) {
		return fmt.Errorf("button: invalid icon placement")
	}
	if p.AutoInsertSpace.IsNull() {
		return fmt.Errorf("button: autoInsertSpace cannot be null")
	}
	if p.HasContent.IsNull() {
		return fmt.Errorf("button: HasContent cannot be null")
	}
	if p.Loading.Delay < 0 {
		return fmt.Errorf("button: loading delay must be non-negative")
	}
	if p.Href != "" {
		u, err := url.Parse(p.Href)
		if err != nil {
			return fmt.Errorf("button: invalid href: %w", err)
		}
		if u.Scheme != "" && !slices.Contains([]string{"http", "https", "mailto", "tel"}, strings.ToLower(u.Scheme)) {
			return fmt.Errorf("button: unsupported href scheme")
		}
		if strings.ContainsAny(p.Href, "\x00\r\n\t") {
			return fmt.Errorf("button: invalid href")
		}
	}
	return render.Attributes(p.Attrs, "id", "class", "type", "href", "disabled", "aria-disabled", "aria-busy", "target")
}

// Styles explicitly supplies structural CSS when the surrounding theme uses ZeroRuntime.
// Custom component prefixes are resolved in the current Provider.
func Styles(prefixes ...string) templ.Component {
	return buttonstyles.Styles(prefixes...)
}
