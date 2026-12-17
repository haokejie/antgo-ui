package listy

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/listystyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"math"
	"slices"
	"strings"
)

type normalizedItem struct {
	Key, GroupKey json.RawMessage
	TaggedKey     string
	Index         int
}
type normalizedGroup struct {
	Key       json.RawMessage
	TaggedKey string
	Indices   []int
}
type normalized struct {
	Items  []normalizedItem
	Groups []normalizedGroup
}
type sourceView struct{ Name, HTML string }
type rowView struct {
	Key, Type, Source string
	Index             int
	GroupKey          json.RawMessage
}
type groupView struct {
	Key               json.RawMessage
	TaggedKey, Source string
	Rows              []rowView
}
type initialView struct {
	Rows                                     []rowView
	Groups                                   []groupView
	Virtual                                  bool
	StyleCSS, GeometryCSS, Classes           string
	Bar                                      bool
	HorizontalBar                            bool
	HorizontalBarClass, HorizontalThumbClass string
	BarClass, ThumbClass                     string
}
type view struct {
	ID, Prefix, Theme, CSSVar, Config, StateKey, Classes string
	RTL, Grouped, Sticky, Virtual                        bool
	Attrs                                                templ.Attributes
	Rows                                                 []rowView
	Groups                                               []groupView
	Sources                                              []sourceView
	BySource                                             map[string]string
	ClassNames                                           semantic.ClassNames
	Bar                                                  bool
	HorizontalBar                                        bool
	HorizontalBarClass, HorizontalThumbClass             string
	BarClass, ThumbClass                                 string
}

