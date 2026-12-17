package pagination

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/paginationstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	bindingstate "github.com/haokejie/antgo-ui/state"
	"io"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

type itemView struct {
	Plan  itemPlan
	Class string
	Attrs templ.Attributes
	Body  templ.Component
}
type sourceView struct {
	Key  string
	Body templ.Component
}
type view struct {
	ID, Prefix, RootPrefix, IconPrefix, Theme, CSSVar, Hash, Config, StateKey, Class, Caller, CurrentText string
	Consumer, Disabled, Simple, ReadOnly, ShowLessItems, HasTotal, GoBoolean, HasGo, RTL, ShowTitle       bool
	Go, Total, Select                                                                                     templ.Component
	Plan                                                                                                  pagePlan
	State                                                                                                 protocol.SemanticState
	Locale                                                                                                map[string]string
	Attrs                                                                                                 templ.Attributes
	Items                                                                                                 []itemView
	Sources                                                                                               []sourceView
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("pagination-static")
		return nil
	})
}
func capture(ctx context.Context, node content.Node) (templ.Component, error) {
	var b bytes.Buffer
	if err := contents.Render(node, nil).Render(ctx, &b); err != nil {
		return nil, err
	}
	return raw(b.String()), nil
}
func raw(value string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, value); return err })
}
func itemNumber(value string) (float64, error) {
	n, err := strconv.ParseFloat(value, 64)
	if err != nil {
		return 0, fmt.Errorf("pagination: invalid planned page %q", value)
	}
	return n, nil
}

