package selectbox

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/popupalign"
	"github.com/haokejie/antgo-ui/internal/popupcontent"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/selectstyles"
	"github.com/haokejie/antgo-ui/internal/selecteval"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"slices"
	"strconv"
)

type Mode string

const (
	Single   Mode = ""
	Multiple Mode = "multiple"
	Tags     Mode = "tags"
)

type Change[T any] struct {
	Value  T           `json:"value"`
	Option value.Value `json:"option"`
}

// Selection preserves the scalar or labelInValue value and the original option
// descriptor. Option data is never invented for a newly created tag.
type Selection struct {
	Value  value.Value `json:"value"`
	Option value.Value `json:"option"`
}
type Clear struct{}
type SearchChange = config.SelectSearchChange
type SearchConfig = config.SelectSearchConfig
type OpenChange struct {
	Open bool `json:"open"`
}

type Components struct {
	Root  element.Renderer
	Input element.Renderer
}

// Props uses the model's actual Go value type: *string (nullable single),
// []string (multiple), numeric equivalents, or a labelInValue object/array.
// Option string and numeric values may be mixed, as in the native component.
type Props[T any] struct {
	// RenderMode selects where display labels are projected.
	RenderMode                      rendering.Mode
	Ref                             Ref
	Bordered                        option.Value[bool]
	ResolveSemantic                 semantic.Resolver
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Attrs                           templ.Attributes
	Role                            string
	Components                      Components
	Options                         []Option
	OptionsSource                   *OptionsSource
	// OptionsExpr maps the current search string to text suggestions in the browser.
	OptionsExpr  expr.Expression
	HideSelected bool
	FieldNames   FieldNames
	// PrepareContent explicitly prepares finite Go labels for a non-virtual list.
	// Each option's display role has its own content identity. Changing the
	// selected source mounts that source; use Bind for shared persistent state.
	// Newly appearing virtual/remote Go content requires an explicit renderer endpoint.
	PrepareContent             bool
	Mode                       Mode
	Value, DefaultValue        option.Value[T]
	Bind                       state.Binding[T]
	LabelInValue               bool
	Disabled                   option.Value[bool]
	DisabledWhen               state.Condition
	AllowClear                 any
	AutoComplete               option.Value[string]
	ClearIcon                  content.Node
	Prefix, Suffix, SuffixIcon content.Node
	// SuffixRender selects the first matching case. With no match the suffix
	// is empty. It replaces SuffixIcon and cannot be combined with Suffix.
	SuffixRender            []SuffixCase
	LoadingIcon, SearchIcon content.Node
	RemoveIcon              content.Node
	MenuItemSelectedIcon    content.Node
	NotFoundContent         content.Node
	MaxTagPlaceholder       content.Node
	Loading                 bool
	ShowArrow               option.Value[bool]
	ShowSearch              any
	SearchValue             option.Value[string]
	FilterOption            any
	FilterSort              expr.Expression
	OptionFilterProp        []string
	OptionLabelProp         string
	AutoClearSearchValue    option.Value[bool]
	// TokenSeparators accepts []string or a Value-scoped synchronous expr.Expression.
	TokenSeparators            any
	Open, DefaultOpen          option.Value[bool]
	DefaultActiveFirstOption   option.Value[bool]
	Virtual                    option.Value[bool]
	ListHeight, ListItemHeight option.Value[float64]
	PopupMatchSelectWidth      any
	// PopupContainer is the ID of the element that hosts this Select's popup.
	// An empty ID inherits the current ConfigProvider's container.
	PopupContainer string
	PopupClassName string
	PopupStyle     semantic.Style
	Animation      string
	TransitionName option.Value[string]
	// ShowAction can include "focus" and "click". Click remains the default trigger.
	ShowAction []string
	// ShowScrollBar accepts true, false, or "optional".
	ShowScrollBar     any
	PopupAlign        *PopupAlign
	BuiltinPlacements map[string]PopupAlign
	MaxTagCount       any
	MaxTagTextLength  option.Value[float64]
	Placement         string
	BindPlacement     state.Binding[string]
	BindSize          state.Binding[string]
	MaxCount          option.Value[int]
	// Placeholder accepts a string or content.Node, including Go/templ content.
	// A nil value keeps the native empty placeholder container.
	Placeholder                     any
	Size                            config.Size
	Variant                         config.Variant
	Status                          string
	HasStatus                       bool
	AutoFocus                       bool
	OnChange                        event.Binding[Change[T]]
	OnSelect                        event.Binding[Selection]
	OnDeselect                      event.Binding[Selection]
	OnClear                         event.Binding[Clear]
	OnSearch                        event.Binding[SearchChange]
	OnOpenChange                    event.Binding[OpenChange]
	OnFocus                         event.Binding[Focus]
	OnBlur                          event.Binding[Blur]
	OnInputKeyDown                  event.Binding[InputKeyDown]
	OnActive                        event.Binding[Active]
	OnPopupScroll                   event.Binding[PopupScroll]
	Events                          event.DOMEvents
	Style                           semantic.Style
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	renderer                        *rendererState
	combobox                        bool
	comboRootClass, comboInputClass string
}

