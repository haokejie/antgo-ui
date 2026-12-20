package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/wave"
	"maps"
	"slices"
)

type Props struct {
	RenderMode                    rendering.Mode
	DividerVariant                string
	StepsVariant, TimelineVariant variantcontext.Variant
	Affix                         *LayoutConfig
	TargetContainer               container.Ref
	ID                            string
	Key                           key.Value
	Theme                         *theme.Config
	TokenBindings                 TokenBindings
	PrefixCls                     string
	IconPrefixCls                 string
	ComponentSize                 Size
	ComponentDisabled             option.Value[bool]
	Variant                       variantcontext.Variant
	AutoComplete                  *AutoCompleteConfig
	Select                        *SelectConfig
	Virtual                       option.Value[bool]
	// RenderEmpty supplies named empty content, with "*" as the default entry.
	RenderEmpty map[string]content.Node
	// PopupOverflow selects the clipping area for Select-family popups (viewport or scroll).
	PopupOverflow         string
	PopupMatchSelectWidth any
	Input                 *InputConfig
	InputNumber           *InputNumberConfig
	InputSearch           *InputSearchConfig
	InputPassword         *InputPasswordConfig
	OTP                   *OTPConfig
	TextArea              *InputConfig
	Button                *ButtonConfig
	Direction             Direction
	Locale                locale.Locale
	Switch                *semantic.Config
	Divider               *semantic.Config
	Skeleton              *semantic.Config
	Result                *semantic.Config
	Descriptions          *semantic.Config
	Segmented             *semantic.Config
	Slider                *semantic.Config
	Tree                  *semantic.Config
	Masonry               *semantic.Config
	Listy                 *semantic.Config
	Typography            *semantic.Config
	Image                 *ImageConfig
	Notification          *NotificationConfig
	Message               *MessageConfig
	Upload                *UploadConfig
	Mentions              *MentionsConfig
	Carousel              *LayoutConfig
	Calendar              *semantic.Config
	DatePicker            *DatePickerConfig
	TimePicker            *DatePickerConfig
	RangePicker           *RangePickerConfig
	Tour                  *TourConfig
	Transfer              *TransferConfig
	ColorPicker           *ColorPickerConfig
	Cascader              *CascaderConfig
	TreeSelect            *TreeSelectConfig
	Table                 *TableConfig
	List                  *ListConfig
	Drawer                *DrawerConfig
	App                   *AppConfig
	Modal                 *ModalConfig
	Pagination            *PaginationConfig
	Splitter              *semantic.Config
	Steps                 *semantic.Config
	Timeline              *semantic.Config
	Statistic             *semantic.Config
	QRCode                *semantic.Config
	Watermark             *semantic.Config
	BorderBeam            *semantic.Config
	Anchor                *semantic.Config
	Rate                  *semantic.Config
	Breadcrumb            *BreadcrumbConfig
	Dropdown              *semantic.Config
	Menu                  *MenuConfig
	Collapse              *CollapseConfig
	FloatButton           *FloatButtonConfig
	FloatButtonGroup      *FloatButtonGroupConfig
	Progress              *semantic.Config
	Checkbox              *semantic.Config
	Radio                 *semantic.Config
	Badge                 *semantic.Config
	Ribbon                *semantic.Config
	Tooltip               *TooltipConfig
	Popover               *PopoverConfig
	Popconfirm            *PopconfirmConfig
	PopupContainer        string
	Spin                  *SpinConfig
	Tag                   *TagConfig
	Alert                 *AlertConfig
	Layout                *LayoutConfig
	Avatar                *AvatarConfig
	Card                  *CardConfig
	CardMeta              *semantic.Config
	Tabs                  *TabsConfig
	Flex                  *FlexConfig
	Empty                 *EmptyConfig
	Space                 *SpaceConfig
	Wave                  *wave.Config
	Warning               *WarningConfig
	Form                  *FormConfig
}

// ValidateMessages contains partial templates using the pinned validation message keys.
// Nested groups use map[string]any; all leaf values must be strings.
type ValidateMessages map[string]any
type FormTooltipConfig struct {
	Title, Icon content.Node
	Placement   string
	Options     *TooltipConfig
}

type FormConfig struct {
	semantic.Config
	LabelAlign       string
	LabelWrap, Colon option.Value[bool]
	// RequiredMark accepts true, false or "optional".
	RequiredMark       any
	Tooltip            *FormTooltipConfig
	ValidateMessages   ValidateMessages
	ScrollToFirstError option.Value[bool]
	ScrollOptions      ScrollOptions
}

type OTPConfig struct {
	semantic.Config
	Variant variantcontext.Variant
}

type InputConfig struct {
	semantic.Config
	Variant      variantcontext.Variant
	AutoComplete option.Value[string]
	// AllowClear accepts bool or InputClearOptions; nil inherits no local value.
	AllowClear any
}

