// Package config provides transparent, request-local configuration scopes.
package config

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"maps"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/wave"
)

const RootScope = configuration.RootScope

// TooltipConfig supplies immutable request-local Tooltip defaults.
type TooltipConfig = configuration.TooltipConfig

// PopoverConfig supplies immutable Popover defaults.
type PopoverConfig = configuration.PopoverConfig
type PopconfirmConfig = configuration.PopconfirmConfig
type DrawerConfig = configuration.DrawerConfig
type AppConfig = configuration.AppConfig
type ModalConfig = configuration.ModalConfig
type ModalMaskConfig = configuration.ModalMaskConfig
type ModalClosableConfig = configuration.ModalClosableConfig
type ModalFocusableConfig = configuration.ModalFocusableConfig
type PaginationConfig = configuration.PaginationConfig
type PaginationSizeChanger = configuration.PaginationSizeChanger
type TableScrollConfig = configuration.TableScrollConfig
type TableConfig = configuration.TableConfig
type ColorPickerConfig = configuration.ColorPickerConfig
type CascaderConfig = configuration.CascaderConfig
type TreeSelectConfig = configuration.TreeSelectConfig
type ListConfig = configuration.ListConfig
type ImageConfig = configuration.ImageConfig
type ImagePreviewConfig = configuration.ImagePreviewConfig
type ImageMaskConfig = configuration.ImageMaskConfig
type NotificationConfig = configuration.NotificationConfig
type MessageConfig = semantic.Config
type UploadConfig = configuration.UploadConfig
type UploadAcceptConfig = configuration.UploadAcceptConfig
type UploadRequestSource = configuration.UploadRequestSource
type MentionsConfig = configuration.MentionsConfig
type CarouselConfig = configuration.LayoutConfig
type TourConfig = configuration.TourConfig
type DatePickerConfig = configuration.DatePickerConfig
type TimePickerConfig = configuration.DatePickerConfig
type RangePickerConfig = configuration.RangePickerConfig
type TransferConfig = configuration.TransferConfig
type DrawerMaskConfig = configuration.DrawerMaskConfig
type DrawerClosableConfig = configuration.DrawerClosableConfig
type DrawerFocusableConfig = configuration.DrawerFocusableConfig

// Props configures a root page or a transparent local Provider.
type Props = configuration.Props

// TokenBindings maps theme token names to state.Bind or state.Field sources.
type TokenBindings = configuration.TokenBindings

type ValidateMessages = configuration.ValidateMessages
type ScrollOptions = configuration.ScrollOptions
type FormConfig = configuration.FormConfig
type FormTooltipConfig = configuration.FormTooltipConfig
type WarningConfig = configuration.WarningConfig

func decodeWarning(value *protocol.WarningConfig) *WarningConfig {
	if value == nil {
		return nil
	}
	result := &WarningConfig{}
	if value.Strict != nil {
		result.Strict = option.Some(*value.Strict)
	}
	return result
}

type Size = configuration.Size

const (
	Small  = configuration.Small
	Medium = configuration.Medium
	// Middle is the deprecated upstream spelling of Medium.
	Middle = configuration.Middle
	Large  = configuration.Large
)

type Direction = configuration.Direction

const (
	LTR = configuration.LTR
	RTL = configuration.RTL
)

type BreadcrumbConfig = configuration.BreadcrumbConfig
type MenuConfig = configuration.MenuConfig
type CollapseConfig = configuration.CollapseConfig
type FloatButtonConfig = configuration.FloatButtonConfig
type FloatButtonGroupConfig = configuration.FloatButtonGroupConfig

type Resolved struct {
	// RenderMode is the inherited first-view preference, or Auto at the root.
	RenderMode                    rendering.Mode
	DividerVariant                string
	StepsVariant, TimelineVariant Variant
	Affix                         *LayoutConfig
	TargetContainer               container.Ref
	CSSVar                        theme.CSSVarResolved
	PrefixCls                     string
	IconPrefixCls                 string
	ComponentSize                 Size
	ComponentDisabled             bool
	Variant                       Variant
	AutoComplete                  *AutoCompleteConfig
	Select                        *SelectConfig
	Virtual                       option.Value[bool]
	// PopupOverflow selects the clipping area for Select-family popups (viewport or scroll).
	PopupOverflow         string
	PopupMatchSelectWidth any
	Input                 *InputConfig
	InputNumber           *InputNumberConfig
	InputSearch           *InputSearchConfig
	InputPassword         *InputPasswordConfig
	OTP                   *OTPConfig
	TextArea              *TextAreaConfig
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
	Carousel              *CarouselConfig
	Calendar              *semantic.Config
	DatePicker            *DatePickerConfig
	TimePicker            *TimePickerConfig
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
	Form                  FormConfig
}

