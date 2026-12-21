package datepicker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/dateclock"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/pickerfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/datepickerstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"maps"
	"slices"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("datepicker-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = evaluation.Begin(ctx)
		ctx = templ.ClearChildren(ctx)
		p := clone(frozen)
		if len(p.Components.Panels) != 0 && p.renderer == nil {
			return fmt.Errorf("datepicker: Components.Panels requires NewRenderer")
		}
		for mode, factory := range p.Components.Panels {
			if factory == nil || !validPanelMode(mode, true) {
				return fmt.Errorf("datepicker: invalid component panel %q", mode)
			}
		}
		var family *pickerfamily.Frame
		ctx, family = pickerfamily.Consume(ctx)
		if family != nil {
			p.timePicker = true
			p.semanticProps = family.SemanticProps
			raw, ok := family.Time.(TimeOptions)
			if rangeOptions, isRange := family.Time.(RangeTimeOptions); isRange && p.rangeState != nil {
				raw = rangeOptions.common()
				p.rangeState.defaultOpen = rangeOptions.DefaultOpenValue
				ok = true
			}
			if !ok {
				return fmt.Errorf("datepicker: invalid private time family")
			}
			var err error
			p.timeOptions, err = timeOptionsWire(raw)
			if err != nil {
				return err
			}
		}
		picker, e := resolvedPicker(p)
		if e != nil {
			return e
		}
		show, e := showTime(p.ShowTime)
		if e != nil {
			return e
		}
		if !p.timePicker && picker != Date {
			show = nil
		}
		p.showTime = show
		if !p.timePicker && show == nil && (len(p.TimeCells) > 0 || (p.renderer != nil && p.renderer.config.TimeCellRender != nil)) {
			return fmt.Errorf("datepicker: time cell content requires ShowTime")
		}
		if p.multiple != nil && show != nil {
			return fmt.Errorf("datepicker: multiple does not support ShowTime")
		}
		if p.timePicker && show != nil {
			return fmt.Errorf("timepicker: ShowTime is not a standalone time prop")
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("datepicker: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		if len(p.Cells) > 0 && p.renderer != nil && p.renderer.config.CellRender != nil {
			return fmt.Errorf("datepicker: finite Cells and Renderer.CellRender are separate sources")
		}
		if p.rangeState != nil {
			d, e := rangeDisabled(p.rangeState.props.Disabled)
			if e != nil {
				return e
			}
			p.Disabled = option.Some(d[0] && d[1])
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		stable := p.ID
		p.ID, e = control.FieldID(ctx, p.ID)
		if e != nil {
			return e
		}
		if stable == "" {
			stable = p.ID
		}
		id, e := scope.InstanceID(ctx, p.ID, "datepicker", p.Key)
		if e != nil {
			return e
		}
		root := id + "-root"
		if p.rangeState != nil {
			for _, input := range p.rangeState.props.Ref.resolvedIDs(id) {
				if e = scope.ClaimID(input); e != nil {
					return e
				}
			}
		}
		if p.multiple != nil || p.rangeState != nil {
			if _, e = control.FieldID(ctx, root); e != nil {
				return e
			}
		}
		if e = scope.ClaimID(root); e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "picker", p.PrefixCls)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		now, clock, e := dateclock.Capture(p.Now, p.Clock)
		if e != nil {
			return e
		}
		values, e := sources(ctx, p, now)
		if e != nil {
			return e
		}
		if p.renderer != nil && p.renderer.request != nil {
			r := p.renderer.request
			values.Value, values.PickerValue, values.Mode, now = r.Value, r.PickerValue, r.Mode, r.Now
			if p.multiple != nil {
				values.Values = r.Values
			}
			if p.rangeState != nil {
				values.RangeValues = r.RangeValues
				values.RangePickerValues = *r.RangePickerValues
				values.RangeModes = *r.RangeModes
				values.Mode = r.RangeModes[*r.ActiveIndex]
				values.PickerValue = r.RangePickerValues[*r.ActiveIndex]
			}
		}
		var kind date.Kind
		var offset *int
		if p.rangeState != nil {
			var request *rendererRequest
			if p.renderer != nil {
				request = p.renderer.request
			}
			kind, offset, e = rangeRepresentation(p, values.RangeValues, request)
		} else if p.multiple != nil {
			var request *rendererRequest
			if p.renderer != nil {
				request = p.renderer.request
			}
			kind, offset, e = multipleRepresentation(p, values.Values, request)

			p.multiple.values = slices.Clone(values.Values)
		} else {
			kind, offset, e = representation(p, values.Value)
		}
		if e != nil {
			return e
		}
		if p.rangeState != nil {
			p.rangeState.values = values.RangeValues
			p.rangeState.pickerValues = values.RangePickerValues
			p.rangeState.modes = values.RangeModes
		}
		defaults := settings.DatePicker
		if p.timePicker {
			defaults = settings.TimePicker
		}
		if defaults == nil {
			defaults = &config.DatePickerConfig{}
		}
		if p.rangeState != nil {
			copy := *defaults
			copy.Style = nil
			copy.Class = ""
			copy.Variant = ""
			if rp := settings.RangePicker; rp != nil {
				copy.Style = rp.Style
				copy.Variant = rp.Variant
			}
			defaults = &copy
		}
		if p.renderer == nil && (p.Bind.IsSet() || values.ValueBinding != nil) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("datepicker: value-dependent Go semantic resolver requires NewRenderer")
		}
		language := settings.Locale
		if p.Locale.IsSet() {
			if local, ok := p.Locale.Data()["DatePicker"]; ok {
				language, e = language.With(map[string]any{"DatePicker": local})
				if e != nil {
					return e
				}
			}
		}
		data := language.Data()
		dictionary, ok := data["DatePicker"]
		if !ok {
			return fmt.Errorf("datepicker: missing DatePicker locale")
		}
		language, e = locale.New(language.Name(), map[string]any{"DatePicker": dictionary})
		if e != nil {
			return e
		}
		text := func(name, fallback string) string {
			v, e := language.Text("DatePicker", "lang", name)
			if e != nil || v == "" {
				return fallback
			}
			return v
		}
		var fs []string
		var formatItems []protocol.DatePickerFormat
		var formatMask bool
		if p.Format != nil {
			fs, formatItems, formatMask, e = formats(p.Format)
			if e != nil {
				return e
			}
			if len(formatItems) != 0 && formatItems[0].Expression != nil {
				p.InputReadOnly = true
			}
		}
		rawLocale, e := json.Marshal(language)
		if e != nil {
			return e
		}
		var localeWire protocol.LocaleSpec
		if e = json.Unmarshal(rawLocale, &localeWire); e != nil {
			return e
		}
		resolve := map[string]any{"now": now, "locale": localeWire, "picker": picker}
		if len(fs) != 0 {
			resolve["format"] = fs
		}
		if p.NeedConfirm.IsNull() {
			return fmt.Errorf("datepicker: NeedConfirm cannot be null")
		}
		if v, ok := p.NeedConfirm.Get(); ok {
			resolve["needConfirm"] = v
		}
		if p.timeOptions != nil {
			resolve["time"] = p.timeOptions
		}
		if show != nil {
			resolve["showTime"] = show
		}
		if p.rangeState != nil {
			if !p.rangeState.props.Placeholder.IsSet() {
				resolve["placeholder"] = "range"
			}
		} else if p.Placeholder == "" {
			resolve["placeholder"] = "single"
		}
		var timeConfig struct {
			Placeholder      string
			RangePlaceholder [2]string
			FormatList       []string
			NeedConfirm      bool
		}
		if e = run(ctx, "resolveInputs", resolve, &timeConfig); e != nil {
			return e
		}
		fs = timeConfig.FormatList
		needConfirm := timeConfig.NeedConfirm
		if p.Disabled.IsNull() || p.ShowNow.IsNull() || p.Bordered.IsNull() {
			return fmt.Errorf("datepicker: Disabled/ShowNow cannot be null")
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		condition, initialDisabled, e := control.Condition(ctx, p.DisabledWhen)
		if e != nil {
			return e
		}
		if (p.BindSize.IsSet() || p.BindPlacement.IsSet()) && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("datepicker: bound appearance cannot execute Go semantic callbacks")
		}
		size, sizeBinding, err := control.Appearance(ctx, "datepicker", "Size", p.Size, p.BindSize, "small", "medium", "middle", "large")
		if err != nil {
			return err
		}
		p.Size = size
		if p.Size == config.Medium {
			p.Size = config.Middle
		}
		if p.Size == "" {
			p.Size = settings.ComponentSize
			if c := compact.Current(ctx); c != nil {
				p.Size = config.Size(c.Size)
			}
		}
		variantSource := variantcontext.Source(ctx, p.Variant, p.Bordered)
		p.Variant = variantcontext.Resolve(ctx, p.Variant, p.Bordered, defaults.Variant, settings.Variant)
		if !variantcontext.Valid(p.Variant) {
			return fmt.Errorf("datepicker: invalid variant")
		}
		if p.Size == config.Medium {
			p.Size = config.Middle
		}
		states, e := semanticStates(ctx, p, &defaults.Config)
		if e != nil {
			return e
		}
		resolved, e := configuration.CurrentStyle(ctx)
		if e != nil {
			return e
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		consumer, e := configuration.TokenConsumer(ctx, "DatePicker")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RequireSharedStyle(datepickerstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return datepickerstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); e != nil {
				return e
			}
		}
		status := p.Status
		rootAttrs := control.FieldRoot(ctx)
		if rootAttrs == nil {
			rootAttrs = templ.Attributes{}
		}
		if consumer {
			rootAttrs["data-antgo-token-consumer"] = "DatePicker"
		}
		if p.renderer != nil && p.renderer.request != nil {
			rootAttrs["data-antgo-datepicker-rendered"] = "true"
		}
		hasFeedback := false
		var feedback templ.Component = templ.NopComponent
		if s := control.CurrentStatus(ctx); s != nil {
			if p.HasStatus {
				rootAttrs["data-antgo-status-explicit"] = "true"
			} else if status == "" {
				status = s.Initial
			}
			hasFeedback = s.HasFeedback
			rootAttrs["data-antgo-field-status"] = status
			rootAttrs["data-antgo-has-feedback"] = fmt.Sprint(s.HasFeedback)
			if s.ID != "" {
				rootAttrs["data-antgo-status-owner"] = s.ID
			}
			if hasFeedback {
				feedback = feedbackTemplate(s.ID, s.IconInitial, s.RenderFeedback(ctx))
			}
		}
		suffix := p.Suffix
		for _, alternative := range []content.Node{p.SuffixIcon, defaults.Suffix, defaults.SuffixIcon} {
			if suffix.IsSet() {
				break
			}
			suffix = alternative
		}
		var suffixNode templ.Component
		if !suffix.IsSet() || suffix.Kind() == "bool" && suffix.BoolValue() {
			suffixNode = icons.Builtin(func() string {
				if p.timePicker {
					return "clock-circle"
				}
				return "calendar"
			}(), templ.Attributes{"aria-hidden": "true"})
		} else {
			suffixNode = contents.Render(suffix, nil)
			feedback = templ.NopComponent
		}
		hasSuffix := !suffix.IsSet() || suffix.Renderable() || suffix.Kind() == "bool" && suffix.BoolValue()
		clearConfig, clearIcon, e := resolveClear(p.AllowClear, defaults.AllowClear, p.ClearIcon, defaults.ClearIcon)
		if e != nil {
			return e
		}
		clear := clearConfig.Enabled
		var clearTabIndex *int
		if index, ok := clearConfig.TabIndex.Get(); ok {
			clearTabIndex = &index
		}
		placement, placementBinding, err := control.Appearance(ctx, "datepicker", "Placement", p.Placement, p.BindPlacement, "topLeft", "topRight", "bottomLeft", "bottomRight")
		if err != nil {
			return err
		}
		if placement == "" {
			placement = "bottomLeft"
			if settings.Direction == config.RTL {
				placement = "bottomRight"
			}
		}
		caller := templ.Classes(compact.Classes(prefix, compact.Current(ctx), settings.Direction == config.RTL), defaults.Class, p.Class).String()
		if p.rangeState != nil && settings.RangePicker != nil {
			caller = templ.Classes(caller, settings.RangePicker.Class).String()
		}
		wire := map[string]any{"value": values.Value, "controlled": values.ValueControlled, "pickerValue": values.PickerValue, "pickerValueControlled": values.PickerControlled, "mode": values.Mode, "modeControlled": values.ModeControlled, "open": values.Open, "openControlled": values.OpenControlled, "now": now, "clock": clock, "valueKind": kind, "valueKindExplicit": p.ValueKind != "", "valueOffsetSeconds": 0, "valueOffsetExplicit": p.ValueOffsetSeconds.IsSet(), "locale": localeWire, "formats": fs, "disabled": disabled, "inputReadOnly": p.InputReadOnly, "preserveInvalidOnBlur": p.PreserveInvalidOnBlur, "picker": picker, "needConfirm": needConfirm, "showNow": p.ShowNow.Or(true), "autoFocus": p.AutoFocus, "placeholder": p.Placeholder, "autoComplete": p.AutoComplete, "required": p.Required, "allowClear": clear, "placement": placement, "size": p.Size, "status": status, "variant": p.Variant, "variantSource": variantSource, "prefixCls": prefix, "callerClass": caller, "rootClass": p.RootClass, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "rtl": settings.Direction == config.RTL, "hasFeedback": hasFeedback, "semantics": states, "cells": []any{}}
		if sizeBinding != nil {
			wire["sizeBinding"] = sizeBinding
		}
		if placementBinding != nil {
			wire["placementBinding"] = placementBinding
		}
		if p.ValueZone != "" {
			wire["valueZone"] = p.ValueZone
		} else if kind == date.KindZonedInstant && p.renderer != nil && p.renderer.request != nil && p.renderer.request.ValueZone != "" && len(values.Values) == 0 && !hasRangeValue(values.RangeValues) {
			wire["valueZone"] = p.renderer.request.ValueZone
		}
		if formatMask {
			wire["formatMask"] = true
		}
		if len(formatItems) != 0 {
			wire["formatItems"] = formatItems
		}
		presets, presetLabels, e := pickerPresets(p)
		if e != nil {
			return e
		}
		if len(presets) != 0 {
			wire["presets"] = presets
		}
		if p.multiple != nil {
			delete(wire, "value")
			wire["multiple"] = true
			wire["values"] = values.Values
			if p.multiple.props.Order.IsNull() {
				return fmt.Errorf("datepicker: Order cannot be null")
			}
			wire["order"] = p.multiple.props.Order.Or(true)
			if p.multiple.props.MaxTagCount != nil {
				wire["maxTagCount"] = p.multiple.props.MaxTagCount
			}
		}
		if p.Clock.Domain == ClockBrowser && p.Now.IsUndefined() && (p.renderer == nil || p.renderer.request == nil) {
			count := 1
			if p.rangeState != nil {
				count = 2
			}
			wire["clockCursors"] = values.clockCursors[:count]
		}
		if p.ShowWeek.IsNull() || p.PreviewValue.IsNull() {
			return fmt.Errorf("datepicker: ShowWeek and PreviewValue must be booleans")
		}
		if enabled, ok := p.ShowWeek.Get(); ok {
			wire["showWeek"] = enabled
		}
		if enabled, ok := p.PreviewValue.Get(); ok {
			wire["previewValue"] = enabled
		}
		if !p.ShowNow.IsSet() {
			delete(wire, "showNow")
		}
		if p.rangeState != nil {
			if e = rangeWire(ctx, wire, p, values, id, timeConfig.RangePlaceholder); e != nil {
				return e
			}
		}
		if p.timeOptions != nil {
			wire["time"] = p.timeOptions
		}
		if show != nil {
			wire["showTime"] = show
		}
		if wire["autoComplete"] == "" {
			wire["autoComplete"] = "off"
		}
		if p.Placeholder == "" && p.rangeState == nil {
			wire["placeholder"] = timeConfig.Placeholder
		}
		if offset != nil {
			wire["valueOffsetSeconds"] = *offset
		}
		if values.ValueBinding != nil {
			wire["binding"] = values.ValueBinding
		}
		if values.PickerBinding != nil {
			wire["pickerValueBinding"] = values.PickerBinding
		}
		if values.ModeBinding != nil {
			wire["modeBinding"] = values.ModeBinding
		}
		if values.OpenBinding != nil {
			wire["openBinding"] = values.OpenBinding
		}
		if !p.DefaultPickerValue.IsUndefined() && !p.DefaultPickerValue.IsNull() {
			wire["defaultPickerValue"] = p.DefaultPickerValue
		}
		if condition != nil {
			wire["disabledWhen"] = condition
		}
		if p.Name != "" {
			wire["name"] = p.Name
		}
		if !p.MinDate.IsUndefined() {
			if e = accepted(p.MinDate, false); e != nil {
				return e
			}
			wire["minDate"] = p.MinDate
		}
		if !p.MaxDate.IsUndefined() {
			if e = accepted(p.MaxDate, false); e != nil {
				return e
			}
			wire["maxDate"] = p.MaxDate
		}
		if p.PopupContainer != "" {
			wire["container"] = p.PopupContainer
		}
		if settings.PopupContainer != "" {
			wire["containerFallback"] = settings.PopupContainer
		}
		if raw, e := p.DisabledDate.JSON(false); e != nil {
			return e
		} else if raw != nil {
			var expression protocol.Expression
			if e = json.Unmarshal(raw, &expression); e != nil {
				return e
			}
			wire["disabledDate"] = expression
		}
		bindings := map[string]func() (*protocol.Binding, error){"onChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnChange) }, "onCalendarChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnCalendarChange) }, "onPanelChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPanelChange) }, "onPickerValueChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPickerValueChange) }, "onOpenChange": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnOpenChange) }, "onOk": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnOk) }, "onClear": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnClear) }, "onFocus": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnFocus) }, "onBlur": func() (*protocol.Binding, error) { return control.Event(ctx, p.OnBlur) }}
		for _, name := range []string{"onChange", "onCalendarChange", "onPanelChange", "onPickerValueChange", "onOpenChange", "onOk", "onClear", "onFocus", "onBlur"} {
			b, e := bindings[name]()
			if e != nil {
				return e
			}
			if b != nil {
				wire[name] = b
			}
		}
		if family != nil && p.multiple == nil && p.rangeState == nil {
			selectBinding, err := control.Event(ctx, family.OnSelect)
			if err != nil {
				return err
			}
			if selectBinding != nil {
				wire["onSelect"] = selectBinding
			}
		}
		if p.multiple != nil {
			bindings, e := multipleBindings(ctx, p.multiple.props)
			if e != nil {
				return e
			}
			for name, b := range bindings {
				if b != nil {
					wire[name] = b
				}
			}
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
			if p.renderer.tagRender != nil {
				tagDisabled := disabled || initialDisabled
				if p.renderer.request != nil {
					tagDisabled = p.renderer.request.Disabled
				}
				r["tagDisabled"] = tagDisabled
			}
			rangeDisabled := p.rangeState != nil && p.rangeState.renderer != nil && p.rangeState.renderer.config.DisabledDate != nil
			if p.renderer.config.DisabledDate != nil || rangeDisabled {
				r["disabledDate"] = true
				if wire["disabledDate"] != nil {
					return fmt.Errorf("datepicker: duplicate disabled sources")
				}
				var probes []struct {
					Value date.Value
					Mode  PanelMode
					From  date.Value
				}
				if e = run(ctx, "probes", map[string]any{"config": wire}, &probes); e != nil {
					return e
				}
				disabledDates := []map[string]any{}
				seen := map[string]bool{}
				for _, v := range probes {
					raw, _ := json.Marshal(v)
					if seen[string(raw)] {
						continue
					}
					seen[string(raw)] = true
					var disabled bool
					var e error
					if rangeDisabled {
						disabled, e = p.rangeState.renderer.config.DisabledDate(ctx, v.Value, RangeDateInfo{Type: v.Mode, From: v.From})
					} else {
						disabled, e = p.renderer.config.DisabledDate(ctx, v.Value, v.Mode)
					}
					if e != nil {
						return e
					}
					row := map[string]any{"value": v.Value, "mode": v.Mode, "disabled": disabled}
					if v.From.IsValid() {
						row["from"] = v.From
					}
					disabledDates = append(disabledDates, row)
				}
				wire["disabledDates"] = disabledDates
			}
		}
		plainPanel := p.renderer == nil && !p.timePicker && len(p.Components.Panels) == 0 &&
			len(p.Cells) == 0 && len(p.TimeCells) == 0 && !p.PrevIcon.IsSet() && !p.NextIcon.IsSet() &&
			!p.SuperPrevIcon.IsSet() && !p.SuperNextIcon.IsSet()
		renderMode, e := render.ResolveMode(p.RenderMode, settings.RenderMode, render.BrowserIf(plainPanel))
		if e != nil {
			return fmt.Errorf("datepicker: %w (custom panels, cells, navigation icons, TimePicker and Renderer require Server)", e)
		}
		rootAttrs["data-antgo-render-mode"] = string(renderMode)
		var initial initialView
		prepareWire := wire
		if p.multiple != nil {
			prepareWire = maps.Clone(wire)
			prepareWire["disabled"] = disabled || initialDisabled
		}
		if p.rangeState != nil && initialDisabled {
			prepareWire = maps.Clone(wire)
			prepareWire["disabledPair"] = [2]bool{true, true}
		}
		if e = run(ctx, "prepare", map[string]any{"id": root, "prefix": prefix, "cssVar": settings.CSSVar.Key, "config": prepareWire, "browser": renderMode == rendering.Browser}, &initial); e != nil {
			return e
		}
		panels := initial.Panels
		if len(panels) == 0 {
			panels = []nativePanel{initial.Panel}
		}
		sources := []sourceView{}
		capture := func(name string, role Role, child templ.Component) (templ.Component, error) {
			var b bytes.Buffer
			if child != nil {
				if e := child.Render(context.WithValue(control.WithoutField(ctx), roleKey{}, role), &b); e != nil {
					return nil, e
				}
			}
			node := templ.Raw(b.String())
			sources = append(sources, sourceView{name, node})
			return node, nil
		}
		clearIcon, e = capture("clear-icon", Role{Owner: root, Part: "clear-icon"}, clearIcon)
		if e != nil {
			return e
		}
		// A range can switch from a single year panel to two date panels.
		// Capture each physical icon once, even when its button is initially absent.
		var navigation [2]map[string]templ.Component
		for _, icon := range []struct {
			key  string
			node content.Node
		}{
			{"superPrev", p.SuperPrevIcon}, {"prev", p.PrevIcon}, {"next", p.NextIcon}, {"superNext", p.SuperNextIcon},
		} {
			if !icon.node.IsSet() {
				continue
			}
			if e = icon.node.Validate(); e != nil {
				return e
			}
			for i := 0; i < 2; i++ {
				if i > 0 && p.rangeState == nil {
					break
				}
				if navigation[i] == nil {
					navigation[i] = map[string]templ.Component{}
				}
				name := fmt.Sprintf("header-%d-%s", i, icon.key)
				part := actionName(icon.key) + "-icon"
				navigation[i][icon.key], e = capture(name, Role{Owner: root, Part: part, PanelIndex: i, RangePart: rangePart(p)}, contents.Render(icon.node, nil))
				if e != nil {
					return e
				}
			}
		}
		var removeIcon templ.Component
		if p.multiple != nil {
			removeIcon, e = capture("remove-icon", Role{Owner: root, Part: "remove-icon"}, icons.Builtin("close", nil))
			if e != nil {
				return e
			}
		}
		bodies := map[string]templ.Component{}
		cellSources := []any{}
		for i, cell := range p.Cells {
			mode := cell.Mode
			if mode == "" {
				mode = picker
			}
			var baseKey string
			if e = run(ctx, "cellKey", map[string]any{"value": cell.Value, "mode": mode, "now": now, "locale": languageLocale(language)}, &baseKey); e != nil {
				return e
			}
			physicalCount := 1
			if p.rangeState != nil {
				physicalCount = 2
			}
			for panelIndex := range physicalCount {
				key := baseKey
				if p.rangeState != nil {
					key = []string{"left:", "right:"}[panelIndex] + key
				}
				if bodies[key] != nil {
					return fmt.Errorf("datepicker: duplicate finite cell source")
				}
				name := fmt.Sprintf("finite-%d-%d", panelIndex, i)
				body, e := capture(name, Role{Owner: root, CellKey: key, Type: string(mode), Part: "cell", PanelIndex: panelIndex, RangePart: rangePart(p)}, contents.Render(cell.Content, nil))
				if e != nil {
					return e
				}
				bodies[key] = body
				cellSources = append(cellSources, map[string]any{"key": key, "source": name, "mode": mode})
			}
		}

		allRows := make([][]rowView, len(panels))
		allHeaders := make([][]headerCellView, len(panels))
		for panelIndex, physical := range panels {
			if physical.Type != "time" && physical.ClassName == "" {
				return fmt.Errorf("datepicker: missing original panel className")
			}
			for _, header := range physical.HeaderCells {
				cell := headerCellView{Key: header.Key, Text: header.Text}
				if len(header.LabelStyle) != 0 {
					cell.LabelMarker = header.Key
				}
				allHeaders[panelIndex] = append(allHeaders[panelIndex], cell)
			}
			rows := []rowView{}
			for _, row := range physical.Rows {
				out := rowView{Key: row.Key, ClassName: row.ClassName}
				if row.Week != nil {
					out.Week = &weekView{nativeWeek: *row.Week, Key: "week:" + row.Key}
				}
				for _, cell := range row.Cells {
					body := bodies[cell.ContentKey]
					if p.renderer != nil && p.renderer.config.CellRender != nil {
						var v date.Value
						if e = json.Unmarshal(cell.Value, &v); e != nil {
							return e
						}
						origin := originTemplate(prefix, cell.Text)
						count := 0
						once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
							count++
							if count > 1 {
								return fmt.Errorf("datepicker: cell origin consumed twice")
							}
							return origin.Render(ctx, w)
						})
						role := Role{Owner: root, CellKey: cell.ContentKey, Type: cell.Type, Part: "cell", PanelIndex: panelIndex, RangePart: rangePart(p)}
						n, e := p.renderer.config.CellRender(context.WithValue(control.WithoutField(ctx), roleKey{}, role), v, CellInfo{now, PanelMode(cell.Type), language, once})
						if e != nil {
							return e
						}
						name := "renderer-" + cell.ContentKey
						body, e = capture(name, role, contents.Render(n, nil))
						if e != nil {
							return e
						}
						cellSources = append(cellSources, map[string]any{"key": cell.ContentKey, "source": name, "mode": cell.Type})
					}
					if body == nil {
						body = originTemplate(prefix, cell.Text)
					}
					out.Cells = append(out.Cells, cellView{nativeCell: cell, Owner: root, Prefix: prefix, State: initial.State, Content: body})
				}
				rows = append(rows, out)
			}
			allRows[panelIndex] = rows
		}
		rows := allRows[0]
		timeSources := []any{}
		timeBodies := map[string]templ.Component{}
		for i, cell := range p.TimeCells {
			primitive, e := timeCellValue(cell)
			if e != nil {
				return e
			}
			raw, e := primitive.JSON()
			if e != nil {
				return e
			}
			keyRaw, _ := json.Marshal([]any{cell.SubType, json.RawMessage(raw)})
			key := string(keyRaw)
			if _, exists := timeBodies[key]; exists {
				return fmt.Errorf("datepicker: duplicate finite time cell")
			}
			name := fmt.Sprintf("time-finite-%d", i)
			body, e := capture(name, Role{Owner: root, CellKey: key, Type: "time", Part: "cell", RangePart: rangePart(p), SubType: cell.SubType, Unit: primitive}, contents.Render(cell.Content, nil))
			if e != nil {
				return e
			}
			timeBodies[key] = body
			timeSources = append(timeSources, map[string]any{"key": key, "source": name, "subType": cell.SubType, "value": json.RawMessage(raw)})
		}
		var timeView *timePanelView
		if initial.TimePanel != nil {
			timeView = &timePanelView{HeaderText: initial.TimePanel.HeaderText}
			for _, column := range initial.TimePanel.Columns {
				out := timeColumnView{Type: column.Type}
				for _, unit := range column.Units {
					var primitiveRaw any
					if e = json.Unmarshal(unit.Value, &primitiveRaw); e != nil {
						return e
					}
					primitive, e := timeCellValue(TimeCell{SubType: TimeUnit(column.Type), Value: primitiveRaw})
					if e != nil {
						return e
					}
					keyRaw, _ := json.Marshal([]any{column.Type, primitiveRaw})
					key := string(keyRaw)
					body := timeBodies[key]
					if p.renderer != nil && p.renderer.config.TimeCellRender != nil {
						if len(p.TimeCells) > 0 {
							return fmt.Errorf("datepicker: finite time cells and Renderer.TimeCellRender are separate sources")
						}
						count := 0
						origin := timeOriginTemplate(prefix, unit.Label)
						once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
							count++
							if count > 1 {
								return fmt.Errorf("datepicker: time cell origin consumed twice")
							}
							return origin.Render(ctx, w)
						})
						role := Role{Owner: root, CellKey: key, Type: "time", Part: "cell", RangePart: rangePart(p), SubType: TimeUnit(column.Type), Unit: primitive}
						node, e := p.renderer.config.TimeCellRender(context.WithValue(control.WithoutField(ctx), roleKey{}, role), primitive, TimeCellInfo{Today: now, Type: Time, SubType: TimeUnit(column.Type), Locale: language, origin: once})
						if e != nil {
							return e
						}
						name := "time-renderer-" + key
						body, e = capture(name, role, contents.Render(node, nil))
						if e != nil {
							return e
						}
						timeSources = append(timeSources, map[string]any{"key": key, "source": name, "subType": column.Type, "value": primitiveRaw})
					}
					if body == nil {
						body = timeOriginTemplate(prefix, unit.Label)
					}
					out.Units = append(out.Units, timeUnitView{nativeTimeUnit: unit, Key: key, Content: body})
				}
				timeView.Columns = append(timeView.Columns, out)
			}
		}
		tagSources := []any{}
		tagBodies := map[string]templ.Component{}
		tagViews := []tagView{}
		if p.multiple != nil {
			finite := p.multiple.props.Tags
			if len(finite) > 0 && p.renderer != nil && p.renderer.tagRender != nil {
				return fmt.Errorf("datepicker: finite Tags and Renderer.TagRender are separate sources")
			}
			finiteValues := make([]date.Value, len(finite))
			for i, tag := range finite {
				if e = accepted(tag.Value, false); e != nil {
					return e
				}
				finiteValues[i] = tag.Value
			}
			var keys []string
			if len(finite) > 0 {
				if e = run(ctx, "tagKeys", finiteValues, &keys); e != nil {
					return e
				}
			}
			for i, tag := range finite {
				name := fmt.Sprintf("tag-finite-%d", i)
				key := keys[i]
				body, e := capture(name, Role{Owner: root, Part: "tag", TagKey: key, TagValue: tag.Value}, contents.Render(tag.Content, nil))
				if e != nil {
					return e
				}
				tagBodies[key] = body
				tagSources = append(tagSources, map[string]any{"key": key, "source": name})
			}
			if p.renderer != nil && p.renderer.tagRender != nil {
				for i, tag := range initial.Tags {
					count := 0
					tagDisabled := disabled || initialDisabled
					if p.renderer.request != nil {
						tagDisabled = p.renderer.request.Disabled
					}
					origin := defaultTag(prefix, tag.Label, tag.Value, !tagDisabled, removeIcon)
					once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						count++
						if count > 1 {
							return fmt.Errorf("datepicker: tag origin consumed twice")
						}
						return origin.Render(ctx, w)
					})
					role := Role{Owner: root, Part: "tag", TagKey: tag.ContentKey, TagValue: tag.Value}
					content, e := p.renderer.tagRender(context.WithValue(control.WithoutField(ctx), roleKey{}, role), TagInfo{Value: tag.Value, Label: tag.Label, Disabled: tagDisabled, Closable: !tagDisabled, Index: i, owner: root, origin: once})
					if e != nil {
						return e
					}
					name := "tag-renderer-" + tag.ContentKey
					body, e := capture(name, role, contents.Render(content, nil))
					if e != nil {
						return e
					}
					tagBodies[tag.ContentKey] = body
					tagSources = append(tagSources, map[string]any{"key": tag.ContentKey, "source": name})
				}
			}
			for _, tag := range initial.TagItems {
				body := tagBodies[tag.ContentKey]
				if body == nil {
					body = defaultTag(prefix, tag.Label, tag.Value, tag.Closable, removeIcon)
				}
				tagViews = append(tagViews, tagView{nativeTag: tag, Owner: root, Prefix: prefix, Content: body})
			}
		}
		footer := p.ExtraFooter
		if p.renderer != nil && p.renderer.config.RenderExtraFooter != nil {
			footer, e = p.renderer.config.RenderExtraFooter(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: root, Type: string(values.Mode), Part: "footer", RangePart: rangePart(p)}), values.Mode)
			if e != nil {
				return e
			}
		}
		var footerNode templ.Component
		if footer.Renderable() {
			footerNode, e = capture("extra-footer", Role{Owner: root, Type: string(values.Mode), Part: "footer", RangePart: rangePart(p)}, contents.Render(footer, nil))
			if e != nil {
				return e
			}
		}
		var nowButton, okButton templ.Component
		if initial.ShowNow {
			label := text("today", "Today")
			if p.timePicker || show != nil {
				label = text("now", "Now")
			}
			factory := p.Components.NowButton
			if factory == nil {
				factory = element.HTML("button")
			}
			nowButton = footerButton("NowButton", factory, prefix+"-now", "datepicker-now", label, initial.NowDisabled)
		}
		if needConfirm {
			label := text("ok", "OK")
			factory := p.Components.OKButton
			if factory == nil {
				factory = p.Components.Button
			}
			if factory != nil {
				okButton = footerButton("OKButton", factory, prefix+"-ok", "datepicker-ok", label, initial.OKDisabled)
			} else {
				child := button.New(button.Props{ID: root + "-ok", Class: prefix + "-ok", Size: "small", Type: button.Primary}, templ.Raw(templ.EscapeString(label)))
				okButton = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					return child.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", TransientDisabled: true}), w)
				})
			}
		}
		panelModel := panelView{Navigation: navigation[0], Time: timeView, TimeOnly: p.timePicker, ShowTime: show != nil, Owner: root, Prefix: prefix, Type: initial.Panel.Type, ClassName: initial.Panel.ClassName, State: initial.State, Actions: initial.Panel.Header.Actions, Views: initial.Panel.Header.Views, HeaderCells: allHeaders[0], Rows: rows, Footer: footerNode, OK: okButton, ShowNow: initial.ShowNow, NeedConfirm: needConfirm, RTL: settings.Direction == config.RTL, NowButton: nowButton}
		panelMode := PanelMode(panelModel.Type)
		if p.timePicker {
			panelMode = Time
		}
		panelModel.Component = p.Components.Panels[panelMode]
		panelModel.Presets = presetLabels
		var panel templ.Component = panelTemplate(panelModel)
		if p.rangeState != nil {
			physical := []panelView{}
			for i, plan := range panels {
				v := panelModel
				v.Type = plan.Type
				if !p.timePicker {
					v.Component = p.Components.Panels[PanelMode(plan.Type)]
				}
				v.ClassName = plan.ClassName
				v.HeaderCells = allHeaders[i]
				v.Actions = plan.Header.Actions
				v.Views = plan.Header.Views
				v.Rows = allRows[i]
				v.PanelIndex = i
				v.Navigation = navigation[i]
				physical = append(physical, v)
			}
			panel = rangePanelTemplate(panelModel, physical)
		}

		if p.renderer != nil && p.renderer.config.PanelRender != nil {
			origin := panel
			count := 0
			once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				count++
				if count > 1 {
					return fmt.Errorf("datepicker: panel origin consumed twice")
				}
				return origin.Render(ctx, w)
			})
			panel, e = p.renderer.config.PanelRender(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: root, Type: string(values.Mode), Part: "panel", RangePart: rangePart(p)}), PanelInfo{values.PickerValue, values.Mode, once})
			if e != nil {
				return e
			}
			if panel == nil {
				return fmt.Errorf("datepicker: PanelRender returned nil")
			}
		}
		if _, e = capture("panel", Role{Owner: root, Type: string(values.Mode), Part: "panel", RangePart: rangePart(p)}, panel); e != nil {
			return e
		}
		wire["cells"] = cellSources
		if len(tagSources) > 0 {
			wire["tags"] = tagSources
		}
		if len(timeSources) > 0 {
			wire["timeCells"] = timeSources
		}
		raw, e := json.Marshal(wire)
		if e != nil {
			return e
		}
		c, e := protocol.Decode[protocol.DatePickerConfig]("DatePickerConfig", raw)
		if e != nil {
			return e
		}
		encoded, e := protocol.Marshal("DatePickerConfig", c)
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(root), root, initial.CSS); e != nil {
			return e
		}
		if p.multiple != nil {
			if e = scope.RegisterStyle(semanticstyles.ID(root)+"-motion-tags", root+":motion:tags", initial.TagCSS); e != nil {
				return e
			}
		}
		scope.Require("datepicker")
		attrs := p.Attrs
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		if e = registerStyleAttributes(id, attrs); e != nil {
			return e
		}
		attrs["autocomplete"] = wire["autoComplete"]
		attrs["placeholder"] = wire["placeholder"]
		if p.Name != "" {
			attrs["name"] = p.Name
		}
		for k, v := range control.FieldAttrs(ctx, attrs) {
			attrs[k] = v
		}
		if status != "" {
			rootAttrs["data-antgo-field-status"] = status
		}
		for k, v := range compact.Attributes(compact.Current(ctx)) {
			rootAttrs[k] = v
		}
		v := view{RemoveIcon: removeIcon, Multiple: p.multiple != nil, Tags: tagViews, TagRest: initial.TagRest, TagRestHidden: initial.TagRestHidden, Placeholder: wire["placeholder"].(string), ID: id, Root: root, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Caller: templ.Classes(caller, p.RootClass, initial.State.ClassNames["root"]).String(), Classes: initial.Classes, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), Text: initial.Text, ClearLabel: clearConfig.Label.Or(text("clear", "Clear")), ClearTabIndex: clearTabIndex, State: initial.State, Disabled: disabled || initialDisabled, ReadOnly: p.InputReadOnly, AutoFocus: p.AutoFocus, Required: p.Required, HasPrefix: p.Prefix.Renderable(), HasSuffix: hasSuffix, AllowClear: clear, ClearVisible: initial.ClearVisible, Size: initial.Size, PrefixNode: contents.Render(p.Prefix, nil), SuffixNode: suffixNode, ClearIcon: clearIcon, Feedback: feedback, Attrs: attrs, RootAttrs: rootAttrs, Sources: sources}
		v.InputComponent = p.Components.Input
		clearNode, e := capture("clear", Role{Owner: root, Part: "clear"}, clearTemplate(v))
		_ = clearNode
		if e != nil {
			return e
		}
		if p.rangeState != nil {
			separator := p.rangeState.props.Separator
			if !separator.IsSet() || separator.Kind() == "null" {
				if settings.RangePicker != nil {
					separator = settings.RangePicker.Separator
				}
			}
			custom := separator.IsSet() && separator.Kind() != "null"
			var child templ.Component = icons.Builtin("swap-right", nil)
			if custom {
				child = contents.Render(separator, nil)
			}
			sep, e := capture("separator", Role{Owner: root, Part: "separator"}, rangeSeparator(prefix, !custom, child))
			if e != nil {
				return e
			}
			v.Range = true
			v.Separator = sep
			v.RangeInputs = initial.Inputs
			v.InputIDs = wire["rangeInputIds"].([2]string)
			for i := range 2 {
				v.RangePlaceholders[i] = wire["rangePlaceholders"].([2]string)[i]
				v.RangeAttrs[i] = maps.Clone(p.rangeState.props.Attrs[i])
				if v.RangeAttrs[i] == nil {
					v.RangeAttrs[i] = templ.Attributes{}
				}
				if e = registerStyleAttributes(v.InputIDs[i], v.RangeAttrs[i]); e != nil {
					return e
				}
				if name := p.rangeState.props.Name[i]; name != "" {
					v.RangeAttrs[i]["name"] = name
				}
				for k, a := range control.FieldAttrs(ctx, v.RangeAttrs[i]) {
					v.RangeAttrs[i][k] = a
				}
			}
		}
		v.Sources = sources
		return template(v).Render(ctx, w)
	})
}
func languageLocale(l locale.Locale) string {
	p, _ := l.Data()["DatePicker"].(map[string]any)
	lang, _ := p["lang"].(map[string]any)
	v, _ := lang["locale"].(string)
	return v
}
func resolveClear(local, provider any, legacy, providerLegacy content.Node) (*configuration.InputClearValue, templ.Component, error) {
	clear, err := configuration.MergeInputClear(local, provider)
	if err != nil {
		return nil, nil, err
	}
	if clear == nil {
		clear = &configuration.InputClearValue{Enabled: true}
	}
	if !clear.Enabled {
		return clear, templ.NopComponent, nil
	}
	if legacy.IsSet() {
		own, err := configuration.InputClear(local)
		if err != nil {
			return nil, nil, err
		}
		if own == nil || !own.Icon.IsSet() {
			clear.Icon = legacy
		}
	}
	if !clear.Icon.IsSet() {
		clear.Icon = providerLegacy
	}
	if !clear.Icon.IsSet() {
		return clear, icons.Builtin("close-circle", nil), nil
	}
	if !clear.Icon.Renderable() {
		clear.Enabled = false
		return clear, templ.NopComponent, nil
	}
	return clear, contents.Render(clear.Icon, nil), nil
}

func footerButton(name string, factory element.Renderer, class, part, label string, disabled bool) templ.Component {
	attrs := templ.Attributes{"type": "button", "class": class, "data-antgo-part": part}
	if disabled {
		attrs["disabled"] = true
	}
	return contents.NativeSlot("datepicker: Components."+name, "div", []string{"button"}, factory, attrs, templ.Raw(templ.EscapeString(label)))
}