// InputSearchConfig replaces the inherited Search default object as a whole.
type InputSearchConfig struct {
	semantic.Config
	Variant    variantcontext.Variant
	SearchIcon content.Node
}

// InputPasswordConfig has independent defaults and finite boolean icon rendering.
type InputPasswordConfig struct {
	semantic.Config
	Variant    variantcontext.Variant
	IconRender func(bool) content.Node
}

type ButtonShape string
type ButtonVariant string

// ButtonConfig supplies whole-object Button defaults, also consumed by Search.
type ButtonConfig struct {
	Resolve         semantic.Ref
	Class           string
	Style           semantic.Style
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Color           string
	Variant         ButtonVariant
	Shape           ButtonShape
	AutoInsertSpace option.Value[bool]
	LoadingIcon     content.Node
}

func ButtonSemantic(value *ButtonConfig) *semantic.Config {
	if value == nil {
		return nil
	}
	return &semantic.Config{Resolve: value.Resolve, Class: value.Class, Style: value.Style, ClassNames: value.ClassNames, Styles: value.Styles}
}
func DecodeButton(value *protocol.ButtonDefaults) (*ButtonConfig, error) {
	if value == nil {
		return nil, nil
	}
	decoded := semanticstyles.Decode(&value.Semantic)
	if value.LoadingIcon != nil && value.LoadingIcon.Kind == "builtin" {
		return nil, fmt.Errorf("config: Button loadingIcon does not support builtin content")
	}
	icon, err := contents.Decode(value.LoadingIcon)
	if err != nil {
		return nil, err
	}
	out := &ButtonConfig{Resolve: decoded.Resolve, Class: decoded.Class, Style: decoded.Style, ClassNames: decoded.ClassNames, Styles: decoded.Styles, Color: value.Color, Variant: ButtonVariant(value.Variant), Shape: ButtonShape(value.Shape), LoadingIcon: icon}
	if value.AutoInsertSpace != nil {
		out.AutoInsertSpace = option.Some(*value.AutoInsertSpace)
	}
	return out, nil
}

// WarningConfig controls development diagnostics. A non-nil empty value resets inherited strict=false.
type WarningConfig struct{ Strict option.Value[bool] }

type Size string

const (
	Small  Size = "small"
	Medium Size = "medium"
	// Middle is the deprecated upstream spelling of Medium.
	Middle Size = "middle"
	Large  Size = "large"
)

type Direction string

const (
	LTR Direction = "ltr"
	RTL Direction = "rtl"
)

// FlexConfig supplies the native Flex context's vertical, className and style.
// A non-nil empty value replaces the inherited object, including vertical.
type FlexConfig struct {
	Vertical option.Value[bool]
	Class    string
	Style    semantic.Style
}

// LayoutConfig supplies only the Layout root's native className and style.
// A non-nil empty object replaces inherited configuration.
type AvatarConfig struct {
	Class string
	Style semantic.Style
}

type LayoutConfig struct {
	Class string
	Style semantic.Style
}

type CardVariant string

type CardConfig struct {
	semantic.Config
	Variant CardVariant
}

