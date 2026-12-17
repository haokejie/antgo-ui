package collapse

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/collapsestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
	"strconv"
	"strings"
)

var parts = []string{"root", "header", "title", "body", "icon"}

type panelView struct {
	Item                    Item
	Wire                    protocol.CollapseItem
	Index                   int
	Active, Legacy, Extra   bool
	Attrs                   templ.Attributes
	Header, Body, ExtraBody templ.Component
	Icons                   [2]templ.Component
}
type viewEntry struct {
	Panel *panelView
	Raw   templ.Component
}
type view struct {
	Props                                                                                        Props
	ID, Prefix, RootPrefix, Theme, CSSVar, Hash, StateKey, Class, CallerClass, Config, MotionCSS string
	Attrs                                                                                        templ.Attributes
	Entries                                                                                      []viewEntry
	State                                                                                        protocol.SemanticState
}

func cloneItem(item Item) Item {
	item.Attrs = maps.Clone(item.Attrs)
	item.Events = slices.Clone(item.Events)
	item.Style = maps.Clone(item.Style)
	item.ClassNames = maps.Clone(item.ClassNames)
	item.Styles = semantic.Clone(semantic.Slots{Styles: item.Styles}).Styles
	return item
}
func cloneKeys(raw any) any {
	switch value := raw.(type) {
	case []string:
		return slices.Clone(value)
	case []any:
		return slices.Clone(value)
	}
	if raw != nil {
		value := reflectCloneSlice(raw)
		if value != nil {
			return value
		}
	}
	return raw
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.ActiveKey = cloneKeys(p.ActiveKey)
	p.DefaultActiveKey = cloneKeys(p.DefaultActiveKey)
	if p.Items != nil {
		items := slices.Clone(p.Items)
		for i := range items {
			items[i] = cloneItem(items[i])
		}
		p.Items = items
	}
	return p
}
func validCollapsible(value Collapsible) bool {
	return value == "" || value == Header || value == Icon || value == Disabled
}
func itemPart(index int, part string) string { return "item-" + strconv.Itoa(index) + "-" + part }
func (v view) partClass(index int, part string) string {
	return v.State.ClassNames[itemPart(index, part)]
}
func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := cloneProps(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		activeKeys, controlled, err := normalizeKeys(p.ActiveKey)
		if err != nil {
			return err
		}
		defaultsKeys, _, err := normalizeKeys(p.DefaultActiveKey)
		if err != nil {
			return err
		}
		if p.BindActiveKey.IsSet() && controlled {
			return fmt.Errorf("collapse: BindActiveKey and ActiveKey are mutually exclusive")
		}
		if !validCollapsible(p.Collapsible) || p.Bordered.IsNull() {
			return fmt.Errorf("collapse: invalid Collapsible or Bordered")
		}
		for _, placement := range []Placement{p.ExpandIconPlacement, p.ExpandIconPosition} {
			if placement != "" && placement != Start && placement != End {
				return fmt.Errorf("collapse: invalid icon placement")
			}
		}
		if err = render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Collapse
		if defaults == nil {
			defaults = &config.CollapseConfig{}
		}
		if p.BindActiveKey.IsSet() && (p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("collapse: BindActiveKey with Go semantic callbacks requires controlled Region rendering")
		}
		if p.Size == "" {
			p.Size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		if p.Size == "" {
			p.Size = config.Middle
		}
		if p.Size != config.Small && p.Size != config.Middle && p.Size != config.Medium && p.Size != config.Large {
			return fmt.Errorf("collapse: invalid Size")
		}
		p.Bordered = optionBoolean(p.Bordered, true)
		if p.ExpandIconPlacement == "" {
			p.ExpandIconPlacement = p.ExpandIconPosition
		}
		if p.ExpandIconPlacement == "" {
			p.ExpandIconPlacement = Start
		}
		entries, err := collect(ctx, p.Items, nodes)
		if err != nil {
			return err
		}
		ctx = templ.ClearChildren(ctx)
		prefix, err := config.Prefix(ctx, "collapse", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("collapse: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, "collapse", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		wire := protocol.CollapseConfig{ActiveKeys: activeKeys, DefaultActiveKeys: defaultsKeys, Controlled: controlled, Accordion: p.Accordion, Items: []protocol.CollapseItem{}, RootPrefix: settings.PrefixCls, Rtl: settings.Direction == config.RTL, Semantics: []protocol.SemanticState{}, Events: []protocol.DOMListener{}, Warnings: []protocol.DevWarning{}}
		if p.BindActiveKey.IsSet() {
			raw, _, e := p.BindActiveKey.Source(ctx)
			if e != nil {
				return e
			}
			binding, e := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if e != nil {
				return e
			}
			shape, value, present, e := bindingValue(ctx, binding)
			if e != nil {
				return e
			}
			wire.Binding = &binding
			wire.ValueCodec = &shape
			controlled = present
			wire.Controlled = present
			if present {
				if value == nil {
					activeKeys = []string{}
				} else {
					array, ok := value.([]any)
					if !ok {
						return fmt.Errorf("collapse: binding needs a string array")
					}
					activeKeys = []string{}
					for _, item := range array {
						if item == nil {
							activeKeys = append(activeKeys, "null")
							continue
						}
						text, ok := item.(string)
						if !ok {
							return fmt.Errorf("collapse: binding needs string items")
						}
						activeKeys = append(activeKeys, text)
					}
				}
			}
			wire.ActiveKeys = activeKeys
		}
		keys := defaultsKeys
		if controlled {
			keys = activeKeys
		}
		if p.Items == nil && (len(nodes) > 0 || len(entries) > 0) {
			wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Collapse", "deprecated", "`children` is deprecated. Please use `items` instead.", false)...)
		}
		if p.DestroyInactivePanel.IsSet() {
			wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Collapse", "deprecated", "`destroyInactivePanel` is deprecated. Please use `destroyOnHidden` instead.", false)...)
		}
		if p.ExpandIconPosition != "" {
			wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Collapse", "deprecated", "`expandIconPosition` is deprecated. Please use `expandIconPlacement` instead.", false)...)
		}
		panels := []panelView{}
		order := []viewEntry{}
		seen := map[string]bool{}
		for sourceIndex, entry := range entries {
			if entry.item == nil {
				order = append(order, viewEntry{Raw: entry.raw})
				continue
			}
			item := cloneItem(*entry.item)
			if entry.disabledDeclared {
				wire.Warnings = append(wire.Warnings, devwarning.Add(ctx, "Collapse.Panel", "deprecated", "`disabled` is deprecated. Please use `collapsible=disabled` instead.", false)...)
			}
			if !validCollapsible(item.Collapsible) || item.ShowArrow.IsNull() {
				return fmt.Errorf("collapse: invalid item Collapsible or ShowArrow")
			}
			if item.Collapsible == "" {
				item.Collapsible = p.Collapsible
			}
			key := strconv.Itoa(sourceIndex)
			if item.Key.IsSet() {
				key, err = keyText(item.Key)
				if err != nil {
					return err
				}
				if entry.legacy && key == "" {
					key = strconv.Itoa(sourceIndex)
				}
			}
			if seen[key] {
				return fmt.Errorf("collapse: duplicate normalized item key %q", key)
			}
			seen[key] = true
			for _, node := range []content.Node{item.Label, item.Body, item.Extra} {
				if err = node.Validate(); err != nil {
					return err
				}
			}
			if err = render.Attributes(item.Attrs, "id", "class", "style"); err != nil {
				return err
			}
			attrs, e := render.NativeAttributes(item.Attrs)
			if e != nil {
				return e
			}
			if attrs == nil {
				attrs = templ.Attributes{}
			}
			if item.ID != "" {
				attrs["id"] = item.ID
			}
			if entry.disabled {
				attrs["disabled"] = true
			}
			clickable, e := control.Event(ctx, item.OnItemClick)
			if e != nil {
				return e
			}
			events, e := control.DOMEvents(ctx, item.Events)
			if e != nil {
				return e
			}
			itemWire := protocol.CollapseItem{Key: key, Collapsible: string(item.Collapsible), ShowArrow: item.ShowArrow.Or(true), ForceRender: item.ForceRender, Destroy: item.DestroyOnHidden.Or(p.DestroyOnHidden.Or(p.DestroyInactivePanel.Or(false))), Legacy: entry.legacy, HasExtra: !item.Extra.IsNullish() && item.Extra.Kind() != "bool", CustomIcon: p.ExpandIcon != nil || defaults.ExpandIcon.Name != "", OnItemClick: clickable, Events: events}
			index := len(panels)
			if err := scope.ClaimID(panelID(id, index)); err != nil {
				return err
			}
			wire.Items = append(wire.Items, itemWire)
			panel := panelView{Item: item, Wire: itemWire, Index: index, Active: active(keys, key, p.Accordion), Legacy: entry.legacy, Extra: itemWire.HasExtra, Attrs: attrs}
			panel.Header = contents.Render(item.Label, nil)
			panel.ExtraBody = contents.Render(item.Extra, nil)
			panels = append(panels, panel)
			order = append(order, viewEntry{Panel: &panels[len(panels)-1]})
		}
		// Rebind after slice growth; entries retain source order without exposing hidden templates as siblings.
		cursor := 0
		for i := range order {
			if order[i].Panel != nil {
				order[i].Panel = &panels[cursor]
				cursor++
			}
		}
		state, err := semanticState(ctx, p, defaults, panels)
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
			if err = scope.RegisterSharedStyle(collapsestyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), collapsestyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls)); err != nil {
				return err
			}
		}
		wire.HashClass = hash
		wire.ZeroRuntime = zero
		wire.Semantics = []protocol.SemanticState{state}
		css, err := semanticstyles.OwnedCSSPriority(id, wire.Semantics, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		wire.Events, err = control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		wire.OnChange, err = control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		classes := templ.Classes(prefix, prefix+"-icon-placement-"+string(p.ExpandIconPlacement), templ.KV(prefix+"-borderless", !p.Bordered.Or(true)), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-ghost", p.Ghost), templ.KV(prefix+"-small", p.Size == config.Small), templ.KV(prefix+"-large", p.Size == config.Large), defaults.Class, p.Class, p.RootClass, state.ClassNames["root"]).String()
		v := view{Props: p, ID: id, Prefix: prefix, RootPrefix: settings.PrefixCls, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Class: classes, CallerClass: templ.Classes(p.Class, p.RootClass, defaults.Class).String(), Entries: order, State: state}
		for index := range panels {
			panel := &panels[index]
			panel.Body, err = prepare(ctx, scope, contents.Render(panel.Item.Body, nil), !panel.Active && !panel.Wire.ForceRender)
			if err != nil {
				return err
			}
			if panel.Wire.CustomIcon {
				for phase := 0; phase < 2; phase++ {
					info := expandInfo(v, *panel, phase == 1)
					node := content.Node{}
					if p.ExpandIcon != nil {
						node = p.ExpandIcon(info)
					} else {
						root, e := contents.Registry(ctx).RenderRoot(defaults.ExpandIcon, templ.Attributes{"class": info.Class})
						if e != nil {
							return e
						}
						node = content.View(root)
					}
					if err = node.Validate(); err != nil {
						return err
					}
					if panel.Wire.ShowArrow {
						iconContext := context.WithValue(ctx, expandContextKey{}, expandContext{info})
						panel.Icons[phase], err = prepare(iconContext, scope, iconFragment(v, iconPanel(*panel, phase == 1), node), panel.Active != (phase == 1))
						if err != nil {
							return err
						}
					} else {
						panel.Icons[phase] = templ.NopComponent
					}
				}
			}
		}
		motion := arrowCSS(id, panels, wire.Rtl)
		if err = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-collapse", id+":motion:collapse", motion); err != nil {
			return err
		}
		v.MotionCSS = motion
		encoded, err := protocol.Marshal("CollapseConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		v.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		for name := range v.Attrs {
			if name != "role" && !strings.HasPrefix(name, "aria-") && !strings.HasPrefix(name, "data-") {
				delete(v.Attrs, name)
			}
		}
		scope.Require("collapse")
		return template(v).Render(ctx, w)
	})
}
func prepare(ctx context.Context, scope *render.Scope, node templ.Component, deferred bool) (templ.Component, error) {
	var body bytes.Buffer
	restore := func() {}
	if deferred {
		restore = scope.DeferStyles()
	}
	defer restore()
	if err := node.Render(ctx, &body); err != nil {
		return nil, err
	}
	return templ.Raw(body.String()), nil
}
func bindingValue(ctx context.Context, b protocol.ValueBinding) (protocol.Codec, any, bool, error) {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return protocol.Codec{}, nil, false, err
	}
	model, err := scope.Model(b.Model)
	if err != nil {
		return protocol.Codec{}, nil, false, err
	}
	root, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return protocol.Codec{}, nil, false, err
	}
	parts := make([]any, len(b.Path))
	for i, raw := range b.Path {
		if err = json.Unmarshal(raw, &parts[i]); err != nil {
			return protocol.Codec{}, nil, false, err
		}
	}
	shape, value, present, err := codec.At(model.Codec, root, parts)
	if err != nil {
		return shape, nil, false, err
	}
	if shape.Kind != "array" || shape.Items == nil || shape.Items.Kind != "string" || shape.Format != nil {
		return shape, nil, false, fmt.Errorf("collapse: BindActiveKey needs an ordinary string-array source")
	}
	return shape, value, present, nil
}
func arrowCSS(id string, panels []panelView, rtl bool) string {
	var out strings.Builder
	for _, panel := range panels {
		if panel.Wire.ForceRender && !panel.Active {
			fmt.Fprintf(&out, `[data-antgo-collapse-panel="%d"][data-antgo-collapse-owner="%s"]{display:none}`, panel.Index, semanticstyles.Quote(id))
		}
		if !panel.Wire.CustomIcon && panel.Active {
			angle := "90"
			if rtl {
				angle = "-90"
			}
			fmt.Fprintf(&out, `[data-antgo-collapse-arrow="%d"][data-antgo-collapse-owner="%s"]{transform:rotate(%sdeg)}`, panel.Index, semanticstyles.Quote(id), angle)
		}
	}
	if out.Len() == 0 {
		return "/* collapse motion */"
	}
	return out.String()
}

// Styles 为 zeroRuntime 显式加载结构样式。
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("collapse-static")
		return nil
	})
}
