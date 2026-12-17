package configuration

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"regexp"
	"unicode/utf8"
)

var classPrefix = regexp.MustCompile(`^[^\x00-\x20\x7f-\x9f]+$`)
var emptyComponentName = regexp.MustCompile(`^(\*|[A-Z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)?)$`)

func EmptyContent(ctx context.Context, component string, explicit content.Node) (content.Node, error) {
	if explicit.IsSet() {
		return explicit, nil
	}
	settings, err := CurrentSettings(ctx)
	if err != nil {
		return content.Node{}, err
	}
	if settings.RenderEmpty == nil {
		return content.Node{}, nil
	}
	var fallback *protocol.ContentNode
	for _, slot := range *settings.RenderEmpty {
		if slot.Component == component {
			return contents.Decode(&slot.Content)
		}
		if slot.Component == "*" {
			fallback = &slot.Content
		}
	}
	return contents.Decode(fallback)
}

func Warning(strict option.Value[bool]) (*protocol.WarningConfig, error) {
	if strict.IsNull() {
		return nil, fmt.Errorf("config: warning.strict cannot be null")
	}
	result := &protocol.WarningConfig{}
	if v, ok := strict.Get(); ok {
		result.Strict = &v
	}
	return result, nil
}

func Spec(prefix, iconPrefix, size string, disabled option.Value[bool], direction string, language locale.Locale, messages map[string]any) (protocol.ConfigSpec, error) {
	formMessages, err := Messages(messages)
	if err != nil {
		return protocol.ConfigSpec{}, err
	}
	spec := protocol.ConfigSpec{FormMessages: formMessages}
	if prefix != "" {
		spec.PrefixCls = &prefix
	}
	if iconPrefix != "" {
		spec.IconPrefixCls = &iconPrefix
	}
	if size != "" {
		spec.Size = &size
	}
	if direction != "" {
		spec.Direction = &direction
	}
	if disabled.IsNull() {
		return spec, fmt.Errorf("config: componentDisabled cannot be null")
	}
	if value, ok := disabled.Get(); ok {
		spec.Disabled = &value
	}
	if language.IsSet() {
		data, err := language.MarshalJSON()
		if err != nil {
			return spec, err
		}
		value, err := protocol.Decode[protocol.LocaleSpec]("LocaleSpec", data)
		if err != nil {
			return spec, err
		}
		spec.Locale = &value
	}
	return spec, validateSpec(spec)
}
func validateSpec(spec protocol.ConfigSpec) error {
	if spec.RenderEmpty != nil {
		seenEmpty := make(map[string]bool, len(*spec.RenderEmpty))
		for _, slot := range *spec.RenderEmpty {
			if !emptyComponentName.MatchString(slot.Component) || seenEmpty[slot.Component] || slot.Content.Kind == "builtin" {
				return fmt.Errorf("config: invalid RenderEmpty entry %q", slot.Component)
			}
			if _, err := contents.Decode(&slot.Content); err != nil {
				return err
			}
			seenEmpty[slot.Component] = true
		}
	}
	if err := validateApp(spec.App); err != nil {
		return err
	}
	if err := validateColorPicker(spec.ColorPicker); err != nil {
		return err
	}
	if err := validateCascader(spec.Cascader); err != nil {
		return err
	}
	if err := validateTreeSelect(spec.TreeSelect); err != nil {
		return err
	}
	if err := validateDatePicker(spec.DatePicker); err != nil {
		return err
	}
	if err := validateTimePicker(spec.TimePicker); err != nil {
		return err
	}
	if err := validateTable(spec.Table); err != nil {
		return err
	}
	if err := validateRangePicker(spec.RangePicker); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Calendar, CalendarSemanticParts()...); err != nil {
		return err
	}
	if err := validateTour(spec.Tour); err != nil {
		return err
	}
	if spec.Carousel != nil {
		if err := semanticstyles.ValidateDefaults(&protocol.SemanticDefaults{Style: spec.Carousel.Style, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}, "root"); err != nil {
			return err
		}
	}
	if _, err := DecodeContainer(spec.TargetContainer); err != nil {
		return err
	}
	if spec.Affix != nil {
		if err := semanticstyles.ValidateDefaults(&protocol.SemanticDefaults{Style: spec.Affix.Style, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}, "root"); err != nil {
			return err
		}
	}
	if spec.Button != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Button.Semantic, "root", "icon", "content"); err != nil {
			return err
		}
	}
	if _, err := DecodeButton(spec.Button); err != nil {
		return err
	}
	if spec.Otp != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Otp.Semantic, "root", "input", "separator"); err != nil {
			return err
		}
		if _, err := DecodeOTP(spec.Otp); err != nil {
			return err
		}
	}
	if spec.TextArea != nil {
		if err := semanticstyles.ValidateDefaults(&spec.TextArea.Semantic, "root", "textarea", "clear", "count"); err != nil {
			return err
		}
		if _, err := DecodeInput(spec.TextArea); err != nil {
			return err
		}
	}
	if spec.InputPassword != nil {
		if err := semanticstyles.ValidateDefaults(&spec.InputPassword.Semantic, "root", "input", "prefix", "suffix", "clear", "count"); err != nil {
			return err
		}
		if _, err := DecodeInputPassword(spec.InputPassword); err != nil {
			return err
		}
	}
	if spec.InputSearch != nil {
		if err := semanticstyles.ValidateDefaults(&spec.InputSearch.Semantic, "root", "input", "prefix", "suffix", "clear", "count", "button", "button.root", "button.icon", "button.content"); err != nil {
			return err
		}
		if _, err := DecodeInputSearch(spec.InputSearch); err != nil {
			return err
		}
	}
	if _, err := DecodeSelectPopupWidth(spec.PopupMatchSelectWidth); err != nil {
		return err
	}
	if _, err := DecodeAutoComplete(spec.AutoComplete); err != nil {
		return err
	}
	if spec.Select != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Select.Semantic, "root", "prefix", "suffix", "input", "placeholder", "content", "item", "itemContent", "itemRemove", "clear", "popup.root", "popup.list", "popup.listItem"); err != nil {
			return err
		}
		if _, err := DecodeSelect(spec.Select); err != nil {
			return err
		}
	}
	if spec.Input != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Input.Semantic, "root", "input", "prefix", "suffix", "clear", "count"); err != nil {
			return err
		}
		if _, err := DecodeInput(spec.Input); err != nil {
			return err
		}
	}
	if spec.InputNumber != nil {
		if err := semanticstyles.ValidateDefaults(&spec.InputNumber.Semantic, "root", "prefix", "suffix", "input", "actions", "clear"); err != nil {
			return err
		}
		if _, err := DecodeInputNumber(spec.InputNumber); err != nil {
			return err
		}
	}
	if spec.Tabs != nil {
		for _, node := range []*protocol.ContentNode{spec.Tabs.AddIcon, spec.Tabs.RemoveIcon, spec.Tabs.MoreIcon} {
			if _, e := contents.Decode(node); e != nil {
				return e
			}
		}

		if err := semanticstyles.ValidateDefaults(&spec.Tabs.Semantic, "root", "item", "remove", "indicator", "body", "content", "header", "popup.root"); err != nil {
			return err
		}
	}
	if spec.Card != nil {
		if spec.Card.Variant != "" && spec.Card.Variant != "outlined" && spec.Card.Variant != "borderless" {
			return fmt.Errorf("config: invalid Card variant")
		}
		if err := semanticstyles.ValidateDefaults(&spec.Card.Semantic, "root", "header", "body", "extra", "title", "actions", "cover"); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateDefaults(spec.CardMeta, "root", "section", "avatar", "title", "description"); err != nil {
		return err
	}
	if err := validatePopconfirm(spec.Popconfirm); err != nil {
		return err
	}
	if err := validatePopover(spec.Popover); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Progress, "root", "body", "rail", "track", "indicator"); err != nil {
		return err
	}
	if err := validateTooltip(spec.Tooltip); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Badge, "root", "indicator"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Ribbon, "root", "content", "indicator"); err != nil {
		return err
	}
	if _, err := DecodeWave(spec.Wave); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Switch, "root", "content", "indicator"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Divider, "root", "rail", "content"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Skeleton, "root", "header", "section", "avatar", "title", "paragraph"); err != nil {
		return err
	}
	if spec.PopupOverflow != nil && *spec.PopupOverflow != "viewport" && *spec.PopupOverflow != "scroll" {
		return fmt.Errorf("config: invalid popup overflow %q", *spec.PopupOverflow)
	}
	if err := validateFormPresentation(spec.FormPresentation); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Checkbox, "root", "icon", "label"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Radio, "root", "icon", "label"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Result, "root", "icon", "title", "subTitle", "extra", "body"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Descriptions, "root", "header", "title", "extra", "label", "content"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Segmented, "root", "item", "label", "icon"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Slider, "root", "tracks", "track", "rail", "handle"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Tree, "root", "item", "itemIcon", "itemTitle", "itemSwitcher"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Masonry, "root", "item"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Listy, "root", "item", "groupHeader"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Typography, "root", "actions", "action", "textarea"); err != nil {
		return err
	}
	if spec.List != nil {
		style := spec.List.Style
		style.Part = "root"
		if err := semanticstyles.Validate([]protocol.SemanticState{{Key: "ordinary", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{style}}}, "root"); err != nil {
			return err
		}
		if spec.List.Item != nil {
			if spec.List.Item.Class != "" || len(spec.List.Item.Style) != 0 || spec.List.Item.Resolve != nil {
				return fmt.Errorf("config: List.Item supports only actions/extra semantic defaults")
			}
			if err := semanticstyles.Validate([]protocol.SemanticState{{Key: "defaults", ClassNames: spec.List.Item.ClassNames, Styles: spec.List.Item.Styles}}, "actions", "extra"); err != nil {
				return err
			}
		}
	}
	if err := validateDrawer(spec.Drawer); err != nil {
		return err
	}
	if err := validateModal(spec.Modal); err != nil {
		return err
	}
	if err := validateImage(spec.Image); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Message, MessageSemanticParts()...); err != nil {
		return err
	}
	if err := validateNotification(spec.Notification); err != nil {
		return err
	}
	if err := validateUpload(spec.Upload); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Message, MessageSemanticParts()...); err != nil {
		return err
	}
	if err := validateMentions(spec.Mentions); err != nil {
		return err
	}
	if err := validateTransfer(spec.Transfer); err != nil {
		return err
	}
	if spec.Pagination != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Pagination.Semantic, "root", "item"); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateDefaults(spec.Splitter, "root", "panel", "dragger.default", "dragger.active"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Steps, "root", "item", "itemWrapper", "itemIcon", "itemSection", "itemHeader", "itemTitle", "itemSubtitle", "itemContent", "itemRail"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Timeline, "root", "item", "itemWrapper", "itemIcon", "itemSection", "itemHeader", "itemTitle", "itemContent", "itemRail"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Statistic, "root", "content", "value", "title", "header", "prefix", "suffix"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Qrcode, "root", "cover"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateDefaults(spec.Anchor, "root", "item", "itemTitle", "indicator"); err != nil {
		return err
	}
	if spec.BorderBeam != nil {
		if spec.BorderBeam.Resolve != nil || len(spec.BorderBeam.ClassNames) != 0 || len(spec.BorderBeam.Styles) != 0 {
			return fmt.Errorf("config: BorderBeam supports Class and Style only")
		}
		if err := semanticstyles.ValidateDefaults(spec.BorderBeam, "root"); err != nil {
			return err
		}
	}
	if spec.Rate != nil {
		if spec.Rate.Resolve != nil || len(spec.Rate.ClassNames) != 0 || len(spec.Rate.Styles) != 0 {
			return fmt.Errorf("config: Rate supports Class and Style only")
		}
		if err := semanticstyles.ValidateDefaults(spec.Rate, "root"); err != nil {
			return err
		}
	}
	if spec.Breadcrumb != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Breadcrumb.Semantic, "root", "item", "separator"); err != nil {
			return err
		}
		if _, err := DecodeBreadcrumb(spec.Breadcrumb); err != nil {
			return err
		}
	}
	if err := semanticstyles.ValidateDefaults(spec.Dropdown, "root", "menu", "item", "itemTitle", "itemIcon", "itemContent"); err != nil {
		return err
	}
	if spec.Menu != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Menu.Semantic, "root", "itemTitle", "list", "item", "itemIcon", "itemContent", "popup.root", "subMenu.item", "subMenu.itemTitle", "subMenu.list", "subMenu.itemContent", "subMenu.itemIcon"); err != nil {
			return err
		}
		if _, err := DecodeMenu(spec.Menu); err != nil {
			return err
		}
	}
	if spec.Collapse != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Collapse.Semantic, "root", "header", "title", "body", "icon"); err != nil {
			return err
		}
		if _, err := DecodeCollapse(spec.Collapse); err != nil {
			return err
		}
	}
	if spec.Watermark != nil {
		if spec.Watermark.Resolve != nil || len(spec.Watermark.ClassNames) != 0 || len(spec.Watermark.Styles) != 0 {
			return fmt.Errorf("config: Watermark supports Class and Style only")
		}
		if err := semanticstyles.ValidateDefaults(spec.Watermark, "root"); err != nil {
			return err
		}
	}
	if _, err := DecodeFloatButton(spec.FloatButton); err != nil {
		return err
	}
	if _, err := DecodeFloatButtonGroup(spec.FloatButtonGroup); err != nil {
		return err
	}
	if spec.FloatButtonGroup != nil {
		if err := semanticstyles.ValidateDefaults(&spec.FloatButtonGroup.Semantic, "root", "list", "item", "itemIcon", "itemContent", "trigger", "triggerIcon", "triggerContent"); err != nil {
			return err
		}
	}
	if spec.Spin != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Spin.Semantic, "root", "section", "indicator", "description", "container", "tip", "mask"); err != nil {
			return err
		}
		if _, err := DecodeSpin(spec.Spin); err != nil {
			return err
		}
	}
	if spec.Space != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Space.Semantic, "root", "item", "separator"); err != nil {
			return err
		}
		if _, err := DecodeSpace(spec.Space); err != nil {
			return err
		}
	}
	if spec.Empty != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Empty.Semantic, "root", "image", "description", "footer"); err != nil {
			return err
		}
		image, err := contents.Decode(spec.Empty.Image)
		if err != nil {
			return err
		}
		if image.Kind() == "text" {
			if _, err = contents.ImageURL(image.TextValue()); err != nil {
				return err
			}
		}
	}
	if spec.Alert != nil {
		if err := semanticstyles.ValidateDefaults(&spec.Alert.Semantic, "root", "icon", "section", "title", "description", "actions", "close"); err != nil {
			return err
		}
		if _, err := DecodeAlert(spec.Alert); err != nil {
			return err
		}
	}
	if spec.Tag != nil {
		if spec.Tag.Variant != "" && spec.Tag.Variant != "filled" && spec.Tag.Variant != "solid" && spec.Tag.Variant != "outlined" {
			return fmt.Errorf("config: invalid tag variant")
		}
		if err := semanticstyles.ValidateDefaults(&spec.Tag.Semantic, "root", "icon", "content", "close", "item"); err != nil {
			return err
		}
		if _, err := DecodeTag(spec.Tag); err != nil {
			return err
		}
	}
	if spec.Avatar != nil {
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": spec.Avatar.Style}}, "root"); err != nil {
			return err
		}
	}
	if spec.Layout != nil {
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": spec.Layout.Style}}, "root"); err != nil {
			return err
		}
	}
	if spec.Flex != nil {
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": spec.Flex.Style}}, "root"); err != nil {
			return err
		}
	}
	if _, err := protocol.Marshal("ConfigSpec", spec); err != nil {
		return err
	}
	if spec.PrefixCls != nil && (!utf8.ValidString(*spec.PrefixCls) || !classPrefix.MatchString(*spec.PrefixCls)) {
		return fmt.Errorf("config: invalid prefixCls %q", *spec.PrefixCls)
	}
	if spec.IconPrefixCls != nil && (!utf8.ValidString(*spec.IconPrefixCls) || !classPrefix.MatchString(*spec.IconPrefixCls)) {
		return fmt.Errorf("config: invalid iconPrefixCls %q", *spec.IconPrefixCls)
	}
	if spec.Locale != nil {
		data, err := json.Marshal(spec.Locale)
		if err != nil {
			return err
		}
		var language locale.Locale
		if err = json.Unmarshal(data, &language); err != nil {
			return err
		}
	}
	return nil
}
func resolveSettings(spec protocol.ConfigSpec, parent *protocol.ConfigResolved) (protocol.ConfigResolved, error) {
	if err := validateSpec(spec); err != nil {
		return protocol.ConfigResolved{}, err
	}
	result := protocol.ConfigResolved{PrefixCls: "ant", IconPrefixCls: "anticon", Size: "middle", Direction: "ltr"}
	if parent != nil {
		result = *parent
	} else {
		data, err := locale.EnUS().MarshalJSON()
		if err != nil {
			return result, err
		}
		value, err := protocol.Decode[protocol.LocaleSpec]("LocaleSpec", data)
		if err != nil {
			return result, err
		}
		result.Locale = value
	}
	if spec.TargetContainer != nil {
		result.TargetContainer = spec.TargetContainer
	}
	if spec.RenderEmpty != nil {
		result.RenderEmpty = spec.RenderEmpty
	}
	if spec.Affix != nil {
		result.Affix = spec.Affix
	}
	if spec.PopupContainer != nil {
		v := *spec.PopupContainer
		result.PopupContainer = &v
	}
	if spec.PrefixCls != nil {
		result.PrefixCls = *spec.PrefixCls
	}
	if spec.IconPrefixCls != nil {
		result.IconPrefixCls = *spec.IconPrefixCls
	}
	if spec.Size != nil {
		result.Size = *spec.Size
	}
	if spec.DividerVariant != nil {
		v := *spec.DividerVariant
		result.DividerVariant = &v
	}
	if spec.StepsVariant != nil {
		v := *spec.StepsVariant
		result.StepsVariant = &v
	}
	if spec.TimelineVariant != nil {
		v := *spec.TimelineVariant
		result.TimelineVariant = &v
	}
	if spec.Variant != nil {
		v := *spec.Variant
		result.Variant = &v
	}
	if spec.AutoComplete != nil {
		v := *spec.AutoComplete
		result.AutoComplete = &v
	}
	if spec.Select != nil {
		v := *spec.Select
		result.Select = &v
	}
	if spec.Virtual != nil {
		v := *spec.Virtual
		result.Virtual = &v
	}
	if len(spec.PopupMatchSelectWidth) > 0 {
		result.PopupMatchSelectWidth = append([]byte(nil), spec.PopupMatchSelectWidth...)
	}
	if spec.Input != nil {
		v := *spec.Input
		result.Input = &v
	}
	if spec.InputNumber != nil {
		v := *spec.InputNumber
		result.InputNumber = &v
	}
	if spec.Button != nil {
		result.Button = spec.Button
	}
	if spec.InputSearch != nil {
		v := *spec.InputSearch
		result.InputSearch = &v
	}
	if spec.Otp != nil {
		v := *spec.Otp
		result.Otp = &v
	}
	if spec.TextArea != nil {
		v := *spec.TextArea
		result.TextArea = &v
	}
	if spec.InputPassword != nil {
		v := *spec.InputPassword
		result.InputPassword = &v
	}
	if spec.Disabled != nil {
		result.Disabled = *spec.Disabled
	}
	if spec.Direction != nil {
		result.Direction = *spec.Direction
	}
	if spec.Locale != nil {
		result.Locale = *spec.Locale
	}
	if spec.Warning != nil {
		result.Warning = spec.Warning
	}
	if spec.Wave != nil {
		result.Wave = spec.Wave
	}
	if spec.Switch != nil {
		result.Switch = spec.Switch
	}
	if spec.Divider != nil {
		result.Divider = spec.Divider
	}
	if spec.Skeleton != nil {
		result.Skeleton = spec.Skeleton
	}
	if spec.PopupOverflow != nil {
		v := *spec.PopupOverflow
		result.PopupOverflow = &v
	}
	if spec.FormPresentation != nil {
		result.FormPresentation = spec.FormPresentation
	}
	if spec.Checkbox != nil {
		result.Checkbox = spec.Checkbox
	}
	if spec.Radio != nil {
		result.Radio = spec.Radio
	}
	if spec.Badge != nil {
		result.Badge = spec.Badge
	}
	if spec.Tooltip != nil {
		result.Tooltip = spec.Tooltip
	}
	if spec.Ribbon != nil {
		result.Ribbon = spec.Ribbon
	}
	if spec.Popconfirm != nil {
		result.Popconfirm = spec.Popconfirm
	}
	if spec.Popover != nil {
		result.Popover = spec.Popover
	}
	if spec.Progress != nil {
		result.Progress = spec.Progress
	}
	if spec.Result != nil {
		result.Result = spec.Result
	}
	if spec.Descriptions != nil {
		result.Descriptions = spec.Descriptions
	}
	if spec.Segmented != nil {
		result.Segmented = spec.Segmented
	}
	if spec.Slider != nil {
		result.Slider = spec.Slider
	}
	if spec.Tree != nil {
		result.Tree = spec.Tree
	}
	if spec.Masonry != nil {
		result.Masonry = spec.Masonry
	}
	if spec.Listy != nil {
		result.Listy = spec.Listy
	}
	if spec.Typography != nil {
		result.Typography = spec.Typography
	}
	if spec.Image != nil {
		result.Image = spec.Image
	}
	if spec.Notification != nil {
		result.Notification = spec.Notification
	}
	if spec.App != nil {
		result.App = spec.App
	}
	if spec.Message != nil {
		result.Message = spec.Message
	}
	if spec.Upload != nil {
		result.Upload = spec.Upload
	}
	if spec.Mentions != nil {
		result.Mentions = spec.Mentions
	}
	if spec.Transfer != nil {
		result.Transfer = spec.Transfer
	}
	if spec.Table != nil {
		result.Table = spec.Table
	}
	if spec.ColorPicker != nil {
		result.ColorPicker = spec.ColorPicker
	}
	if spec.Cascader != nil {
		result.Cascader = spec.Cascader
	}
	if spec.TreeSelect != nil {
		result.TreeSelect = spec.TreeSelect
	}
	if spec.List != nil {
		result.List = spec.List
	}
	if spec.Drawer != nil {
		result.Drawer = spec.Drawer
	}
	if spec.Modal != nil {
		result.Modal = spec.Modal
	}
	if spec.Pagination != nil {
		result.Pagination = spec.Pagination
	}
	if spec.Splitter != nil {
		result.Splitter = spec.Splitter
	}
	if spec.Steps != nil {
		result.Steps = spec.Steps
	}
	if spec.Timeline != nil {
		result.Timeline = spec.Timeline
	}
	if spec.Qrcode != nil {
		result.Qrcode = spec.Qrcode
	}
	if spec.Breadcrumb != nil {
		result.Breadcrumb = spec.Breadcrumb
	}
	if spec.Dropdown != nil {
		result.Dropdown = spec.Dropdown
	}
	if spec.Menu != nil {
		result.Menu = spec.Menu
	}
	if spec.Collapse != nil {
		result.Collapse = spec.Collapse
	}
	if spec.Statistic != nil {
		result.Statistic = spec.Statistic
	}
	if spec.Watermark != nil {
		result.Watermark = spec.Watermark
	}
	if spec.BorderBeam != nil {
		result.BorderBeam = spec.BorderBeam
	}
	if spec.Anchor != nil {
		result.Anchor = spec.Anchor
	}
	if spec.Rate != nil {
		result.Rate = spec.Rate
	}
	if spec.FloatButton != nil {
		result.FloatButton = spec.FloatButton
	}
	if spec.FloatButtonGroup != nil {
		result.FloatButtonGroup = spec.FloatButtonGroup
	}
	if spec.Tabs != nil {
		result.Tabs = spec.Tabs
	}
	if spec.Card != nil {
		result.Card = spec.Card
	}
	if spec.CardMeta != nil {
		result.CardMeta = spec.CardMeta
	}
	if spec.Spin != nil {
		result.Spin = spec.Spin
	}
	if spec.Tag != nil {
		result.Tag = spec.Tag
	}
	if spec.Alert != nil {
		result.Alert = spec.Alert
	}
	if spec.Empty != nil {
		result.Empty = spec.Empty
	}
	if spec.Space != nil {
		result.Space = spec.Space
	}
	if spec.Layout != nil {
		result.Layout = spec.Layout
	}
	if spec.Carousel != nil {
		result.Carousel = spec.Carousel
	}
	if spec.Tour != nil {
		result.Tour = spec.Tour
	}
	if spec.Calendar != nil {
		result.Calendar = spec.Calendar
	}
	if spec.DatePicker != nil {
		result.DatePicker = spec.DatePicker
	}
	if spec.TimePicker != nil {
		result.TimePicker = spec.TimePicker
	}
	if spec.RangePicker != nil {
		result.RangePicker = spec.RangePicker
	}
	if spec.Avatar != nil {
		result.Avatar = spec.Avatar
	}
	if spec.Flex != nil {
		result.Flex = spec.Flex
	}
	if spec.FormProvider != nil {
		result.FormProvider = spec.FormProvider
	}
	result.FormMessages = MergeMessages(result.FormMessages, spec.FormMessages)
	if spec.FormScroll != nil {
		result.FormScroll = spec.FormScroll
	}
	return result, nil
}

