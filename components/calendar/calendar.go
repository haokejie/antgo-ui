package calendar

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/dateclock"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/calendarstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"strings"
)

type nativeCell struct {
	Key, ContentKey, Title, Text, OriginText, Type  string
	Value                                           json.RawMessage
	InView, Selected, Today, ContentToday, Disabled bool
}
type nativeWeek struct {
	Value    json.RawMessage
	Text     string
	Disabled bool
}
type nativeRow struct {
	Key   string
	Cells []nativeCell
	Week  *nativeWeek
}
type nativePanel struct {
	Type    string
	Headers []string
	Rows    []nativeRow
}
type headerOption struct {
	Value int
	Label string
}
type nativeHeader struct {
	Year, Month               int
	YearOptions, MonthOptions []headerOption
}
type initialView struct {
	Panel        nativePanel
	Header       nativeHeader
	State        protocol.SemanticState
	Classes, CSS string
}
type sourceView struct {
	Name    string
	Content templ.Component
}
type cellView struct {
	nativeCell
	Owner, Prefix string
	State         protocol.SemanticState
	Content       templ.Component
	Full          bool
}
type rowView struct {
	Key      string
	Cells    []cellView
	Week     *nativeWeek
	WeekJSON string
}
type view struct {
	ID, Prefix, Theme, CSSVar, Config, StateKey, Classes, Caller string
	State                                                        protocol.SemanticState
	Fullscreen, ShowWeek, RTL, Consumer, CustomHeader            bool
	Header                                                       templ.Component
	Headers                                                      []string
	Rows                                                         []rowView
	PanelType, WeekLabel                                         string
	Sources                                                      []sourceView
	Attrs                                                        templ.Attributes
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("calendar-static")
		}
		return e
	})
}
func New(props Props) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = evaluation.ForRender(ctx)
		ctx = templ.ClearChildren(ctx)
		p := clone(frozen)
		if p.Fullscreen.IsNull() {
			return fmt.Errorf("calendar: Fullscreen cannot be null")
		}
		if len(p.Cells) > 0 && p.renderer != nil && p.renderer.config.hasCells() {
			return fmt.Errorf("calendar: finite Cells and Go Renderer cell callbacks are separate sources")
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("calendar: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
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
		id, e := scope.InstanceID(ctx, p.ID, "calendar", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "picker", p.PrefixCls)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		n, clock, e := dateclock.Capture(scope, p.Now, p.Clock)
		if e != nil {
			return fmt.Errorf("calendar: %w", e)
		}
		value, controlled, binding, mode, modeControlled, modeBinding, e := sources(ctx, p, n)
		if e != nil {
			return e
		}
		if p.renderer != nil && p.renderer.request != nil {
			value = p.renderer.request.Value
			mode = p.renderer.request.Mode
			n = p.renderer.request.Now
		}
		defaults := settings.Calendar
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if p.renderer == nil && p.Bind.IsSet() && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("calendar: date-dependent Go semantic resolver requires NewRenderer")
		}
		states, e := semantics(ctx, p, defaults, value)
		if e != nil {
			return e
		}
		resolved, e := configuration.CurrentStyle(ctx)
		if e != nil {
			return e
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		consumer, e := configuration.TokenConsumer(ctx, "Calendar")
		if e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = calendarstyles.Register(scope.RequireSharedStyle, prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls, theme, resolved.Token); e != nil {
				return e
			}
		}
		language := settings.Locale
		if p.Locale.IsSet() {
			data := p.Locale.Data()
			if local, ok := data["Calendar"]; ok {
				language, e = language.With(map[string]any{"Calendar": local})
				if e != nil {
					return e
				}
			}
		}
		data := language.Data()
		calendarData, ok := data["Calendar"]
		if !ok {
			return fmt.Errorf("calendar: missing Calendar locale")
		}
		language, e = locale.New(language.Name(), map[string]any{"Calendar": calendarData})
		if e != nil {
			return e
		}
		localeRaw, e := json.Marshal(language)
		if e != nil {
			return e
		}
		var localeWire protocol.LocaleSpec
		if e = json.Unmarshal(localeRaw, &localeWire); e != nil {
			return e
		}
		vwire, e := wireDate(value)
		if e != nil {
			return e
		}
		nwire, e := wireDate(n)
		if e != nil {
			return e
		}
		wire := map[string]any{"value": vwire, "controlled": controlled, "mode": mode, "modeControlled": modeControlled, "now": nwire, "clock": clock, "locale": localeWire, "fullscreen": p.Fullscreen.Or(true), "showWeek": p.ShowWeek, "callerClass": strings.TrimSpace(templ.Classes(defaults.Class, p.Class).String()), "rootClass": p.RootClass, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "rtl": settings.Direction == config.RTL, "semantics": states, "cells": []any{}, "customHeader": p.renderer != nil && p.renderer.config.HeaderRender != nil}
		if p.Clock.Domain == ClockBrowser && p.Now.IsUndefined() && p.DefaultValue.IsUndefined() && !controlled && binding == nil && (p.renderer == nil || p.renderer.request == nil) {
			wire["clockValue"] = true
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if modeBinding != nil {
			wire["modeBinding"] = modeBinding
		}
		if p.ValidRange != nil {
			wire["validRange"] = *p.ValidRange
		}
		if raw, e := p.DisabledDate.JSON(false); e != nil {
			return e
		} else if raw != nil {
			var expr protocol.Expression
			if e = json.Unmarshal(raw, &expr); e != nil {
				return e
			}
			wire["disabledDate"] = expr
		}
		for _, b := range []struct {
			name string
			get  func() (*protocol.Binding, error)
		}{{"onChange", func() (*protocol.Binding, error) { return control.Event(ctx, p.OnChange) }}, {"onPanelChange", func() (*protocol.Binding, error) { return control.Event(ctx, p.OnPanelChange) }}, {"onSelect", func() (*protocol.Binding, error) { return control.Event(ctx, p.OnSelect) }}} {
			v, e := b.get()
			if e != nil {
				return e
			}
			if v != nil {
				wire[b.name] = v
			}
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
			if p.renderer.config.DisabledDate != nil {
				if wire["disabledDate"] != nil {
					return fmt.Errorf("calendar: duplicate DisabledDate sources")
				}
				var probes []date.Value
				if e = run(ctx, "probes", map[string]any{"config": wire}, &probes); e != nil {
					return e
				}
				values := []map[string]any{}
				seen := map[string]bool{}
				for _, probe := range probes {
					raw, _ := json.Marshal(probe)
					if seen[string(raw)] {
						continue
					}
					seen[string(raw)] = true
					disabled, e := p.renderer.config.DisabledDate(ctx, probe)
					if e != nil {
						return e
					}
					values = append(values, map[string]any{"value": probe, "disabled": disabled})
				}
				wire["disabledDates"] = values
			}
		}
		renderMode, e := render.ResolveMode(p.RenderMode, settings.RenderMode, render.BrowserIf(p.renderer == nil && len(p.Cells) == 0))
		if e != nil {
			return fmt.Errorf("calendar: %w (Go cells and Renderer require Server)", e)
		}
		var initial initialView
		if e = run(ctx, "prepare", map[string]any{"headerOnly": renderMode == rendering.Browser, "id": id, "prefix": prefix, "config": wire}, &initial); e != nil {
			return e
		}
		sources := []sourceView{}
		cellSources := []any{}
		cellBodies := map[string]struct {
			body templ.Component
			full bool
		}{}
		capture := func(name string, r Role, child templ.Component) (templ.Component, error) {
			var b bytes.Buffer
			if child != nil {
				if e := child.Render(context.WithValue(control.WithoutField(ctx), roleKey{}, r), &b); e != nil {
					return nil, e
				}
			}
			node := templ.Raw(b.String())
			sources = append(sources, sourceView{name, node})
			return node, nil
		}
		for i, cell := range p.Cells {
			mode := cell.Mode
			if mode == "" {
				mode = Month
			}
			var key string
			if e = run(ctx, "cellKey", map[string]any{"value": cell.Value, "mode": mode, "now": nwire, "locale": languageLocale(language)}, &key); e != nil {
				return e
			}
			if _, exists := cellBodies[key]; exists {
				return fmt.Errorf("calendar: duplicate finite cell source")
			}
			name := fmt.Sprintf("finite-%d", i)
			body, e := capture(name, Role{id, key, panelType(mode), "cell"}, contents.Render(cell.Content, nil))
			if e != nil {
				return e
			}
			cellBodies[key] = struct {
				body templ.Component
				full bool
			}{body, cell.Full}
			cellSources = append(cellSources, map[string]any{"key": key, "source": name, "full": cell.Full, "mode": mode})
		}
		rows := []rowView{}
		for _, row := range initial.Panel.Rows {
			out := rowView{Key: row.Key, Week: row.Week}
			if row.Week != nil {
				out.WeekJSON = string(row.Week.Value)
			}
			for _, cell := range row.Cells {
				body, exists := cellBodies[cell.ContentKey]
				var callback cellRenderer
				var full bool
				if p.renderer != nil {
					callback, full = p.renderer.config.cellRenderer(cell.Type)
				}
				if callback != nil {
					origin := originTemplate(prefix, cell.OriginText)
					count := 0
					once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
						count++
						if count > 1 {
							return fmt.Errorf("calendar: origin consumed more than once")
						}
						return origin.Render(ctx, w)
					})
					r := Role{id, cell.ContentKey, cell.Type, "cell"}
					var cellDate date.Value
					if e := json.Unmarshal(cell.Value, &cellDate); e != nil {
						return e
					}
					node, e := callback(context.WithValue(control.WithoutField(ctx), roleKey{}, r), cellDate, CellInfo{Today: n, Type: cell.Type, Locale: language, origin: once})
					if e != nil {
						return e
					}
					name := "renderer-" + cell.ContentKey
					rendered, e := capture(name, r, contents.Render(node, nil))
					if e != nil {
						return e
					}
					body = struct {
						body templ.Component
						full bool
					}{rendered, full}
					exists = true
					cellSources = append(cellSources, map[string]any{"key": cell.ContentKey, "source": name, "full": full, "mode": mode})
				}
				if !exists {
					body.body = templ.NopComponent
				}
				out.Cells = append(out.Cells, cellView{nativeCell: cell, Owner: id, Prefix: prefix, State: initial.State, Content: body.body, Full: body.full})
			}
			rows = append(rows, out)
		}
		var header templ.Component
		if p.renderer != nil && p.renderer.config.HeaderRender != nil {
			header, e = p.renderer.config.HeaderRender(context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Type: string(mode), Part: "header"}), HeaderInfo{Value: value, Type: mode, owner: id})
			if e != nil {
				return e
			}
			if header == nil {
				return fmt.Errorf("calendar: HeaderRender returned nil")
			}
		}
		if header == nil {
			header, e = defaultHeader(ctx, p, id, prefix, mode, initial.Header, initial.State, language, capture)
			if e != nil {
				return e
			}
		}
		wire["cells"] = cellSources
		encoded, e := protocol.Marshal("CalendarConfig", wire)
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, initial.CSS); e != nil {
			return e
		}
		scope.Require("calendar")
		weekLabel, _ := language.Text("Calendar", "lang", "week")
		attrs := control.FieldRoot(ctx)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["data-antgo-render-mode"] = string(renderMode)
		if consumer {
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			attrs["data-antgo-token-consumer"] = "Calendar"
		}
		return template(view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: string(encoded), StateKey: render.StateKey(stable, p.Key), Classes: initial.Classes, Caller: templ.Classes(defaults.Class, p.Class, p.RootClass, initial.State.ClassNames["root"]).String(), State: initial.State, Fullscreen: p.Fullscreen.Or(true), ShowWeek: p.ShowWeek, RTL: settings.Direction == config.RTL, Consumer: consumer, CustomHeader: p.renderer != nil && p.renderer.config.HeaderRender != nil, Header: header, Headers: initial.Panel.Headers, Rows: rows, PanelType: initial.Panel.Type, WeekLabel: weekLabel, Sources: sources, Attrs: attrs}).Render(ctx, w)
	})
}
func panelType(mode Mode) string {
	if mode == Year {
		return "month"
	}
	return "date"
}
func languageLocale(l locale.Locale) string {
	calendar, _ := l.Data()["Calendar"].(map[string]any)
	lang, _ := calendar["lang"].(map[string]any)
	v, _ := lang["locale"].(string)
	return v
}
func defaultHeader(ctx context.Context, p Props, id, prefix string, mode Mode, h nativeHeader, state protocol.SemanticState, language locale.Locale, capture func(string, Role, templ.Component) (templ.Component, error)) (templ.Component, error) {
	headerID := id + "-header"
	scope, e := render.FromContext(ctx)
	if e != nil {
		return nil, e
	}
	if e = scope.ClaimID(headerID); e != nil {
		return nil, e
	}
	size := config.Size("")
	if !p.Fullscreen.Or(true) {
		size = config.Small
	}
	makeSelect := func(name string, value int, options []headerOption) (templ.Component, error) {
		items := []selectbox.Option{}
		for _, o := range options {
			items = append(items, selectbox.Option{Value: o.Value, Label: content.Text(o.Label)})
		}
		props := selectbox.Props[int]{ID: id + "-" + name, Class: prefix + "-calendar-" + name + "-select", Value: option.Some(value), Options: items, Size: size}
		node := config.Provider(config.Props{ID: id + "-" + name + "-scope", PopupContainer: headerID}, selectbox.New(props))
		node = nodeWithSelectContext(node)
		return capture("control-"+name, Role{Owner: id, Type: string(mode), Part: name}, node)
	}
	year, e := makeSelect("year", h.Year, h.YearOptions)
	if e != nil {
		return nil, e
	}
	month, e := makeSelect("month", h.Month, h.MonthOptions)
	if e != nil {
		return nil, e
	}
	yearText, e := language.Text("Calendar", "lang", "year")
	if e != nil {
		return nil, e
	}
	monthText, e := language.Text("Calendar", "lang", "month")
	if e != nil {
		return nil, e
	}
	m := mode
	group := radio.Group(radio.GroupProps[Mode]{ID: id + "-mode", Value: option.Some(&m), OptionType: radio.ButtonOption, Class: prefix + "-calendar-mode-switch", Size: size, Options: []radio.GroupOption[Mode]{{Value: Month, Label: templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(content.Text(monthText), nil).Render(ctx, w)
	})}, {Value: Year, Label: contents.Render(content.Text(yearText), nil)}}})
	modeNode, e := capture("control-mode", Role{Owner: id, Type: string(mode), Part: "mode"}, group)
	if e != nil {
		return nil, e
	}
	return headerTemplate(headerView{Owner: id, ID: headerID, Prefix: prefix, State: state, Year: year, Month: month, Mode: modeNode, ShowMonth: mode == Month}), nil
}
func nodeWithSelectContext(child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return child.Render(control.WithFormItemInput(control.WithoutField(ctx), false), w)
	})
}
func (v cellView) attrs() templ.Attributes {
	classes := []any{v.Prefix + "-cell", v.State.ClassNames["item"], templ.KV(v.Prefix+"-cell-disabled", v.Disabled), templ.KV(v.Prefix+"-cell-selected", v.Selected), templ.KV(v.Prefix+"-cell-in-view", v.InView), templ.KV(v.Prefix+"-cell-today", v.Today)}
	a := templ.Attributes{"class": templ.Classes(classes...).String(), "data-antgo-calendar-cell": v.ContentKey, "data-antgo-calendar-value": string(v.Value), "data-antgo-semantic-part": "item", "data-antgo-semantic-part-owner": v.Owner}
	if v.Title != "" {
		a["title"] = v.Title
	}
	return a
}