func EncodeProps(props Props) (protocol.ConfigSpec, error) {
	preferences, settingsErr := Spec(props.PrefixCls, props.IconPrefixCls, string(props.ComponentSize), props.ComponentDisabled, string(props.Direction), props.Locale, formMessages(props.Form))
	if err := props.RenderMode.Validate(); err != nil {
		return preferences, err
	}
	if props.RenderMode != "" {
		mode := string(props.RenderMode)
		preferences.RenderMode = &mode
	}
	if settingsErr == nil && props.RenderEmpty != nil {
		entries := make([]protocol.ConfigEmptyContent, 0, len(props.RenderEmpty))
		for _, key := range slices.Sorted(maps.Keys(props.RenderEmpty)) {
			node, err := contents.Encode(props.RenderEmpty[key])
			if err != nil {
				return preferences, err
			}
			if node == nil || node.Kind == "builtin" {
				return preferences, fmt.Errorf("config: RenderEmpty requires text, a registered content reference, or null")
			}
			entries = append(entries, protocol.ConfigEmptyContent{Component: key, Content: *node})
		}
		preferences.RenderEmpty = &entries
	}
	if props.DividerVariant != "" {
		v := props.DividerVariant
		preferences.DividerVariant = &v
	}
	if props.StepsVariant != "" {
		v := string(props.StepsVariant)
		preferences.StepsVariant = &v
	}
	if props.TimelineVariant != "" {
		v := string(props.TimelineVariant)
		preferences.TimelineVariant = &v
	}
	if props.Variant != "" {
		v := string(props.Variant)
		preferences.Variant = &v
	}
	if settingsErr == nil {
		preferences.AutoComplete, settingsErr = EncodeAutoComplete(props.AutoComplete)
	}
	if settingsErr == nil {
		preferences.Select, settingsErr = EncodeSelect(props.Select)
	}
	if props.Virtual.IsNull() {
		settingsErr = fmt.Errorf("config: virtual cannot be null")
	}
	if v, ok := props.Virtual.Get(); ok {
		preferences.Virtual = &v
	}
	if settingsErr == nil && SelectPopupWidthProvided(props.PopupMatchSelectWidth) {
		preferences.PopupMatchSelectWidth, _, settingsErr = SelectPopupWidth(props.PopupMatchSelectWidth)
	}

	if settingsErr == nil {
		preferences.Input, settingsErr = EncodeInput(props.Input)
	}
	if settingsErr == nil {
		preferences.InputNumber, settingsErr = EncodeInputNumber(props.InputNumber)
	}
	if settingsErr == nil {
		preferences.InputSearch, settingsErr = EncodeInputSearch(props.InputSearch)
	}
	if settingsErr == nil {
		preferences.InputPassword, settingsErr = EncodeInputPassword(props.InputPassword)
	}
	if settingsErr == nil {
		preferences.TextArea, settingsErr = EncodeInput(props.TextArea)
	}
	if settingsErr == nil {
		preferences.Otp, settingsErr = EncodeOTP(props.OTP)
	}
	if settingsErr == nil {
		preferences.Button, settingsErr = EncodeButton(props.Button)
	}
	if settingsErr == nil {
		preferences.TargetContainer, settingsErr = EncodeContainer(props.TargetContainer)
	}
	if props.Affix != nil {
		preferences.Affix = encodeLayout(props.Affix)
	}
	if props.PopupContainer != "" {
		v := props.PopupContainer
		preferences.PopupContainer = &v
	}
	if props.PopupOverflow != "" {
		overflow := props.PopupOverflow
		preferences.PopupOverflow = &overflow
	}
	if settingsErr == nil && props.Form != nil {
		preferences.FormPresentation, settingsErr = encodeFormPresentation(props.Form)
	}
	if settingsErr == nil && props.Form != nil {
		preferences.FormScroll, settingsErr = Scroll(props.Form.ScrollToFirstError, props.Form.ScrollOptions)
	}
	if settingsErr == nil && props.Warning != nil {
		preferences.Warning, settingsErr = Warning(props.Warning.Strict)
	}
	if settingsErr == nil {
		preferences.Empty, settingsErr = EncodeEmpty(props.Empty)
	}
	if settingsErr == nil {
		preferences.Space, settingsErr = EncodeSpace(props.Space)
	}
	preferences.Switch = semanticstyles.Encode(props.Switch)
	preferences.Divider = semanticstyles.Encode(props.Divider)
	preferences.Skeleton = semanticstyles.Encode(props.Skeleton)
	preferences.Result = semanticstyles.Encode(props.Result)
	preferences.Descriptions = semanticstyles.Encode(props.Descriptions)
	preferences.Segmented = semanticstyles.Encode(props.Segmented)
	preferences.Slider = semanticstyles.Encode(props.Slider)
	preferences.Tree = semanticstyles.Encode(props.Tree)
	preferences.Masonry = semanticstyles.Encode(props.Masonry)
	preferences.Listy = semanticstyles.Encode(props.Listy)
	preferences.Typography = semanticstyles.Encode(props.Typography)
	preferences.App = EncodeApp(props.App)
	preferences.Message = semanticstyles.Encode(props.Message)
	if settingsErr == nil {
		preferences.Upload, settingsErr = EncodeUpload(props.Upload)
	}
	if settingsErr == nil {
		preferences.Image, settingsErr = EncodeImage(props.Image)
	}
	if settingsErr == nil {
		preferences.Notification, settingsErr = EncodeNotification(props.Notification)
	}
	if settingsErr == nil {
		preferences.Mentions, settingsErr = EncodeMentions(props.Mentions)
	}
	if settingsErr == nil {
		preferences.Transfer, settingsErr = EncodeTransfer(props.Transfer)
	}
	if settingsErr == nil {
		preferences.List, settingsErr = EncodeList(props.List)
	}
	if settingsErr == nil {
		preferences.Table, settingsErr = EncodeTable(props.Table)
	}
	if settingsErr == nil {
		preferences.ColorPicker, settingsErr = EncodeColorPicker(props.ColorPicker)
	}
	if settingsErr == nil {
		preferences.Cascader, settingsErr = EncodeCascader(props.Cascader)
	}
	if settingsErr == nil {
		preferences.TreeSelect, settingsErr = EncodeTreeSelect(props.TreeSelect)
	}
	if settingsErr == nil {
		preferences.Drawer, settingsErr = EncodeDrawer(props.Drawer)
	}
	if settingsErr == nil {
		preferences.Modal, settingsErr = EncodeModal(props.Modal)
	}
	if settingsErr == nil {
		preferences.Pagination, settingsErr = EncodePagination(props.Pagination)
	}
	preferences.Splitter = EncodeSplitter(props.Splitter)
	preferences.Steps = semanticstyles.Encode(props.Steps)
	preferences.Timeline = semanticstyles.Encode(props.Timeline)
	if settingsErr == nil {
		preferences.Menu, settingsErr = EncodeMenu(props.Menu)
	}
	if settingsErr == nil {
		preferences.Collapse, settingsErr = EncodeCollapse(props.Collapse)
	}
	preferences.Statistic = semanticstyles.Encode(props.Statistic)
	preferences.Qrcode = semanticstyles.Encode(props.QRCode)
	preferences.Watermark = semanticstyles.Encode(props.Watermark)
	preferences.BorderBeam = semanticstyles.Encode(props.BorderBeam)
	if settingsErr == nil {
		preferences.Breadcrumb, settingsErr = EncodeBreadcrumb(props.Breadcrumb)
	}
	preferences.Dropdown = semanticstyles.Encode(props.Dropdown)
	preferences.Anchor = semanticstyles.Encode(props.Anchor)
	preferences.Rate = semanticstyles.Encode(props.Rate)
	if settingsErr == nil {
		preferences.FloatButton, settingsErr = EncodeFloatButton(props.FloatButton)
	}
	if settingsErr == nil {
		preferences.FloatButtonGroup, settingsErr = EncodeFloatButtonGroup(props.FloatButtonGroup)
	}
	preferences.CardMeta = semanticstyles.Encode(props.CardMeta)
	if settingsErr == nil {
		preferences.Tabs, settingsErr = EncodeTabs(props.Tabs)
	}
	if props.Card != nil {
		preferences.Card = &protocol.CardDefaults{Semantic: *semanticstyles.Encode(&props.Card.Config), Variant: string(props.Card.Variant)}
	}
	preferences.Progress = semanticstyles.Encode(props.Progress)
	preferences.Checkbox = semanticstyles.Encode(props.Checkbox)
	preferences.Radio = semanticstyles.Encode(props.Radio)
	preferences.Badge = semanticstyles.Encode(props.Badge)
	preferences.Ribbon = semanticstyles.Encode(props.Ribbon)
	if settingsErr == nil {
		preferences.Tooltip, settingsErr = EncodeTooltip(props.Tooltip)
	}
	if settingsErr == nil {
		preferences.Popover, settingsErr = EncodePopover(props.Popover)
	}
	if settingsErr == nil {
		preferences.Popconfirm, settingsErr = EncodePopconfirm(props.Popconfirm)
	}
	if settingsErr == nil {
		preferences.Spin, settingsErr = EncodeSpin(props.Spin)
	}
	if settingsErr == nil {
		preferences.Tag, settingsErr = EncodeTag(props.Tag)
	}
	if settingsErr == nil {
		preferences.Alert, settingsErr = EncodeAlert(props.Alert)
	}
	preferences.Layout = encodeLayout(props.Layout)
	preferences.Carousel = encodeLayout(props.Carousel)
	preferences.Calendar = semanticstyles.Encode(props.Calendar)
	if settingsErr == nil {
		preferences.DatePicker, settingsErr = EncodeDatePicker(props.DatePicker)
	}
	if settingsErr == nil {
		preferences.TimePicker, settingsErr = EncodeTimePicker(props.TimePicker)
	}
	if settingsErr == nil {
		preferences.RangePicker, settingsErr = EncodeRangePicker(props.RangePicker)
	}
	if settingsErr == nil {
		preferences.Tour, settingsErr = EncodeTour(props.Tour)
	}
	if props.Avatar != nil {
		preferences.Avatar = &protocol.LayoutDefaults{Class: props.Avatar.Class, Style: semanticstyles.MergeStyle(props.Avatar.Style)}
	}
	if settingsErr == nil && props.Flex != nil {
		preferences.Flex, settingsErr = Flex(props.Flex.Vertical, props.Flex.Class, props.Flex.Style)
	}
	if settingsErr == nil {
		preferences.Wave, settingsErr = EncodeWave(props.Wave)
	}
	return preferences, settingsErr
}
func encodeLayout(value *LayoutConfig) *protocol.LayoutDefaults {
	if value == nil {
		return nil
	}
	return &protocol.LayoutDefaults{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style)}
}

func formMessages(form *FormConfig) map[string]any {
	if form == nil {
		return nil
	}
	return form.ValidateMessages
}