func CurrentConfig(ctx context.Context) (Resolved, error) {
	settings, err := configuration.CurrentSettings(ctx)
	if err != nil {
		return Resolved{}, err
	}
	language, err := configuration.CurrentLocale(ctx)
	if err != nil {
		return Resolved{}, err
	}
	namespace, err := configuration.CurrentNamespace(ctx)
	if err != nil {
		return Resolved{}, err
	}
	waveConfig, err := configuration.DecodeWave(settings.Wave)
	if err != nil {
		return Resolved{}, err
	}
	alert, err := configuration.DecodeAlert(settings.Alert)
	if err != nil {
		return Resolved{}, err
	}
	breadcrumb, err := configuration.DecodeBreadcrumb(settings.Breadcrumb)
	if err != nil {
		return Resolved{}, err
	}
	menu, err := configuration.DecodeMenu(settings.Menu)
	if err != nil {
		return Resolved{}, err
	}
	collapse, err := configuration.DecodeCollapse(settings.Collapse)
	if err != nil {
		return Resolved{}, err
	}
	floatButton, err := configuration.DecodeFloatButton(settings.FloatButton)
	if err != nil {
		return Resolved{}, err
	}
	floatButtonGroup, err := configuration.DecodeFloatButtonGroup(settings.FloatButtonGroup)
	if err != nil {
		return Resolved{}, err
	}

	tag, err := configuration.DecodeTag(settings.Tag)
	if err != nil {
		return Resolved{}, err
	}
	space, err := configuration.DecodeSpace(settings.Space)
	if err != nil {
		return Resolved{}, err
	}
	empty, err := configuration.DecodeEmpty(settings.Empty)
	if err != nil {
		return Resolved{}, err
	}
	tabs, err := configuration.DecodeTabs(settings.Tabs)
	if err != nil {
		return Resolved{}, err
	}
	spin, err := configuration.DecodeSpin(settings.Spin)
	if err != nil {
		return Resolved{}, err
	}
	form, err := configuration.DecodeFormPresentation(settings.FormPresentation)
	if err != nil {
		return Resolved{}, err
	}
	form.ValidateMessages = configuration.MessageValues(settings.FormMessages)
	popupOverflow := "viewport"
	if settings.PopupOverflow != nil {
		popupOverflow = *settings.PopupOverflow
	}
	if scroll := settings.FormScroll; scroll != nil {
		form.ScrollToFirstError = option.Some(scroll.Enabled)
		form.ScrollOptions = ScrollOptions{Behavior: scroll.Options.Behavior, Block: scroll.Options.Block, Inline: scroll.Options.Inline, ScrollMode: scroll.Options.ScrollMode, Focus: scroll.Options.Focus, Boundary: scroll.Options.Boundary, SkipOverflowHiddenElements: scroll.Options.SkipOverflowHiddenElements}
	}
	popupContainer := ""
	if settings.PopupContainer != nil {
		popupContainer = *settings.PopupContainer
	}
	var dividerVariant string
	var stepsVariant, timelineVariant Variant
	if settings.DividerVariant != nil {
		dividerVariant = *settings.DividerVariant
	}
	if settings.StepsVariant != nil {
		stepsVariant = Variant(*settings.StepsVariant)
	}
	if settings.TimelineVariant != nil {
		timelineVariant = Variant(*settings.TimelineVariant)
	}
	variant := Variant("")
	if settings.Variant != nil {
		variant = Variant(*settings.Variant)
	}
	popupWidth, err := configuration.DecodeSelectPopupWidth(settings.PopupMatchSelectWidth)
	if err != nil {
		return Resolved{}, err
	}
	virtual := option.Value[bool]{}
	if settings.Virtual != nil {
		virtual = option.Some(*settings.Virtual)
	}
	imageDefaults, err := configuration.DecodeImage(settings.Image)
	if err != nil {
		return Resolved{}, err
	}
	notificationDefaults, err := configuration.DecodeNotification(settings.Notification)
	if err != nil {
		return Resolved{}, err
	}
	mentionsDefaults, err := configuration.DecodeMentions(settings.Mentions)
	if err != nil {
		return Resolved{}, err
	}
	tableDefaults, err := configuration.DecodeTable(settings.Table)
	if err != nil {
		return Resolved{}, err
	}
	datePickerDefaults, err := configuration.DecodeDatePicker(settings.DatePicker)
	if err != nil {
		return Resolved{}, err
	}
	timePickerDefaults, err := configuration.DecodeTimePicker(settings.TimePicker)
	if err != nil {
		return Resolved{}, err
	}
	rangePickerDefaults, err := configuration.DecodeRangePicker(settings.RangePicker)
	if err != nil {
		return Resolved{}, err
	}
	tourDefaults, err := configuration.DecodeTour(settings.Tour)
	if err != nil {
		return Resolved{}, err
	}
	transferDefaults, err := configuration.DecodeTransfer(settings.Transfer)
	if err != nil {
		return Resolved{}, err
	}
	autoCompleteDefaults, err := configuration.DecodeAutoComplete(settings.AutoComplete)
	if err != nil {
		return Resolved{}, err
	}
	selectDefaults, err := configuration.DecodeSelect(settings.Select)
	if err != nil {
		return Resolved{}, err
	}
	input, err := configuration.DecodeInput(settings.Input)
	if err != nil {
		return Resolved{}, err
	}
	inputNumber, err := configuration.DecodeInputNumber(settings.InputNumber)
	if err != nil {
		return Resolved{}, err
	}
	inputSearch, err := configuration.DecodeInputSearch(settings.InputSearch)
	if err != nil {
		return Resolved{}, err
	}
	button, err := configuration.DecodeButton(settings.Button)
	if err != nil {
		return Resolved{}, err
	}
	inputPassword, err := configuration.DecodeInputPassword(settings.InputPassword)
	if err != nil {
		return Resolved{}, err
	}
	textArea, err := configuration.DecodeInput(settings.TextArea)
	if err != nil {
		return Resolved{}, err
	}
	otp, err := configuration.DecodeOTP(settings.Otp)
	if err != nil {
		return Resolved{}, err
	}
	targetContainer, err := configuration.DecodeContainer(settings.TargetContainer)
	if err != nil {
		return Resolved{}, err
	}
	drawer, err := configuration.DecodeDrawer(settings.Drawer)
	if err != nil {
		return Resolved{}, err
	}
	modal, err := configuration.DecodeModal(settings.Modal)
	if err != nil {
		return Resolved{}, err
	}
	cascaderDefaults, err := configuration.DecodeCascader(settings.Cascader)
	if err != nil {
		return Resolved{}, err
	}
	treeSelectDefaults, err := configuration.DecodeTreeSelect(settings.TreeSelect)
	if err != nil {
		return Resolved{}, err
	}
	uploadDefaults, err := configuration.DecodeUpload(settings.Upload)
	if err != nil {
		return Resolved{}, err
	}
	mode := rendering.Auto
	if settings.RenderMode != nil {
		mode = rendering.Mode(*settings.RenderMode)
	}
	return Resolved{RenderMode: mode, DividerVariant: dividerVariant, StepsVariant: stepsVariant, TimelineVariant: timelineVariant, Upload: uploadDefaults, App: configuration.DecodeApp(settings.App), Virtual: virtual, PopupMatchSelectWidth: popupWidth, AutoComplete: autoCompleteDefaults, Select: selectDefaults, Affix: decodeLayout(settings.Affix), TargetContainer: targetContainer, OTP: otp, TextArea: textArea, InputPassword: inputPassword, Variant: variant, Input: input, InputNumber: inputNumber, InputSearch: inputSearch, Button: button, PopupContainer: popupContainer, PopupOverflow: popupOverflow, CSSVar: theme.CSSVarResolved{Prefix: namespace.Prefix, Key: namespace.Key}, PrefixCls: settings.PrefixCls, IconPrefixCls: settings.IconPrefixCls, ComponentSize: Size(settings.Size), ComponentDisabled: settings.Disabled, Direction: Direction(settings.Direction), Locale: language, Form: form, Switch: semanticstyles.Decode(settings.Switch), Divider: semanticstyles.Decode(settings.Divider), Skeleton: semanticstyles.Decode(settings.Skeleton), Result: semanticstyles.Decode(settings.Result), Descriptions: semanticstyles.Decode(settings.Descriptions), Segmented: semanticstyles.Decode(settings.Segmented), Slider: semanticstyles.Decode(settings.Slider), Tree: semanticstyles.Decode(settings.Tree), Masonry: semanticstyles.Decode(settings.Masonry), Listy: semanticstyles.Decode(settings.Listy), Typography: semanticstyles.Decode(settings.Typography), Image: imageDefaults, Notification: notificationDefaults, Message: semanticstyles.Decode(settings.Message), Carousel: decodeLayout(settings.Carousel), Tour: tourDefaults, Calendar: semanticstyles.Decode(settings.Calendar), DatePicker: datePickerDefaults, TimePicker: timePickerDefaults, RangePicker: rangePickerDefaults, Mentions: mentionsDefaults, Transfer: transferDefaults, Table: tableDefaults, ColorPicker: configuration.DecodeColorPicker(settings.ColorPicker), Cascader: cascaderDefaults, TreeSelect: treeSelectDefaults, List: configuration.DecodeList(settings.List), Drawer: drawer, Modal: modal, Pagination: configuration.DecodePagination(settings.Pagination), Splitter: semanticstyles.Decode(settings.Splitter), Steps: semanticstyles.Decode(settings.Steps), Timeline: semanticstyles.Decode(settings.Timeline), Statistic: semanticstyles.Decode(settings.Statistic), QRCode: semanticstyles.Decode(settings.Qrcode), Watermark: semanticstyles.Decode(settings.Watermark), BorderBeam: semanticstyles.Decode(settings.BorderBeam), Breadcrumb: breadcrumb, Dropdown: semanticstyles.Decode(settings.Dropdown), Anchor: semanticstyles.Decode(settings.Anchor), Rate: semanticstyles.Decode(settings.Rate), Menu: menu, Collapse: collapse, FloatButton: floatButton, FloatButtonGroup: floatButtonGroup, Progress: semanticstyles.Decode(settings.Progress), Checkbox: semanticstyles.Decode(settings.Checkbox), Radio: semanticstyles.Decode(settings.Radio), Badge: semanticstyles.Decode(settings.Badge), Ribbon: semanticstyles.Decode(settings.Ribbon), Tooltip: configuration.DecodeTooltip(settings.Tooltip), Popover: configuration.DecodePopover(settings.Popover), Popconfirm: configuration.DecodePopconfirm(settings.Popconfirm), Spin: spin, Tag: tag, Alert: alert, Flex: decodeFlex(settings.Flex), Empty: empty, Space: space, Layout: decodeLayout(settings.Layout), Avatar: decodeAvatar(settings.Avatar), Card: decodeCard(settings.Card), CardMeta: semanticstyles.Decode(settings.CardMeta), Tabs: tabs, Wave: waveConfig, Warning: decodeWarning(settings.Warning)}, nil
}
func Prefix(ctx context.Context, suffix, custom string) (string, error) {
	settings, err := configuration.CurrentSettings(ctx)
	if err != nil {
		return "", err
	}
	return configuration.Prefix(settings.PrefixCls, suffix, custom)
}