func CurrentSettings(ctx context.Context) (protocol.ConfigResolved, error) {
	manager, err := From(ctx)
	if err != nil {
		return protocol.ConfigResolved{}, err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return protocol.ConfigResolved{}, err
	}
	record, ok := manager.records[id]
	if !ok {
		return protocol.ConfigResolved{}, fmt.Errorf("config: unknown scope %s", id)
	}
	return record.settings, nil
}
func Prefix(root, suffix, custom string) (string, error) {
	if custom != "" {
		if !utf8.ValidString(custom) || !classPrefix.MatchString(custom) {
			return "", fmt.Errorf("config: invalid component prefixCls %q", custom)
		}
		return custom, nil
	}
	if suffix == "" {
		return root, nil
	}
	if !utf8.ValidString(suffix) || !classPrefix.MatchString(suffix) {
		return "", fmt.Errorf("config: invalid component suffix %q", suffix)
	}
	return root + "-" + suffix, nil
}

func CurrentLocale(ctx context.Context) (locale.Locale, error) {
	manager, err := From(ctx)
	if err != nil {
		return locale.Locale{}, err
	}
	id, err := render.ThemeID(ctx)
	if err != nil {
		return locale.Locale{}, err
	}
	record, ok := manager.records[id]
	if !ok {
		return locale.Locale{}, fmt.Errorf("config: unknown scope %s", id)
	}
	return record.language, nil
}