func restLabel(omitted int) string { return "+ " + strconv.Itoa(omitted) + " ..." }

type selectedLabel struct {
	InputValue                                               string
	Value                                                    json.RawMessage
	Text, Title                                              string
	TitleSet                                                 bool
	Disabled                                                 bool
	HasValue                                                 bool
	ContentID                                                string
	Content                                                  templ.Component
	Class, StyleKey                                          string
	Styled, Truncatable                                      bool
	OwnVisibility                                            bool
	ValueComputed, LabelComputed, KeyComputed, TitleComputed value.Value
	DisplayComputed                                          value.Value
	RequiresContent                                          bool
	SourcePath                                               []int
	RenderKey                                                string
	TagContent                                               templ.Component
}
type view struct {
	RenderMode                                                                                string
	Feedback                                                                                  templ.Component
	FeedbackOwner, FeedbackInitial                                                            string
	HasFeedback                                                                               bool
	ID, InputID, Prefix, Theme, CSSVar, Hash, StateKey, Config, Classes, Direction            string
	Search, InputValue                                                                        string
	Disabled, SearchEnabled, Multiple, AllowClear                                             bool
	Selection                                                                                 []selectedLabel
	Attributes, FieldRoot                                                                     templ.Attributes
	Semantics                                                                                 protocol.SemanticState
	Prepared                                                                                  []preparedLabel
	Presentation                                                                              presentationValue
	PrefixVisible, SuffixVisible, SuffixContent, Loading, ShowRest, ResponsiveRest, RestEmpty bool
	ClearTabIndex                                                                             *int
	SuffixKey, ClearLabel, RestText, RestTitle                                                string
	RestTitleSet                                                                              bool
	RendererBanks, RendererRest                                                               templ.Component
	RendererTag                                                                               bool
	CustomInput                                                                               templ.Component
	BasePopup                                                                                 templ.Component
	Components                                                                                Components
	Role                                                                                      string
}

func cloneSelectProps[T any](props Props[T]) Props[T] {
	props.Attrs = maps.Clone(props.Attrs)
	props.Events = slices.Clone(props.Events)
	props.Style = maps.Clone(props.Style)
	props.SuffixRender = slices.Clone(props.SuffixRender)
	props.PopupStyle = maps.Clone(props.PopupStyle)
	if clear, ok := props.AllowClear.(*ClearOptions); ok && clear != nil {
		copy := *clear
		props.AllowClear = copy
	}
	props.ClassNames = maps.Clone(props.ClassNames)
	props.Styles = maps.Clone(props.Styles)
	for part, style := range props.Styles {
		props.Styles[part] = maps.Clone(style)
	}
	props.ShowSearch = configuration.CloneSelectSearch(props.ShowSearch)
	props.Options = cloneOptions(props.Options)
	props.OptionFilterProp = append([]string{}, props.OptionFilterProp...)
	props.ShowAction = slices.Clone(props.ShowAction)
	if props.PopupAlign != nil {
		align := popupalign.Clone(*props.PopupAlign)
		props.PopupAlign = &align
	}
	props.BuiltinPlacements = maps.Clone(props.BuiltinPlacements)
	for name, align := range props.BuiltinPlacements {
		props.BuiltinPlacements[name] = popupalign.Clone(align)
	}
	props.TokenSeparators = cloneTokenSeparators(props.TokenSeparators)
	return props
}

// Styles supplies the default Select structure CSS for a zeroRuntime theme.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("selectbox-static")
		}
		return err
	})
}