func New(props Props) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		ctx = templ.ClearChildren(ctx)
		if !finite(p.Total) {
			return fmt.Errorf("pagination: finite safe total required")
		}
		if p.Align != "" && p.Align != Start && p.Align != Center && p.Align != End {
			return fmt.Errorf("pagination: invalid alignment")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Pagination
		if defaults == nil {
			defaults = &config.PaginationConfig{}
		}
		if p.Size == "" {
			p.Size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("pagination: invalid size")
		}
		state, err := semanticState(ctx, p, &defaults.Config)
		if err != nil {
			return err
		}
		current, controlled, binding, currentCodec, err := source(ctx, p.Current, p.DefaultCurrent, p.Bind, 1)
		if err != nil {
			return err
		}
		pageSize, sizeControlled, sizeBinding, sizeCodec, err := source(ctx, p.PageSize, p.DefaultPageSize, p.PageSizeBind, 10)
		if err != nil {
			return err
		}
		if p.renderer != nil && p.renderer.request != nil {
			if !controlled {
				current, err = rendererNumber(p.renderer.request.Current)
				if err != nil {
					return err
				}
			}
			if !sizeControlled {
				pageSize, err = rendererNumber(p.renderer.request.PageSize)
				if err != nil {
					return err
				}
			}
		}
		isSimple, readOnly, err := simple(p.Simple)
		if err != nil {
			return err
		}
		isQuick, goButton, err := quick(p.ShowQuickJumper)
		if err != nil {
			return err
		}
		boundary := p.TotalBoundaryShowSizeChanger.Or(defaults.TotalBoundaryShowSizeChanger.Or(50))
		if !finite(boundary) {
			return fmt.Errorf("pagination: finite size changer boundary required")
		}
		var showChanger *bool
		selectProps := selectbox.Props[float64]{}
		if v := defaults.SizeChanger; v != nil {
			enabled := true
			showChanger = &enabled
			selectProps.PopupContainer = v.PopupContainer
			selectProps.PopupClassName = v.PopupClassName
			selectProps.Placement = v.Placement
			selectProps.Virtual = v.Virtual
			if value, ok := v.ShowSearch.Get(); ok {
				selectProps.ShowSearch = value
			}
			if value, ok := v.MatchWidth.Get(); ok {
				selectProps.PopupMatchSelectWidth = value
			}
		}
		switch v := p.ShowSizeChanger.(type) {
		case nil:
			if x, ok := defaults.ShowSizeChanger.Get(); ok {
				showChanger = &x
			}
		case bool:
			showChanger = &v
		case SizeChangerConfig:
			x := true
			showChanger = &x
			selectProps = v.SelectProps
		case *SizeChangerConfig:
			if v != nil {
				x := true
				showChanger = &x
				selectProps = v.SelectProps
			}
		default:
			return fmt.Errorf("pagination: ShowSizeChanger requires bool or SizeChangerConfig")
		}
		input := map[string]any{"total": p.Total, "boundary": boundary, "current": current, "pageSize": pageSize, "simple": isSimple, "quick": isQuick, "showLessItems": p.ShowLessItems, "hideOnSinglePage": p.HideOnSinglePage, "showPrevNextJumpers": p.ShowPrevNextJumpers.Or(true), "disabled": p.Disabled}
		if control.IsListPager(ctx, p.ID) {
			input["listParent"] = true
		}
		if showChanger != nil {
			input["showSizeChanger"] = *showChanger
		}
		e, err := newEvaluator(ctx)
		if err != nil {
			return err
		}
		defer e.cancel()
		var initial pagePlan
		if err = e.export("plan", &initial, input, current, pageSize); err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("pagination: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "pagination", p.Key)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "pagination", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = paginationstyles.Register(scope.RegisterSharedStyle, prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls, themeID, resolved.Token); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		locale := map[string]string{}
		for _, name := range []string{"items_per_page", "jump_to", "jump_to_confirm", "page", "prev_page", "next_page", "prev_5", "next_5", "prev_3", "next_3", "page_size"} {
			locale[name], err = settings.Locale.Text("Pagination", name)
			if err != nil {
				return err
			}
		}
		for name, text := range p.Locale {
			locale[name] = text
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style"); err != nil {
			return err
		}
		componentVariant := config.Variant("")
		if settings.Input != nil {
			componentVariant = settings.Input.Variant
		}
		variant := variantcontext.Resolve(ctx, "", option.Value[bool]{}, componentVariant, settings.Variant)
		variantSource := variantcontext.Source(ctx, "", option.Value[bool]{})
		base := templ.Classes(prefix, p.Class, p.RootClass, defaults.Class, templ.KV(prefix+"-"+string(p.Size), p.Size != ""), templ.KV(prefix+"-mini", p.Size == config.Small), templ.KV(prefix+"-"+string(p.Align), p.Align != ""), templ.KV(prefix+"-simple", isSimple), templ.KV(prefix+"-disabled", p.Disabled), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-bordered", resolved.Token["wireframe"] == true), templ.KV(prefix+"-"+string(variant), variant != config.Outlined)).String()
		hasItem := p.ItemRender != nil || p.renderer != nil && p.renderer.config.ItemRender != nil
		hasTotal := p.ShowTotal != nil || p.renderer != nil && p.renderer.config.ShowTotal != nil
		if (hasItem || hasTotal) && p.renderer == nil && (p.Bind.IsSet() || p.PageSizeBind.IsSet() || !controlled || initial.Changer && !sizeControlled) {
			return fmt.Errorf("pagination: local Go render callbacks require an explicitly registered NewRenderer; controlled content can be refreshed with Region")
		}
		v := view{ID: id, Prefix: prefix, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(stable, p.Key), Class: base, Caller: templ.Classes(defaults.Class, p.Class, p.RootClass).String(), Disabled: p.Disabled, ShowLessItems: p.ShowLessItems, Simple: isSimple, ReadOnly: readOnly, Plan: initial, State: state, Locale: locale, Attrs: attrs, HasTotal: hasTotal, GoBoolean: goButton.Kind() == "bool" && goButton.Truthy(), HasGo: goButton.Truthy(), RTL: settings.Direction == config.RTL, ShowTitle: p.ShowTitle.Or(true)}
		v.CurrentText = e.vm.ToValue(initial.Current).String()
		if hasTotal {
			var node content.Node
			if p.renderer != nil && p.renderer.config.ShowTotal != nil {
				node, err = p.renderer.config.ShowTotal(ctx, TotalInfo{p.Total, initial.Range})
				if err != nil {
					return err
				}
			} else {
				node = p.ShowTotal(TotalInfo{p.Total, initial.Range})
			}
			if err = node.Validate(); err != nil {
				return err
			}
			if !initial.Hidden {
				v.Total, err = capture(ctx, node)
				if err != nil {
					return err
				}
			}
		}
		if goButton.Truthy() && !v.GoBoolean {
			v.Go, err = capture(ctx, goButton)
			if err != nil {
				return err
			}
		}
		bodies, hidden := map[string]itemBody{}, map[string]bool{}
		for _, call := range initial.Calls {
			if call.Type != "jump-prev" && call.Type != "jump-next" {
				continue
			}
			body, truthy, err := prepareItem(ctx, p, v, call)
			if err != nil {
				return err
			}
			bodies[call.Key] = body
			hidden[call.Key] = !truthy
		}
		if err = e.export("plan", &initial, input, current, pageSize, hidden); err != nil {
			return err
		}
		v.Plan = initial
		for _, call := range initial.Calls {
			if call.Type == "jump-prev" || call.Type == "jump-next" {
				continue
			}
			body, truthy, err := prepareItem(ctx, p, v, call)
			if err != nil {
				return err
			}
			bodies[call.Key] = body
			hidden[call.Key] = !truthy
		}
		for _, item := range initial.Items {
			if hidden[item.Key] {
				continue
			}
			v.Items = append(v.Items, itemView{Plan: item, Class: itemClass(prefix, state, item), Attrs: itemAttributes(p, v, item, bodies[item.Key].delegated), Body: bodies[item.Key]})
		}
		for _, kind := range []ItemType{Prev, Next, JumpPrev, JumpNext} {
			page := "0"
			if kind == Next {
				page = initial.AllPages
			}
			key := string(kind) + ":" + page
			var body templ.Component
			for k, b := range bodies {
				if strings.HasPrefix(k, string(kind)+":") {
					body = b
					break
				}
			}
			if body == nil {
				prepared, _, prepareErr := prepareItem(ctx, Props{PrevIcon: p.PrevIcon, NextIcon: p.NextIcon, JumpPrevIcon: p.JumpPrevIcon, JumpNextIcon: p.JumpNextIcon}, v, itemPlan{Type: string(kind), Page: page, Key: key})
				body, err = prepared, prepareErr
				if err != nil {
					return err
				}
			}
			v.Sources = append(v.Sources, sourceView{Key: string(kind), Body: body})
		}
		optionValues := []float64{}
		selectID := id + "-size"
		if initial.Changer {
			if pageSize == nil {
				return fmt.Errorf("pagination: native size changer requires non-null pageSize")
			}
			var rawOptions any = p.PageSizeOptions
			if p.PageSizeOptions == nil {
				rawOptions = []float64{10, 20, 50, 100}
			}
			var numericOptions []float64
			if err = e.export("numberOptions", &numericOptions, rawOptions); err != nil {
				return err
			}
			for _, n := range numericOptions {
				if !finite(n) {
					return fmt.Errorf("pagination: pageSizeOptions must coerce to finite safe numbers")
				}
			}
			value, err := e.call("options", numericOptions, pageSize)
			if err != nil {
				return err
			}
			var options []any
			if err = e.vm.ExportTo(value, &options); err != nil {
				return err
			}
			defaultsOptions := []selectbox.Option{}
			for _, value := range options {
				raw, err := json.Marshal(value)
				if err != nil {
					return fmt.Errorf("pagination: invalid pageSizeOptions")
				}
				var n float64
				if err = json.Unmarshal(raw, &n); err != nil {
					var s string
					if json.Unmarshal(raw, &s) != nil {
						return fmt.Errorf("pagination: pageSizeOptions require numbers or numeric strings")
					}
					js, err := e.vm.RunString("Number(" + strconv.Quote(s) + ")")
					if err != nil {
						return err
					}
					n = js.ToFloat()
				}
				if !finite(n) {
					return fmt.Errorf("pagination: pageSizeOptions must coerce to finite safe numbers")
				}
				optionValues = append(optionValues, n)
				defaultsOptions = append(defaultsOptions, selectbox.Option{Value: n, Label: content.Text(strconv.FormatFloat(n, 'g', -1, 64) + " " + locale["items_per_page"])})
			}
			if replace := p.Components.SizeChanger; replace != nil {
				body := replace(sizeChangerInfo(id, prefix, locale["page_size"], p.Disabled, pageSize.(float64), optionValues))
				if body == nil {
					return fmt.Errorf("pagination: SizeChanger returned a nil component")
				}
				v.Select, err = capture(control.WithoutField(ctx), content.View(body))
				if err != nil {
					return err
				}
			} else {
				if selectProps.Options == nil {
					selectProps.Options = defaultsOptions
				}
				if selectProps.Ref.ID() != "" {
					selectID = selectProps.Ref.ID()
				} else if selectProps.ID != "" {
					selectID = selectProps.ID
				} else {
					selectProps.ID = selectID
				}
				selectProps.Value = option.Some(pageSize.(float64))
				selectProps.DefaultValue = option.Value[float64]{}
				selectProps.Bind = bindingstate.Binding[float64]{}
				selectProps.Size = p.Size
				selectProps.Class = templ.Classes(prefix+"-options-size-changer-select", prefix+"-options-size-changer", selectProps.Class).String()
				if !selectProps.Disabled.IsSet() {
					selectProps.Disabled = option.Some(p.Disabled)
				}
				if selectProps.ShowSearch == nil {
					selectProps.ShowSearch = true
				}
				if selectProps.PopupMatchSelectWidth == nil {
					selectProps.PopupMatchSelectWidth = false
				}
				if selectProps.Attrs == nil {
					selectProps.Attrs = templ.Attributes{}
				}
				if _, ok := selectProps.Attrs["aria-label"]; !ok {
					selectProps.Attrs["aria-label"] = locale["page_size"]
				}
				v.Select, err = capture(control.WithoutField(ctx), content.View(config.Provider(config.Props{ID: id + "-select-scope", PopupContainer: id + "-options"}, selectbox.New(selectProps))))
				if err != nil {
					return err
				}
			}
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		sizeChange, err := control.Event(ctx, p.OnShowSizeChange)
		if err != nil {
			return err
		}
		wireCurrent, err := wireNumber(current)
		if err != nil {
			return err
		}
		wireSize, err := wireNumber(pageSize)
		if err != nil {
			return err
		}
		defaultCurrent, err := number(p.DefaultCurrent, 1)
		if err != nil {
			return err
		}
		defaultSize, err := number(p.DefaultPageSize, 10)
		if err != nil {
			return err
		}
		wireDefaultCurrent, err := wireNumber(defaultCurrent)
		if err != nil {
			return err
		}
		wireDefaultSize, err := wireNumber(defaultSize)
		if err != nil {
			return err
		}
		queries := map[string]string{}
		if p.Responsive {
			if err = gridcontext.ValidateBreakpoints(resolved.Token); err != nil {
				return err
			}
			for _, point := range gridcontext.Points() {
				name, kind := "screen"+strings.ToUpper(point), "min"
				if point == "xs" {
					name, kind = "screenXSMax", "max"
				}
				scalar, _, err := semanticstyles.Scalar(resolved.Token[name], "px")
				if err != nil {
					return err
				}
				queries[point] = "(" + kind + "-width: " + scalar + ")"
			}
		}
		wire := map[string]any{"current": wireCurrent, "pageSize": wireSize, "controlled": controlled, "pageSizeControlled": sizeControlled, "total": p.Total, "disabled": p.Disabled, "size": string(p.Size), "responsive": p.Responsive, "rtl": settings.Direction == config.RTL, "variant": string(variant), "variantSource": variantSource, "align": string(p.Align), "simple": isSimple, "readOnly": readOnly, "quick": isQuick, "goButton": goButton.Truthy(), "goBoolean": v.GoBoolean, "showLessItems": p.ShowLessItems, "hideOnSinglePage": p.HideOnSinglePage, "showTitle": p.ShowTitle.Or(true), "showPrevNextJumpers": p.ShowPrevNextJumpers.Or(true), "boundary": boundary, "showSizeChanger": initial.Changer, "pageSizeOptions": optionValues, "locale": locale, "selectID": selectID, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "semantics": []protocol.SemanticState{state}, "events": events, "queries": queries, "customRender": hasItem || hasTotal, "hasTotal": hasTotal, "warnings": []protocol.DevWarning{}}
		if control.IsListPager(ctx, p.ID) {
			wire["listParent"] = true
		}
		if initial.Changer && p.Components.SizeChanger != nil {
			wire["customSizeChanger"] = true
			if p.renderer != nil {
				wire["customRender"] = true
			}
		}
		wire["defaultCurrent"], wire["defaultPageSize"] = wireDefaultCurrent, wireDefaultSize
		if binding != nil {
			wire["binding"], wire["valueCodec"] = binding, currentCodec
		}
		if sizeBinding != nil {
			wire["pageSizeBinding"], wire["pageSizeCodec"] = sizeBinding, sizeCodec
		}
		if change != nil {
			wire["onChange"] = change
		}
		if sizeChange != nil {
			wire["onShowSizeChange"] = sizeChange
		}
		if p.renderer != nil {
			data, err := p.renderer.wire(ctx)
			if err != nil {
				return err
			}
			wire["renderer"] = data
		}
		encoded, err := protocol.Marshal("PaginationConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		scope.Require("pagination")
		return template(v).Render(ctx, w)
	})
}