// Provider changes component configuration without adding a DOM wrapper.
func Provider(props Props, children ...templ.Component) templ.Component {
	config := theme.Config{}
	if props.Theme != nil {
		config = *props.Theme
	}
	bindings := maps.Clone(props.TokenBindings)
	snapshot, err := config.MarshalJSON()
	var selectSearch any
	if props.Select != nil {
		selectSearch = configuration.CloneSelectSearch(props.Select.ShowSearch)
	}
	preferences, settingsErr := configuration.EncodeProps(props)
	settingsSnapshot, marshalErr := protocol.Marshal("ConfigSpec", preferences)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if settingsErr != nil {
			return settingsErr
		}
		if marshalErr != nil {
			return marshalErr
		}
		if err != nil {
			return err
		}
		var config theme.Config
		if err := json.Unmarshal(snapshot, &config); err != nil {
			return err
		}
		manager, err := configuration.From(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id := scope.Identity(ctx, props.ID, "theme", props.Key)
		settings, err := protocol.Decode[protocol.ConfigSpec]("ConfigSpec", settingsSnapshot)
		if err != nil {
			return err
		}
		config, sources, err := configuration.BindTheme(ctx, config, bindings)
		if err != nil {
			return err
		}
		ctx, err = manager.Register(ctx, id, config, settings, props.Theme != nil || len(sources) > 0)
		if err != nil {
			return err
		}
		err = manager.BindTokens(id, sources)
		if err != nil {
			return err
		}
		if err := configuration.AttachSelectSearchEvent(ctx, selectSearch); err != nil {
			return err
		}
		ctx, merged := render.Children(ctx, children)
		if err := render.Group(merged...).Render(ctx, w); err != nil {
			return err
		}
		if settings.Tooltip != nil && settings.Tooltip.Unique != nil && *settings.Tooltip.Unique {
			return render.TooltipProviderMarker(ctx, w, "config:"+id)
		}
		return nil
	})
}
func Current(ctx context.Context) (theme.Resolved, error) { return configuration.Current(ctx) }
func ScopeID(ctx context.Context) (string, error)         { return render.ThemeID(ctx) }

func decodeAvatar(v *protocol.LayoutDefaults) *AvatarConfig {
	if v == nil {
		return nil
	}
	return &AvatarConfig{Class: v.Class, Style: semanticstyles.MergeStyle(v.Style)}
}

func decodeCard(v *protocol.CardDefaults) *CardConfig {
	if v == nil {
		return nil
	}
	return &CardConfig{Config: *semanticstyles.Decode(&v.Semantic), Variant: CardVariant(v.Variant)}
}