func New[T any](props Props[T]) templ.Component {
	props = cloneSelectProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, family := selectfamily.Consume(selecteval.Begin(ctx))
		if err := selectfamily.Validate(family); err != nil {
			return err
		}
		p := props
		var baseFrame *selectfamily.BaseSelectFrame
		if family != nil {
			baseFrame = family.BaseSelect
		}
		baseInitial, err := applyBaseSelect(&p, baseFrame)
		if err != nil {
			return err
		}
		p.combobox = family != nil && family.AutoComplete
		if p.combobox {
			if p.Mode != Single || p.LabelInValue {
				return fmt.Errorf("selectbox: AutoComplete requires private single combobox mode")
			}
			if !p.NotFoundContent.IsSet() {
				p.NotFoundContent = content.Null()
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("selectbox: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		if len(p.SuffixRender) > 0 {
			if p.Suffix.IsSet() {
				return fmt.Errorf("selectbox: Suffix and SuffixRender are exclusive")
			}
			p.SuffixIcon = content.Node{}
		} else if p.Suffix.IsSet() {
			p.SuffixIcon = p.Suffix
		}
		if p.AutoComplete.IsNull() {
			return fmt.Errorf("selectbox: AutoComplete cannot be null")
		}
		defaults := settings.Select
		if baseFrame != nil {
			defaults = nil
		}
		if defaults != nil {
			if !configuration.SelectSearchProvided(p.ShowSearch) {
				p.ShowSearch = defaults.ShowSearch
			}
			if !p.AutoComplete.IsSet() {
				p.AutoComplete = defaults.AutoComplete
			}
			for _, slot := range []struct {
				dest  *content.Node
				value content.Node
			}{
				{&p.LoadingIcon, defaults.LoadingIcon}, {&p.RemoveIcon, defaults.RemoveIcon}, {&p.MenuItemSelectedIcon, defaults.MenuItemSelectedIcon},
			} {
				if !slot.dest.IsSet() {
					*slot.dest = slot.value
				}
			}
		}
		if !p.Virtual.IsSet() {
			p.Virtual = settings.Virtual
		}
		if !configuration.SelectPopupWidthProvided(p.PopupMatchSelectWidth) {
			p.PopupMatchSelectWidth = settings.PopupMatchSelectWidth
		}
		if p.Mode != Single && p.Mode != Multiple && p.Mode != Tags {
			return fmt.Errorf("selectbox: invalid mode %q", p.Mode)
		}
		if p.Bordered.IsNull() || p.Disabled.IsNull() || p.Open.IsNull() || p.DefaultOpen.IsNull() || p.Virtual.IsNull() || p.DefaultActiveFirstOption.IsNull() || p.MaxCount.IsNull() || p.ListHeight.IsNull() || p.ListItemHeight.IsNull() {
			return fmt.Errorf("selectbox: invalid null option")
		}
		searchConfig, err := resolveSearch(ctx, &p, defaults, props.ShowSearch)
		if err != nil {
			return err
		}
		if p.OptionsSource != nil && (p.renderer != nil || !searchConfig.enabled) {
			return fmt.Errorf("selectbox: OptionsSource requires search and owns its text results")
		}
		if p.OptionsExpr.IsSet() && (p.OptionsSource != nil || p.Options != nil || p.renderer != nil || !searchConfig.enabled || baseFrame != nil) {
			return fmt.Errorf("selectbox: OptionsExpr requires search and cannot be combined with another options source or renderer")
		}
		separators, tokenExpr, err := normalizeTokenSeparators(p.TokenSeparators)
		if err != nil {
			return err
		}
		popupWidth, widthVirtual, err := normalizePopupWidth(p.PopupMatchSelectWidth)
		if err != nil {
			return err
		}
		tagCount, err := normalizeTagCount(p.MaxTagCount)
		if err != nil {
			return err
		}
		if n, ok := p.MaxTagTextLength.Get(); ok {
			if _, err := finiteNumber(n); err != nil {
				return err
			}
		}
		clearLabel, err := settings.Locale.Text("global", "clear")
		if err != nil {
			return err
		}
		var providerClear any
		var providerIcon content.Node
		switch {
		case baseFrame != nil && baseFrame.Component == "cascader":
			providerClear = true
			if cfg := settings.Cascader; cfg != nil {
				if cfg.AllowClear != nil {
					providerClear = cfg.AllowClear
				}
				providerIcon = cfg.ClearIcon
			}
		case baseFrame != nil && baseFrame.Component == "treeSelect":
			if cfg := settings.TreeSelect; cfg != nil {
				providerClear = cfg.AllowClear
			}
		case p.combobox:
			if cfg := settings.AutoComplete; cfg != nil {
				providerClear = cfg.AllowClear
			}
			if defaults != nil {
				providerIcon = defaults.ClearIcon
			}
		case defaults != nil:
			providerClear = defaults.AllowClear
			providerIcon = defaults.ClearIcon
		}
		clear, err := normalizeClear(p.AllowClear, providerClear, p.ClearIcon, providerIcon, clearLabel)
		if err != nil {
			return err
		}
		placeholder, err := normalizePlaceholder(p.Placeholder)
		if err != nil {
			return err
		}
		if p.Open.IsSet() && p.DefaultOpen.IsSet() {
			return fmt.Errorf("selectbox: Open and DefaultOpen are mutually exclusive")
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "role"); err != nil {
			return err
		}
		var rootTitle *string
		p.Attrs, rootTitle, err = prepareRootTitle(ctx, p.Attrs)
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
		prefix, err := config.Prefix(ctx, "select", p.PrefixCls)
		if err != nil {
			return err
		}
		inputID := p.ID
		if baseFrame == nil {
			inputID, err = control.FieldID(ctx, p.ID)
			if err != nil {
				return err
			}
		}
		id := ""
		if inputID != "" {
			id = inputID + "-root"
		}
		id, err = scope.InstanceID(ctx, id, "selectbox", p.Key)
		if err != nil {
			return err
		}
		if inputID == "" {
			inputID = id + "-input"
		}
		if p.combobox && family.CustomInput != nil {
			if _, err = control.FieldID(ctx, id); err != nil {
				return err
			}
		} else {
			if err = scope.ClaimID(inputID); err != nil {
				return err
			}
		}
		fields, err := p.FieldNames.resolved()
		if err != nil {
			return err
		}
		data, err := prepareOptions(id, p.Options, fields)
		if err != nil {
			return err
		}
		if len(data.Content) != 0 && !p.PrepareContent && p.renderer == nil {
			return fmt.Errorf("selectbox: Go option labels require explicit PrepareContent")
		}
		if len(data.Content) != 0 && p.renderer == nil && p.Virtual.Or(true) && widthVirtual {
			return fmt.Errorf("selectbox: prepared Go labels require a non-virtual list; virtual content requires a renderer endpoint")
		}
		var zero T
		v, d := p.Value, p.DefaultValue
		if v.IsNull() {
			v = option.Some(zero)
		}
		if d.IsNull() {
			d = option.Some(zero)
		}
		selected, controlled := zero, baseFrame != nil
		var binding *protocol.ValueBinding
		if baseFrame == nil {
			selected, controlled, binding, err = control.Resolve(ctx, v, d, p.Bind, zero)
			if err != nil {
				return err
			}
		}
		valueCodec, raw, err := codec.Encode(selected)
		if err != nil {
			return err
		}
		if baseFrame != nil && valueCodec.Kind != "value" {
			return fmt.Errorf("selectbox: private BaseSelect requires value.Value")
		}
		changeCodec := valueCodec
		if p.Value.IsNull() || p.DefaultValue.IsNull() {
			switch {
			case valueCodec.Nullable != nil && *valueCodec.Nullable:
				raw = json.RawMessage("null")
			case valueCodec.Kind == "value":
				raw = json.RawMessage(`{"kind":"null"}`)
			default:
				return fmt.Errorf("selectbox: explicit null requires a nullable Go value type or value.Value")
			}
		}
		if binding != nil {
			valueCodec, raw, err = control.BoundValue(scope, binding, valueCodec, "selectbox")
			if err != nil {
				return err
			}
		}
		if !controlled && !p.DefaultValue.IsSet() {
			raw = nil
		}
		multiple := p.Mode == Multiple || p.Mode == Tags
		optionsJSON, err := json.Marshal(data.Records)
		if err != nil {
			return err
		}
		canProject := baseFrame == nil && p.renderer == nil && len(data.Content) == 0 && !p.combobox
		policy := render.ServerOnly
		if canProject {
			policy = render.CollectionMode(len(data.Records), false)
		}
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, policy)
		if err != nil {
			return fmt.Errorf("selectbox: %w (prepared Go labels and composed selects require Server)", err)
		}
		var selection []selectedLabel
		var prepared []preparedLabel
		if baseFrame != nil {
			selection, prepared, err = prepareBaseSelection(control.WithoutField(ctx), baseFrame, rootTitle)
		} else if mode == rendering.Server && (raw != nil || searchConfig.filterExpr != nil || searchConfig.sortExpr != nil) {
			// prepareOptions has validated the records. An absent value has no
			// labels to project. Search expressions must still run for diagnostics.
			selection, err = prepareSelection(ctx, optionsJSON, data.Metadata, fields, raw, p.LabelInValue, p.OptionLabelProp, multiple, p.SearchValue.Or(""), searchConfig, p.OptionFilterProp, rootTitle, p.Mode == Tags, valueCodec, p.combobox)
		}
		if err != nil {
			return err
		}
		shown, showRest, responsiveRest, omitted := initialTags(selection, multiple, tagCount, p.MaxTagTextLength)
		if baseFrame == nil && p.renderer == nil {
			prepared, err = prepareLabels(control.WithoutField(ctx), scope, data.Content, shown, !(p.combobox && family.CustomInput != nil))
			if err != nil {
				return err
			}
		}
		condition, conditionValue, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		search := searchConfig.onSearch
		if search == nil {
			search, err = control.Event(ctx, p.OnSearch)
			if err != nil {
				return err
			}
		}
		opened, err := control.Event(ctx, p.OnOpenChange)
		if err != nil {
			return err
		}
		selectedEvent, err := control.Event(ctx, p.OnSelect)
		if err != nil {
			return err
		}
		deselectedEvent, err := control.Event(ctx, p.OnDeselect)
		if err != nil {
			return err
		}
		clearedEvent, err := control.Event(ctx, p.OnClear)
		if err != nil {
			return err
		}
		componentVariant := config.Variant("")
		if defaults != nil {
			componentVariant = defaults.Variant
		}
		if baseFrame != nil {
			componentVariant = config.Variant(baseFrame.VariantDefault)
		}
		variantSource := variantcontext.Source(ctx, p.Variant, p.Bordered)
		variant := variantcontext.Resolve(ctx, p.Variant, p.Bordered, componentVariant, settings.Variant)
		if variant != config.Outlined && variant != config.Filled && variant != config.Borderless && variant != config.Underlined {
			return fmt.Errorf("selectbox: invalid variant")
		}
		status := p.Status
		if status != "" && status != "error" && status != "warning" && status != "success" && status != "validating" {
			return fmt.Errorf("selectbox: invalid status")
		}
		if status == "" && !p.HasStatus {
			if current := control.CurrentStatus(ctx); current != nil {
				status = current.Initial
			}
		}
		if p.BindSize.IsSet() && (p.ResolveSemantic != nil || defaults != nil && defaults.Resolve.IsSet()) {
			return fmt.Errorf("selectbox: BindSize cannot execute Go semantic callbacks")
		}
		size, sizeBinding, err := control.Appearance(ctx, "selectbox", "Size", p.Size, p.BindSize, "small", "medium", "middle", "large")
		if err != nil {
			return err
		}
		if size == "" {
			if c := compact.Current(ctx); c != nil {
				size = config.Size(c.Size)
			} else {
				declared, err := configuration.DeclaredSize(ctx)
				if err != nil {
					return err
				}
				size = config.Size(declared)
			}
		}
		if size != "" && size != config.Medium && size != config.Middle && size != config.Small && size != config.Large {
			return fmt.Errorf("selectbox: invalid size")
		}
		placement := p.Placement
		var placementBinding *protocol.ValueBinding
		if p.BindPlacement.IsSet() {
			if placement != "" {
				return fmt.Errorf("selectbox: Placement and BindPlacement are mutually exclusive")
			}
			raw, initial, err := p.BindPlacement.Source(ctx)
			if err != nil {
				return err
			}
			parsed, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if err != nil {
				return err
			}
			if err = control.ValidateStringBinding(ctx, &parsed, "selectbox"); err != nil {
				return err
			}
			if initial == "" {
				return fmt.Errorf("selectbox: BindPlacement requires a position")
			}
			placement, placementBinding = initial, &parsed
		}
		if p.HideSelected && p.Mode != Multiple {
			return fmt.Errorf("selectbox: HideSelected requires multiple mode")
		}
		if placement == "" {
			placement = "bottomLeft"
			if settings.Direction == config.RTL {
				placement = "bottomRight"
			}
		}
		if p.BuiltinPlacements == nil && placement != "bottomLeft" && placement != "bottomRight" && placement != "topLeft" && placement != "topRight" {
			return fmt.Errorf("selectbox: invalid placement")
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		listHeight := p.ListHeight.Or(256)
		itemHeight, ok := p.ListItemHeight.Get()
		if !ok {
			itemHeight, ok = resolved.Token["controlHeight"].(float64)
			if !ok {
				return fmt.Errorf("selectbox: missing controlHeight token")
			}
		}
		hash := resolved.Hash
		if !resolved.ZeroRuntime {
			if err = scope.RequireSharedStyle(selectstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return selectstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); err != nil {
				return err
			}
		}

		baseSemantics := (*semantic.Config)(nil)
		if defaults != nil {
			baseSemantics = &defaults.Config
		}
		variants := []config.Variant{variant}
		if p.Variant == "" && p.Bordered.Or(true) {
			variants = []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined}
		}
		statuses := []string{status}
		if control.CurrentStatus(ctx) != nil && p.Status == "" && !p.HasStatus {
			statuses = []string{"", "success", "warning", "error", "validating"}
		}
		callbackProps := props
		callbackProps.combobox = p.combobox
		callbackProps.Size = size
		if p.combobox {
			callbackProps.comboRootClass = prefix + "-auto-complete"
			if family.CustomInput != nil {
				callbackProps.comboInputClass = prefix + "-customize"
			}
		}
		var semantics []protocol.SemanticState
		var selectedSemantics protocol.SemanticState
		if baseFrame != nil {
			semantics, selectedSemantics, err = baseSelectSemantics(baseFrame, p.Disabled.Or(settings.ComponentDisabled) || conditionValue, variant, status)
		} else {
			semantics, selectedSemantics, err = selectSemantics(ctx, callbackProps, baseSemantics, p.ResolveSemantic, p.Disabled.Or(settings.ComponentDisabled), condition != nil, conditionValue, variant, variants, status, statuses)
		}
		if err != nil {
			return err
		}
		if err = semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"popup.root": p.PopupStyle}}, "popup.root"); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSSPriority(id, semantics, 6)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		presentationCSS, err := optionPresentationCSS(id, data.Styles)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-select-presentation", id+":motion:select-presentation", presentationCSS); err != nil {
			return err
		}
		searchEnabled := p.combobox || p.Mode == Tags || searchConfig.enabled
		filterProps := append([]string{}, p.OptionFilterProp...)
		wire := protocol.SelectBoxConfig{Value: raw, ValueCodec: valueCodec, ChangeCodec: changeCodec, Options: optionsJSON, FieldNames: fields, OptionMetadata: data.Metadata, Controlled: controlled, Binding: binding, Mode: string(p.Mode), Disabled: p.Disabled.Or(settings.ComponentDisabled), DisabledWhen: condition, AllowClear: clear.enabled, SearchEnabled: searchEnabled, SearchValue: p.SearchValue.Or(""), SearchControlled: p.SearchValue.IsSet(), FilterOption: searchConfig.filter, FilterExpr: searchConfig.filterExpr, FilterSort: searchConfig.sortExpr, OptionFilterProp: filterProps, OptionLabelProp: p.OptionLabelProp, LabelInValue: p.LabelInValue, Open: p.Open.Or(p.DefaultOpen.Or(false)), OpenControlled: p.Open.IsSet(), DefaultActiveFirstOption: p.DefaultActiveFirstOption.Or(true), Virtual: p.Virtual.Or(true), ListHeight: listHeight, ListItemHeight: itemHeight, PopupMatchSelectWidth: popupWidth, Placement: placement, AutoClearSearchValue: p.AutoClearSearchValue.Or(true), TokenSeparators: append([]string{}, separators...), TokenSeparatorExpr: tokenExpr, AutoFocus: p.AutoFocus, Variant: string(variant), VariantSource: variantSource, Status: p.Status, CallerClass: templ.Classes(func() string {
			if defaults != nil {
				return defaults.Class
			}
			return ""
		}(), p.Class).String(), RootClass: p.RootClass, CompactClass: compact.Classes(prefix, compact.Current(ctx), settings.Direction == config.RTL), HashClass: hash, Semantics: semantics, PopupContainer: settings.PopupContainer, OnChange: change, OnSearch: search, OnOpenChange: opened, Loading: p.Loading, ShowArrow: p.ShowArrow.Or(p.SuffixIcon.Kind() != "null"), ClearLabel: clear.label, PopupClassName: p.PopupClassName, PopupStyle: maps.Clone(p.PopupStyle), MaxTagCount: tagCount}
		wire.ClearTabIndex = clear.tabIndex
		if completion, ok := p.AutoComplete.Get(); ok {
			wire.AutoComplete = &completion
		}
		if settings.PopupOverflow == "scroll" && p.BuiltinPlacements == nil {
			wire.PopupOverflow = &settings.PopupOverflow
		}
		if err = configurePopup(&wire, p); err != nil {
			return err
		}
		wire.SizeBinding = sizeBinding
		wire.PlacementBinding = placementBinding
		if p.HideSelected {
			wire.HideSelected = &p.HideSelected
		}
		if wire.OptionsExpr, err = configuration.SelectExpression(p.OptionsExpr); err != nil {
			return err
		}
		if wire.OptionsSource, err = p.OptionsSource.wire(ctx); err != nil {
			return err
		}
		if p.combobox {
			wire.Mode = "combobox"
			wire.Backfill = &family.Backfill
			wire.DefaultActiveFirstOption = p.DefaultActiveFirstOption.Or(false)
		}
		if baseFrame != nil {
			wire.BaseSelect = baseInitial
			wire.BaseSelectComponent = &baseFrame.Component
			wire.BaseSelectParts = append([]string{}, baseFrame.SemanticParts...)
			customTag := baseFrame.CustomTag
			wire.BaseSelectTag = &customTag
			wire.Virtual = false
			wire.SearchControlled = true
		}
		wire.OnFocus, err = control.Event(ctx, p.OnFocus)
		if err != nil {
			return err
		}
		wire.OnBlur, err = control.Event(ctx, p.OnBlur)
		if err != nil {
			return err
		}
		wire.OnInputKeyDown, err = control.Event(ctx, p.OnInputKeyDown)
		if err != nil {
			return err
		}
		wire.OnActive, err = control.Event(ctx, p.OnActive)
		if err != nil {
			return err
		}
		wire.OnPopupScroll, err = control.Event(ctx, p.OnPopupScroll)
		if err != nil {
			return err
		}
		wire.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}

		if wire.PopupStyle == nil {
			wire.PopupStyle = map[string]string{}
		}
		if n, ok := p.MaxTagTextLength.Get(); ok {
			wire.MaxTagTextLength = &n
		}
		staticRest := p.MaxTagPlaceholder
		if baseFrame != nil && (baseFrame.RenderRest != nil || baseFrame.RenderRestTag != nil) {
			keys := baseFrame.RestKeys
			if keys == nil {
				for _, item := range selection[len(selection)-omitted:] {
					keys = append(keys, item.Value)
				}
			}
			if len(keys) > 0 {
				if baseFrame.RenderRest != nil {
					staticRest, err = baseFrame.RenderRest(control.WithoutField(ctx), keys)
					if err != nil {
						return err
					}
				}
				if baseFrame.RenderRestTag != nil {
					if !staticRest.IsSet() {
						staticRest = content.Text(restLabel(len(keys)))
					}
					staticRest, err = baseFrame.RenderRestTag(control.WithoutField(ctx), staticRest)
					if err != nil {
						return err
					}
				}
			}
		}
		if p.renderer != nil && (p.renderer.config.Tag != nil || p.renderer.config.MaxTagPlaceholder != nil) {
			staticRest = content.Node{}
		}
		nodes, err := defaultPresentation(ctx, p.Prefix, p.SuffixIcon, p.LoadingIcon, p.SearchIcon, p.RemoveIcon, p.MenuItemSelectedIcon, p.NotFoundContent, staticRest, multiple)
		if err != nil {
			return err
		}
		nodes["clear"] = clear.icon
		nodes["placeholder"] = placeholder
		nodes["down"] = content.Node{}
		if defaults != nil {
			nodes["down"] = defaults.SuffixIcon
		}
		var feedback templ.Component
		feedbackOwner, feedbackInitial := "", ""
		if st := control.CurrentStatus(ctx); st != nil && st.HasFeedback {
			wire.HasFeedback = true
			feedback = st.RenderFeedback(ctx)
			feedbackOwner = st.ID
			feedbackInitial = st.IconInitial
		}

		inputValue := wire.SearchValue
		if p.combobox {
			inputValue = ""
			if len(selection) > 0 {
				inputValue = selection[0].InputValue
			}
		}
		suffixKey, extraSlots, err := prepareSuffix(ctx, &wire, nodes, p.SuffixRender, defaults, inputValue)
		if err != nil {
			return err
		}
		if arrow := p.ShowArrow.Or(false); arrow {
			wire.ForceArrow = &arrow
		}
		suffix := nodes[suffixKey]
		hasSuffix := !suffix.IsSet() || suffix.Renderable() || p.ShowArrow.Or(false) || wire.HasFeedback
		if !searchEnabled || p.Mode == Multiple && !wire.Open && wire.AutoClearSearchValue {
			inputValue = ""
		}
		active := map[string]int{}
		if len(selection) == 0 && (!multiple || inputValue == "") {
			active["placeholder"] = 1
		}
		if nodes["prefix"].Renderable() {
			active["prefix"] = 1
		}
		if hasSuffix && wire.ShowArrow {
			active[suffixKey] = 1
		}
		canClear := clear.enabled && !wire.Disabled && !conditionValue && (len(selection) > 0 || wire.SearchValue != "") && (!p.combobox || inputValue != "")
		if canClear {
			active["clear"] = 1
		}
		if multiple && !wire.Disabled && !conditionValue {
			for _, item := range shown {
				if !item.Disabled {
					active["remove"]++
				}
			}
		}
		if showRest && len(selection) > 0 {
			active["rest"] = 1
		}
		presentation, err := preparePresentation(control.WithoutField(ctx), scope, id, nodes, active, extraSlots)
		if err != nil {
			return err
		}
		wire.Presentation, wire.OwnsPresentationContent = presentation.Slots, presentation.OwnsContent
		if p.renderer != nil && (p.renderer.config.Tag != nil || p.renderer.config.MaxTagPlaceholder != nil) {
			wire.Presentation["rest"] = p.renderer.restPresentation()
		}
		if maxCount, ok := p.MaxCount.Get(); ok {
			wire.MaxCount = &maxCount
		}
		wire.PreparedContent = p.PrepareContent || baseFrame != nil
		var rendererBanks, rendererRest templ.Component
		var rendererRestLabel content.Node
		if p.renderer != nil {
			wire.Renderer, err = p.renderer.wire(ctx)
			if err != nil {
				return err
			}
			initial, err := p.renderer.prepareInitial(ctx, selection, multiple, tagCount, wire.Disabled || conditionValue, wire.SearchValue, rootTitle)
			if err != nil {
				return err
			}
			shown, showRest, responsiveRest, omitted = initial.Selection, initial.ShowRest, initial.ResponsiveRest, initial.Omitted
			rendererBanks, rendererRest = initial.Banks, initial.Rest
			rendererRestLabel = initial.RestLabel
		}
		wire.OnSelect, wire.OnDeselect, wire.OnClear = selectedEvent, deselectedEvent, clearedEvent
		familyClass := ""
		rootStyles := templ.Classes(selectedSemantics.ClassNames["root"], wire.RootClass, settings.CSSVar.Key, prefix+"-css-var", hash).String()
		if baseFrame != nil {
			if baseFrame.Prefix != prefix {
				familyClass = baseFrame.Prefix
			}
			classNames := templ.Classes(wire.RootClass, selectedSemantics.ClassNames["root"])
			if baseFrame.Component == "cascader" {
				rootStyles = templ.Classes(classNames, prefix+"-css-var", baseFrame.Prefix+"-css-var", hash, settings.CSSVar.Key).String()
			} else {
				rootStyles = templ.Classes(classNames, settings.CSSVar.Key, prefix+"-css-var", baseFrame.Prefix+"-css-var", hash).String()
			}
		}
		classes := templ.Classes(prefix, familyClass,
			templ.KV(prefix+"-lg", size == config.Large), templ.KV(prefix+"-sm", size == config.Small),
			templ.KV(prefix+"-rtl", settings.Direction == config.RTL), prefix+"-"+string(variant),
			templ.KV(prefix+"-in-form-item", control.IsFormItemInput(ctx)),
			templ.KV(prefix+"-status-"+status, status != ""), templ.KV(prefix+"-has-feedback", wire.HasFeedback),
			wire.CompactClass, wire.CallerClass, rootStyles,
			templ.KV(prefix+"-multiple", multiple), templ.KV(prefix+"-single", !multiple),
			templ.KV(prefix+"-allow-clear", canClear), templ.KV(prefix+"-show-arrow", hasSuffix),
			templ.KV(prefix+"-disabled", wire.Disabled || conditionValue), templ.KV(prefix+"-loading", p.Loading),
			templ.KV(prefix+"-customize-input", p.combobox && family.CustomInput != nil),
			templ.KV(prefix+"-show-search", searchEnabled)).String()
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		if wire.AutoComplete != nil {
			if _, ok := attrs["autocomplete"]; !ok {
				attrs["autocomplete"] = *wire.AutoComplete
			}
		}
		for k, v := range control.FieldAttrs(ctx, attrs) {
			attrs[k] = v
		}
		var customInput templ.Component
		if p.combobox && family.CustomInput != nil {
			if err = validateCustomInputSemantics(semantics); err != nil {
				return err
			}
			customInput, wire.CustomInput, err = prepareCustomInput(ctx, family.CustomInput, id, inputID, prefix, inputValue, placeholder, wire.Disabled || conditionValue, p.AutoFocus, attrs, selectedSemantics)
			if err != nil {
				return err
			}
		}
		var basePopup templ.Component
		if p.combobox && family.PopupRender != nil {
			var kind string
			marker := &popupOrigin{owner: id}
			basePopup, kind, err = popupcontent.Prepare(ctx, scope, id, marker.component(), family.PopupRender)
			if err != nil {
				return err
			}
			wire.PopupTemplate = &kind
		}
		encoded, err := protocol.Marshal("SelectBoxConfig", wire)
		if err != nil {
			return err
		}
		field := control.FieldRoot(ctx)
		if field == nil {
			field = templ.Attributes{}
		}
		for name, value := range compact.Attributes(compact.Current(ctx)) {
			field[name] = value
		}
		if baseFrame != nil {
			switch baseFrame.Component {
			case "treeSelect":
				field["data-antgo-treeselect-style"] = ""
			case "cascader":
				field["data-antgo-cascader-style"] = ""
			}
		}
		field["data-antgo-input-status"] = p.Status
		if p.HasStatus {
			field["data-antgo-status-explicit"] = "true"
		}
		if p.combobox {
			field["data-antgo-select-combobox"] = "true"
		}
		field["data-antgo-select-variant"] = string(variant)
		if st := control.CurrentStatus(ctx); st != nil {
			field["data-antgo-field-status"] = status
			field["data-antgo-has-feedback"] = fmt.Sprint(st.HasFeedback)
			if st.ID != "" {
				field["data-antgo-status-owner"] = st.ID
			}
		}

		scope.Require("selectbox")
		restText := restLabel(omitted)
		restTitle := restText
		restTitleSet := true
		if nodes["rest"].IsSet() {
			restText = ""
			restTitle = slotTitle(nodes["rest"])
			restTitleSet = nodes["rest"].Kind() == "text" || nodes["rest"].Kind() == "number"
		}
		if rendererRest != nil {
			restText = ""
			restTitle, restTitleSet = rendererTitle(rendererRestLabel)
		}
		rendererTag := p.renderer != nil && p.renderer.config.Tag != nil
		if baseFrame != nil {
			basePopup = baseFrame.Popup
			rendererTag = rendererTag || baseFrame.CustomTag
			if baseFrame.CustomTag {
				rendererRest = presentation.Bodies["rest"]
			}
		}
		return template(view{RenderMode: string(mode), Components: p.Components, Role: p.Role, BasePopup: basePopup, CustomInput: customInput, RendererTag: rendererTag, RendererBanks: rendererBanks, RendererRest: rendererRest, Feedback: feedback, HasFeedback: wire.HasFeedback, FeedbackOwner: feedbackOwner, FeedbackInitial: feedbackInitial, ID: id, InputID: inputID, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), Classes: classes, Direction: string(settings.Direction), Search: wire.SearchValue, InputValue: inputValue, Disabled: wire.Disabled || conditionValue, SearchEnabled: searchEnabled, Multiple: multiple, AllowClear: canClear, Selection: shown, Attributes: attrs, FieldRoot: field, Semantics: selectedSemantics, Prepared: prepared, Presentation: presentation, PrefixVisible: nodes["prefix"].Renderable(), SuffixVisible: hasSuffix, SuffixContent: wire.ShowArrow, SuffixKey: suffixKey, Loading: p.Loading, ShowRest: showRest, ResponsiveRest: responsiveRest, RestEmpty: len(selection) == 0, RestText: restText, RestTitle: restTitle, RestTitleSet: restTitleSet, ClearLabel: clear.label, ClearTabIndex: clear.tabIndex}).Render(control.WithoutField(ctx), w)
	})
}