func clone[T any](p Props[T]) Props[T] {
	p.Items = slices.Clone(p.Items)
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Events = slices.Clone(p.Events)
	if p.Group != nil {
		q := *p.Group
		p.Group = &q
	}
	return p
}
func primitive(raw json.RawMessage) (value.Value, error) {
	var wire protocol.ComputedValue
	if len(raw) > 0 && raw[0] == '"' {
		wire = protocol.ComputedValue{Kind: "string", Scalar: raw}
	} else {
		n := string(raw)
		wire = protocol.ComputedValue{Kind: "number", Number: &n}
	}
	data, e := protocol.Marshal("ComputedValue", wire)
	if e != nil {
		return value.Value{}, e
	}
	var result value.Value
	e = json.Unmarshal(data, &result)
	return result, e
}
func sourceOwner(id, kind, tagged string) string {
	sum := sha256.Sum256([]byte(tagged))
	return fmt.Sprintf("%s-%s-%x", id, kind, sum[:8])
}
func semanticState[T any](ctx context.Context, p Props[T], d *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	if d.Resolve.IsSet() {
		v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: p})
		if e != nil {
			return protocol.SemanticState{}, e
		}
		provider = v
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: p}))
	}
	for _, v := range []semantic.Slots{{ClassNames: d.ClassNames, Styles: d.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if e := semanticstyles.ValidateSlots(v, "root", "item", "groupHeader"); e != nil {
			return protocol.SemanticState{}, e
		}
	}
	styles := []protocol.SemanticStyle{}
	for _, part := range []string{"root", "item", "groupHeader"} {
		layers := []semantic.Style{d.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, d.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(d.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles}, nil
}

func New[T any](props Props[T]) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		if p.ItemRender == nil {
			return fmt.Errorf("listy: ItemRender is required")
		}
		if p.RowKey == nil {
			return fmt.Errorf("listy: RowKey is required")
		}
		if p.Virtual.IsNull() || p.Height.IsNull() || p.ScrollWidth.IsNull() || p.RowHoverable.IsNull() {
			return fmt.Errorf("listy: Virtual, Height, ScrollWidth and RowHoverable cannot be null")
		}
		if h, ok := p.Height.Get(); ok && (math.IsNaN(h) || math.IsInf(h, 0)) {
			return fmt.Errorf("listy: Height must be finite")
		}
		if w, ok := p.ScrollWidth.Get(); ok && (math.IsNaN(w) || math.IsInf(w, 0) || w < 0) {
			return fmt.Errorf("listy: ScrollWidth must be a non-negative finite width")
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("listy: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		if e := render.Attributes(p.Attrs, "id", "class", "style"); e != nil {
			return e
		}
		attrs, e := render.NativeAttributes(p.Attrs)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "listy", p.Key)
		if e != nil {
			return e
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "listy", p.PrefixCls)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		defaults := settings.Listy
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		input := map[string]any{"items": p.Items}
		if p.Items == nil {
			input["items"] = []T{}
		}
		switch key := p.RowKey.(type) {
		case string:
			input["rowKey"] = key
		case func(T) any, func(T, int) any:
			var getKey func(T, int) any
			switch callback := key.(type) {
			case func(T) any:
				if callback != nil {
					getKey = func(item T, _ int) any { return callback(item) }
				}
			case func(T, int) any:
				getKey = callback
			}
			if getKey == nil {
				return fmt.Errorf("listy: RowKey callback cannot be nil")
			}
			keys := make([]any, len(p.Items))
			for i, item := range p.Items {
				keys[i] = getKey(item, i)
			}
			input["keys"] = keys
		default:
			return fmt.Errorf("listy: RowKey requires a field, func(T) any or func(T,int) any")
		}
		if p.Group != nil {
			if p.Group.Key == nil || p.Group.Title == nil {
				return fmt.Errorf("listy: Group needs Key and Title")
			}
			keys := []any{}
			for _, item := range p.Items {
				keys = append(keys, p.Group.Key(item))
			}
			input["groupKeys"] = keys
		}
		var rows normalized
		if e = run(ctx, "normalize", input, &rows); e != nil {
			return e
		}
		token := map[string]any{"fontHeight": resolved.Token["fontHeight"], "paddingSM": resolved.Token["paddingSM"]}
		if local, ok := resolved.Components["Listy"]; ok {
			part := map[string]any{}
			for _, name := range []string{"fontHeight", "paddingSM", "itemPaddingBlock"} {
				if value, ok := local[name]; ok {
					part[name] = value
				}
			}
			token["Listy"] = part
		}
		optionInput := map[string]any{"token": token}
		if value, ok := p.Virtual.Get(); ok {
			optionInput["virtual"] = value
		}
		if value, ok := settings.Virtual.Get(); ok {
			optionInput["contextVirtual"] = value
		}
		var options struct{ Virtual bool }
		if e = run(ctx, "resolveOptions", optionInput, &options); e != nil {
			return e
		}
		state, e := semanticState(ctx, p, defaults)
		if e != nil {
			return e
		}
		v := view{ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, StateKey: render.StateKey(p.ID, p.Key), RTL: settings.Direction == config.RTL, Grouped: p.Group != nil, Sticky: p.Sticky, Virtual: options.Virtual, Attrs: attrs, BySource: map[string]string{}, ClassNames: state.ClassNames}
		items, groups := []map[string]any{}, []map[string]any{}
		prepare := func(owner, part string, role Role, node templ.Component) error {
			role.Owner = id
			role.PhysicalOwner = owner
			role.Part = part
			childCtx := context.WithValue(render.WithRegion(control.WithoutField(ctx), owner), roleKey{}, role)
			var body bytes.Buffer
			if e := node.Render(childCtx, &body); e != nil {
				return e
			}
			v.Sources = append(v.Sources, sourceView{Name: owner, HTML: body.String()})
			v.BySource[owner] = body.String()
			return nil
		}
		for _, row := range rows.Items {
			owner := sourceOwner(id, "item", row.TaggedKey)
			k, e := primitive(row.Key)
			if e != nil {
				return e
			}
			role := Role{Owner: id, PhysicalOwner: owner, Key: k, Index: row.Index, Part: "item"}
			if len(row.GroupKey) > 0 {
				role.GroupKey, e = primitive(row.GroupKey)
				if e != nil {
					return e
				}
			}
			index := row.Index
			item := p.Items[index]
			roleCopy := role
			node := templ.ComponentFunc(func(childCtx context.Context, w io.Writer) error {
				n, e := p.ItemRender(context.WithValue(childCtx, roleKey{}, roleCopy), item, index)
				if e != nil {
					return e
				}
				return contents.Render(n, nil).Render(childCtx, w)
			})
			if e = prepare(owner, "item", role, node); e != nil {
				return e
			}
			entry := map[string]any{"key": row.Key, "source": owner}
			if len(row.GroupKey) > 0 {
				entry["groupKey"] = row.GroupKey
			}
			items = append(items, entry)
		}
		for _, group := range rows.Groups {
			key, e := primitive(group.Key)
			if e != nil {
				return e
			}
			data := []T{}
			for _, index := range group.Indices {
				data = append(data, p.Items[index])
			}
			owner := sourceOwner(id, "group", group.TaggedKey)
			entry := map[string]any{"key": group.Key, "source": owner}
			for _, part := range []string{"groupHeader", "stickyHeader"} {
				if part == "stickyHeader" && (!p.Sticky || !options.Virtual) {
					continue
				}
				physical := owner
				if part == "stickyHeader" {
					physical = sourceOwner(id, "sticky", group.TaggedKey)
					entry["stickySource"] = physical
				}
				role := Role{Owner: id, PhysicalOwner: physical, Key: key, GroupKey: key, Index: -1, Part: part}
				groupData := slices.Clone(data)
				groupKey := key
				node := templ.ComponentFunc(func(childCtx context.Context, w io.Writer) error {
					n, e := p.Group.Title(childCtx, groupKey, groupData)
					if e != nil {
						return e
					}
					return contents.Render(n, nil).Render(childCtx, w)
				})
				if e = prepare(physical, part, role, node); e != nil {
					return e
				}
			}
			groups = append(groups, entry)
		}

		listeners, e := control.DOMEvents(ctx, p.Events)
		if e != nil {
			return e
		}
		scroll, e := control.Event(ctx, p.OnScroll)
		if e != nil {
			return e
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		wire := map[string]any{"items": items, "groups": groups, "grouped": p.Group != nil, "sticky": p.Sticky, "token": token, "semantics": []protocol.SemanticState{state}, "prefix": prefix, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "callerClass": defaults.Class, "rootClass": templ.Classes(p.RootClass, p.Class).String(), "rtl": v.RTL, "zeroRuntime": zero, "events": listeners}
		if width, ok := p.ScrollWidth.Get(); ok {
			wire["scrollWidth"] = width
		}
		if hover, ok := p.RowHoverable.Get(); ok {
			wire["rowHoverable"] = hover
		}
		if h, ok := p.Height.Get(); ok {
			wire["height"] = h
		}
		if virtual, ok := p.Virtual.Get(); ok {
			wire["virtual"] = virtual
		}
		if virtual, ok := settings.Virtual.Get(); ok {
			wire["contextVirtual"] = virtual
		}
		if scroll != nil {
			wire["onScroll"] = scroll
		}
		var initial initialView
		if e = run(ctx, "prepare", map[string]any{"id": id, "config": wire}, &initial); e != nil {
			return e
		}
		payload, e := protocol.Marshal("ListyConfig", wire)
		if e != nil {
			return e
		}
		v.Config = string(payload)
		v.Rows = initial.Rows
		v.Groups = initial.Groups
		v.Classes = templ.Classes(initial.Classes, v.CSSVar).String()
		v.Virtual = initial.Virtual
		v.Bar = initial.Bar
		v.BarClass = initial.BarClass
		v.ThumbClass = initial.ThumbClass
		v.HorizontalBar = initial.HorizontalBar
		v.HorizontalBarClass = initial.HorizontalBarClass
		v.HorizontalThumbClass = initial.HorizontalThumbClass
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, initial.StyleCSS); e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-listy", id+":motion:listy", initial.GeometryCSS); e != nil {
			return e
		}
		if _, e = configuration.TokenConsumer(ctx, "Listy"); e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" {
			if e = scope.RegisterSharedStyle(listystyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), listystyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		scope.Require("listy")
		return template(v).Render(ctx, w)
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e == nil {
			scope.Require("listy-static")
		}
		return e
	})
}
func partClasses(v view, part string) string {
	names := []string{v.Prefix + "-" + part, v.ClassNames[part]}
	if part == "groupHeader" {
		names[0] = v.Prefix + "-group-header"
		if !v.Virtual && v.Sticky {
			names = append(names, v.Prefix+"-group-header-sticky")
		}
	}
	return strings.Join(names, " ")
}
