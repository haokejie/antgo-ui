package transfer

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/transferstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"strconv"
)

type view struct {
	Single                                                       Side
	ID, Prefix, Theme, CSSVar, Config, StateKey, Caller, Classes string
	Attrs                                                        templ.Attributes
	State                                                        protocol.SemanticState
	Source, Target                                               sectionView
	Actions, Sources                                             templ.Component
}
type sectionView struct {
	Owner, Side, Prefix, Classes                                              string
	State                                                                     protocol.SemanticState
	HasSearch, Remove, Custom, NotFound, HasFooter                            bool
	Rows                                                                      []rowView
	Checkbox, Dropdown, Count, Title, Search, Body, Empty, Pagination, Footer templ.Component
}
type rowView struct {
	Owner, Side, Prefix, Index, Classes, Text, RemoveLabel string
	State                                                  protocol.SemanticState
	Disabled, Remove                                       bool
	Checkbox, Label, DeleteIcon                            templ.Component
}
type sideLayout struct {
	Side, Logical, Direction, Query       string
	Indexes, FilteredIndexes, DataIndexes []int
	Checked                               []any
	Active                                bool
	Items                                 []map[string]any
	Status                                struct {
		Status                    string
		SelectedCount, TotalCount int
		EnabledKeys               []any
	}
	Page struct {
		Config            map[string]any
		Current, PageSize float64
	}
}
type ssrView struct {
	Source, Target sideLayout
	CSS            string
}

func rawHTML(value string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, value); return err })
}
func customIcon(attrs templ.Attributes, node content.Node) templ.Component {
	return iconTemplate(attrs, contents.Render(node, nil))
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("transfer-static")
		}
		return err
	})
}

func New[K any](props Props[K]) templ.Component {
	frozen, freezeErr := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if freezeErr != nil {
			return freezeErr
		}
		p, err := cloneProps(frozen)
		if err != nil {
			return err
		}
		ctx = templ.ClearChildren(ctx)
		if p.Disabled.IsNull() || p.ShowSelectAll.IsNull() {
			return fmt.Errorf("transfer: boolean options cannot be null")
		}
		if err = render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Transfer
		if defaults == nil {
			defaults = &config.TransferConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("transfer: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		stable, err = control.FieldID(ctx, stable)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, stable, "transfer", p.Key)
		if err != nil {
			return err
		}
		p.Ref = NewRef(id)
		prefix, err := config.Prefix(ctx, "transfer", p.PrefixCls)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		consumer, err := configuration.TokenConsumer(ctx, "Transfer")
		if err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if err = scope.RegisterSharedStyle(transferstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), transferstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		keysCodec, tr, sr, tb, sb, selectedControlled, err := boundKeys(ctx, p)
		if err != nil {
			return err
		}
		metadata, items, labels, err := sourceRecords(ctx, p)
		if err != nil {
			return err
		}
		if p.single == Target && !p.TargetKeys.IsSet() && tb == nil {
			keys := make([]any, len(items))
			for i, item := range items {
				keys[i] = item.Key
			}
			target, err := typedKeys[K](ctx, keysCodec, keys)
			if err != nil {
				return err
			}
			_, tr, err = codec.Encode(target)
			if err != nil {
				return err
			}
		}
		states, err := semanticStates(ctx, p, defaults)
		if err != nil {
			return err
		}
		disabled := p.Disabled.Or(settings.ComponentDisabled)
		state := states[0]
		if disabled {
			state = states[1]
		}
		locale := map[string]string{}
		local := p.Locale
		if local == nil {
			local = &Locale{}
		}
		for name, override := range map[string]option.Value[string]{"searchPlaceholder": local.SearchPlaceholder, "itemUnit": local.ItemUnit, "itemsUnit": local.ItemsUnit, "remove": local.Remove, "selectAll": local.SelectAll, "deselectAll": local.DeselectAll, "selectCurrent": local.SelectCurrent, "selectInvert": local.SelectInvert, "removeAll": local.RemoveAll, "removeCurrent": local.RemoveCurrent} {
			if override.IsNull() {
				return fmt.Errorf("transfer: locale text cannot be null")
			}
			text, exists := override.Get()
			if !exists {
				text, err = settings.Locale.Text("Transfer", name)
				if err != nil {
					return err
				}
			}
			locale[name] = text
		}
		search, err := searchConfig(p.ShowSearch, locale["searchPlaceholder"])
		if err != nil {
			return err
		}
		renderer := p.renderer
		customList := p.ListRender != nil || renderer != nil && renderer.config.ListRender != nil
		page, err := paginationConfig(p.Pagination, customList)
		if err != nil {
			return err
		}
		changeCodec, err := codec.For[Change[K]]()
		if err != nil {
			return err
		}
		selectCodec, err := codec.For[SelectChange[K]]()
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		footerFlags, labelFlags := []bool{false, false}, []bool{false, false}
		for i := 0; i < 2; i++ {
			if i < len(p.Footer) {
				footerFlags[i] = p.Footer[i].Truthy()
			}
			if i < len(p.SelectAllLabels) {
				labelFlags[i] = p.SelectAllLabels[i].Renderable()
			}
			if renderer != nil {
				footerFlags[i] = footerFlags[i] || renderer.config.Footer != nil
				labelFlags[i] = labelFlags[i] || renderer.config.SelectAllLabels != nil
			}
		}
		status := p.Status
		hasFeedback := false
		if st := control.CurrentStatus(ctx); st != nil {
			if status == "" && !p.HasStatus {
				status = st.Initial
			}
			hasFeedback = st.HasFeedback
		}
		if status != "" && status != "error" && status != "warning" {
			return fmt.Errorf("transfer: invalid status")
		}
		caller := templ.Classes(defaults.Class, p.Class, p.RootClass).String()
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "status": status, "callerClass": caller, "targetControlled": true, "selectedControlled": selectedControlled, "disabled": disabled, "rtl": settings.Direction == config.RTL, "oneWay": p.OneWay, "showSelectAll": p.ShowSelectAll.Or(true), "customList": p.ListRender != nil, "hasFeedback": hasFeedback, "items": metadata, "targetKeys": tr, "selectedKeys": sr, "keysCodec": keysCodec, "changeCodec": changeCodec, "selectCodec": selectCodec, "search": search, "pagination": page, "locale": locale, "semantics": states, "events": events, "footer": footerFlags, "labels": labelFlags}
		wire["customList"] = customList
		if renderer != nil {
			wire["renderer"], err = renderer.wire(ctx)
			if err != nil {
				return err
			}
			if renderer.frame != nil {
				wire["renderFrame"] = renderer.frame
			}
		}
		if tb != nil {
			wire["targetBinding"] = tb
		}
		if sb != nil {
			wire["selectedBinding"] = sb
		}
		if raw, e := p.FilterOption.JSON(false); e != nil {
			return e
		} else if raw != nil {
			var filter protocol.Expression
			if err = json.Unmarshal(raw, &filter); err != nil {
				return err
			}
			wire["filter"] = filter
		}
		if binding, e := control.Event(ctx, p.OnChange); e != nil {
			return e
		} else if binding != nil {
			wire["onChange"] = binding
		}
		if binding, e := control.Event(ctx, p.OnSelectChange); e != nil {
			return e
		} else if binding != nil {
			wire["onSelectChange"] = binding
		}
		if binding, e := control.Event(ctx, p.OnSearch); e != nil {
			return e
		} else if binding != nil {
			wire["onSearch"] = binding
		}
		if binding, e := control.Event(ctx, p.OnScroll); e != nil {
			return e
		} else if binding != nil {
			wire["onScroll"] = binding
		}
		var initial ssrView
		if err = run(ctx, "prepare", map[string]any{"id": id, "prefix": prefix, "config": wire}, &initial); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, initial.CSS); err != nil {
			return err
		}
		childCtx := control.WithoutField(ctx)
		sources := []templ.Component{}
		bank := map[string]string{}
		capture := func(name string, side Side, index int, part string, child templ.Component, deferStyles bool) (templ.Component, error) {
			var body bytes.Buffer
			done := func() {}
			if deferStyles {
				done = scope.DeferStyles()
			}
			defer done()
			if child != nil {
				if e := child.Render(context.WithValue(childCtx, roleKey{}, Role{id, side, index, part}), &body); e != nil {
					return nil, e
				}
			}
			text := body.String()
			bank[name] = text
			sources = append(sources, sourceTemplate(name, rawHTML(text)))
			return rawHTML(text), nil
		}
		titles := p.Titles
		if titles == nil {
			titles = local.Titles
		}
		if titles == nil {
			domain, _ := settings.Locale.Data()["Transfer"].(map[string]any)
			values, _ := domain["titles"].([]any)
			for _, v := range values {
				if text, ok := v.(string); ok {
					titles = append(titles, content.Text(text))
				}
			}
		}
		var sourceViews [2]sectionView
		layouts := []sideLayout{initial.Source, initial.Target}
		for s, layout := range layouts {
			side := Source
			if s == 1 {
				side = Target
			}
			if p.single != "" && p.single != side {
				continue
			}
			name := string(side)
			var info ListInfo[K]
			if p.ListRender != nil || renderer != nil {
				selected, e := typedKeys[K](ctx, keysCodec, layout.Checked)
				if e != nil {
					return e
				}
				info = ListInfo[K]{Ref: p.Ref, Side: side, Direction: Direction(layout.Direction), Disabled: disabled, SelectedKeys: selected, FilterValue: layout.Query, Current: layout.Page.Current, PageSize: layout.Page.PageSize}
				for _, index := range layout.FilteredIndexes {
					info.FilteredItems = append(info.FilteredItems, items[index])
				}
				for _, index := range layout.DataIndexes {
					info.DataSource = append(info.DataSource, items[index])
				}
			}
			sv := sectionView{Owner: id, Side: name, Prefix: prefix, State: state, HasSearch: search["enabled"].(bool), Remove: p.OneWay && s == 1, HasFooter: footerFlags[s], NotFound: len(layout.FilteredIndexes) == 0, Checkbox: templ.NopComponent, Dropdown: templ.NopComponent, Count: templ.NopComponent, Title: templ.NopComponent, Search: templ.NopComponent, Body: templ.NopComponent, Empty: templ.NopComponent, Pagination: templ.NopComponent, Footer: templ.NopComponent}
			visible := map[int]bool{}
			for _, index := range layout.Indexes {
				visible[index] = true
			}
			for i, label := range labels {
				if _, err = capture(fmt.Sprintf("%s-label-%d", side, i), side, i, "label", contents.Render(label, nil), !visible[i]); err != nil {
					return err
				}
			}
			title := content.Node{}
			if s < len(titles) {
				title = titles[s]
			}
			sv.Title, err = capture(name+"-title", side, -1, "title", contents.Render(title, nil), false)
			if err != nil {
				return err
			}
			if labelFlags[s] {
				node := content.Node{}
				if renderer != nil && renderer.config.SelectAllLabels != nil {
					node, err = renderer.config.SelectAllLabels(context.WithValue(childCtx, roleKey{}, Role{id, side, -1, "selectAllLabel"}), info, SelectAllInfo{SelectedCount: layout.Status.SelectedCount, TotalCount: layout.Status.TotalCount})
				} else {
					node = p.SelectAllLabels[s]
				}
				if err != nil {
					return err
				}
				sv.Count, err = capture(name+"-count", side, -1, "selectAllLabel", contents.Render(node, nil), false)
			} else {
				unit := locale["itemUnit"]
				if layout.Status.TotalCount > 1 {
					unit = locale["itemsUnit"]
				}
				count := strconv.Itoa(layout.Status.TotalCount)
				if layout.Status.SelectedCount > 0 {
					count = strconv.Itoa(layout.Status.SelectedCount) + "/" + count
				}
				sv.Count = contents.Render(content.Text(count+" "+unit), nil)
			}
			if err != nil {
				return err
			}
			for i, item := range items {
				checked := containsKey(layout.Checked, item.Key)
				check := checkbox.New(checkbox.Props{ID: fmt.Sprintf("%s-%s-check-%d", id, side, i), Class: templ.Classes(prefix+"-list-checkbox", state.ClassNames[name+".itemIcon"]).String(), Checked: option.Some(checked), Disabled: option.Some(disabled || item.Disabled), SkipGroup: true})
				if _, err = capture(fmt.Sprintf("%s-check-%d", side, i), side, i, "checkbox", check, !visible[i]); err != nil {
					return err
				}
			}
			header := checkbox.New(checkbox.Props{ID: id + "-" + name + "-all", Class: prefix + "-list-checkbox", Checked: option.Some(layout.Status.Status == "all"), Indeterminate: layout.Status.Status == "part", Disabled: option.Some(disabled || len(layout.Status.EnabledKeys) == 0), SkipGroup: true})
			headerNode, e := capture(name+"-header", side, -1, "headerCheckbox", header, false)
			if e != nil {
				return e
			}
			if p.ShowSelectAll.Or(true) && !sv.Remove && layout.Page.Config == nil {
				sv.Checkbox = headerNode
			}
			for _, all := range []bool{false, true} {
				menuItems := []menu.Item{}
				add := func(keyName, label string) {
					menuItems = append(menuItems, menu.Item{Key: key.String(keyName), Label: content.Text(label), OnClick: event.Do[menu.Info](p.Ref.menu(side, keyName))})
				}
				if sv.Remove {
					if layout.Page.Config != nil {
						add("removeCurrent", locale["removeCurrent"])
					}
					add("removeAll", locale["removeAll"])
				} else {
					label := locale["selectAll"]
					if all {
						label = locale["deselectAll"]
					}
					add("selectAll", label)
					if layout.Page.Config != nil {
						add("selectCurrent", locale["selectCurrent"])
					}
					add("selectInvert", locale["selectInvert"])
				}
				icon := p.SelectionsIcon
				if !icon.IsSet() || icon.Kind() == "null" {
					icon = defaults.SelectionsIcon
				}
				trigger := func(a templ.Attributes, _ templ.Component) templ.Component { return icons.Builtin("down", a) }
				if icon.IsSet() {
					chosen := icon
					trigger = func(a templ.Attributes, _ templ.Component) templ.Component { return customIcon(a, chosen) }
				}
				drop := dropdown.New(dropdown.Props{ID: fmt.Sprintf("%s-%s-dropdown-%t", id, side, all), Disabled: option.Some(disabled), RenderTrigger: trigger, Menu: &menu.Props{Items: menuItems, Selectable: option.Some(false)}})
				node, e := capture(fmt.Sprintf("%s-dropdown-%t", side, all), side, -1, "selections", drop, all != (layout.Status.Status == "all"))
				if e != nil {
					return e
				}
				if p.ShowSelectAll.Or(true) && all == (layout.Status.Status == "all") {
					sv.Dropdown = node
				}
			}
			if sv.HasSearch {
				sv.Search, err = capture(name+"-search", side, -1, "search", Search(input.Props{ID: id + "-" + name + "-search", Class: prefix + "-list-search", Value: option.Some(search["defaultValue"].(string)), Placeholder: search["placeholder"].(string), Disabled: option.Some(disabled)}), false)
				if err != nil {
					return err
				}
			}
			notFound, err := configuration.EmptyContent(ctx, "Transfer", content.Node{})
			if err != nil {
				return err
			}
			if !notFound.IsSet() {
				notFound = content.View(empty.New(empty.Props{ID: id + "-" + name + "-empty", Image: empty.PresentedImageSimple()}))
			}
			if local.NotFoundContent != nil {
				index := 0
				if layout.Direction == "right" {
					index = 1
				}
				if index < len(local.NotFoundContent) {
					notFound = local.NotFoundContent[index]
				} else {
					notFound = content.Node{}
				}
			}
			sv.Empty, err = capture(name+"-empty", side, -1, "empty", contents.Render(notFound, nil), !sv.NotFound)
			if err != nil {
				return err
			}
			if footerFlags[s] {
				node := content.Node{}
				if renderer != nil && renderer.config.Footer != nil {
					node, err = renderer.config.Footer(context.WithValue(childCtx, roleKey{}, Role{id, side, -1, "footer"}), info)
				} else {
					node = p.Footer[s]
				}
				if err != nil {
					return err
				}
				sv.Footer, err = capture(name+"-footer", side, -1, "footer", contents.Render(node, nil), false)
				if err != nil {
					return err
				}
			}
			if customList {
				body := content.Node{}
				if renderer != nil && renderer.config.ListRender != nil {
					body, err = renderer.config.ListRender(context.WithValue(childCtx, roleKey{}, Role{id, side, -1, "customList"}), info)
				} else {
					info.DataSource = info.FilteredItems
					body = p.ListRender(info)
				}
				if err != nil {
					return err
				}
				sv.Custom = body.Truthy()
				if sv.Custom {
					sv.Body, err = capture(name+"-custom", side, -1, "customList", contents.Render(body, nil), false)
					if err != nil {
						return err
					}
				}
			}
			if layout.Page.Config != nil {
				sv.Pagination, err = capture(name+"-pagination", side, -1, "pagination", pagination.New(pagination.Props{ID: id + "-" + name + "-pagination", Class: prefix + "-list-pagination", Size: config.Small, Current: option.Some(layout.Page.Current), PageSize: option.Some(layout.Page.PageSize), Total: float64(len(layout.FilteredIndexes)), Disabled: disabled, Simple: page["simple"], ShowSizeChanger: page["showSizeChanger"], ShowLessItems: page["showLessItems"].(bool)}), false)
				if err != nil {
					return err
				}
			}
			deleteNode, e := capture(name+"-delete-icon", side, -1, "removeIcon", icons.Builtin("delete", nil), true)
			if e != nil {
				return e
			}
			for _, i := range layout.Indexes {
				item := items[i]
				text := metadata[i]["renderedText"].(string)
				itemDisabled := disabled || item.Disabled
				checked := containsKey(layout.Checked, item.Key)
				rv := rowView{Owner: id, Side: name, Prefix: prefix, Index: strconv.Itoa(i), State: state, Text: text, Disabled: itemDisabled, Remove: sv.Remove, RemoveLabel: locale["remove"], Label: rawHTML(bank[fmt.Sprintf("%s-label-%d", side, i)]), Checkbox: rawHTML(bank[fmt.Sprintf("%s-check-%d", side, i)]), DeleteIcon: deleteNode, Classes: templ.Classes(prefix+"-list-content-item", state.ClassNames[name+".item"], templ.KV(prefix+"-list-content-item-disabled", itemDisabled), templ.KV(prefix+"-list-content-item-checked", checked && !itemDisabled)).String()}
				sv.Rows = append(sv.Rows, rv)
			}
			sv.Classes = templ.Classes(prefix+"-section", state.ClassNames[name+".section"], templ.KV(prefix+"-section-with-pagination", layout.Page.Config != nil), templ.KV(prefix+"-section-with-footer", sv.HasFooter)).String()
			sourceViews[s] = sv
		}
		actionNodes := []templ.Component{}
		if p.single == "" {
			actions := p.Actions
			if actions == nil {
				actions = p.Operations
			}
			controls := OperationProps{Actions: actions, Direction: settings.Direction, OneWay: p.OneWay, Disabled: disabled, RightActive: initial.Source.Active, LeftActive: initial.Target.Active}.controls(id)
			for i, info := range controls {
				var node content.Node
				if p.RenderAction != nil {
					node = p.RenderAction(info)
				} else {
					node = info.defaultButton(id, event.Binding[button.Click]{})
				}
				captured, e := capture("action-"+string(info.Direction), "", i, "action", contents.Render(node, nil), false)
				if e != nil {
					return e
				}
				actionNodes = append(actionNodes, captured)
			}
			for i := len(controls); i < len(actions); i++ {
				node, e := capture("extra-"+strconv.Itoa(i), "", i, "actionExtra", contents.Render(actions[i], nil), false)
				if e != nil {
					return e
				}
				actionNodes = append(actionNodes, node)
			}
		}
		attrs := maps.Clone(p.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		if p.single != "" {
			attrs["data-antgo-transfer-single"] = string(p.single)
		}
		maps.Copy(attrs, control.FieldRoot(ctx))
		maps.Copy(attrs, control.FieldAttrs(ctx, attrs))
		if consumer {
			attrs["data-antgo-token-consumer"] = "Transfer"
		}
		payload, err := protocol.Marshal("TransferConfig", wire)
		if err != nil {
			return err
		}
		scope.Require("transfer")
		classes := templ.Classes(prefix, caller, hash, settings.CSSVar.Key, state.ClassNames["root"], templ.KV(prefix+"-disabled", disabled), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-customize-list", customList), templ.KV(prefix+"-status-"+status, status != ""), templ.KV(prefix+"-has-feedback", hasFeedback)).String()
		return template(view{Single: p.single, ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: string(payload), StateKey: render.StateKey(stable, p.Key), Caller: caller, Classes: classes, Attrs: attrs, State: state, Source: sourceViews[0], Target: sourceViews[1], Actions: render.Group(actionNodes...), Sources: render.Group(sources...)}).Render(ctx, w)
	})
}
func containsKey(keys []any, key any) bool {
	needle, _ := actionKey(key)
	b, _ := json.Marshal(needle)
	for _, k := range keys {
		wire, err := actionKey(k)
		if err == nil {
			raw, _ := json.Marshal(wire)
			if bytes.Equal(raw, b) {
				return true
			}
		}
	}
	return false
}
func typedKeys[K any](ctx context.Context, c protocol.Codec, keys []any) ([]K, error) {
	var out []K
	err := run(ctx, "store", map[string]any{"codec": c, "value": keys}, &out)
	return out, err
}
