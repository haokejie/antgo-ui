// Package grid implements the twenty-four-column grid and breakpoint observation.
package grid

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"reflect"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	schema "github.com/haokejie/antgo-ui/internal/schema/grid"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Breakpoint string

const (
	XS   Breakpoint = "xs"
	SM   Breakpoint = "sm"
	MD   Breakpoint = "md"
	LG   Breakpoint = "lg"
	XL   Breakpoint = "xl"
	XXL  Breakpoint = "xxl"
	XXXL Breakpoint = "xxxl"
)

type Responsive[T any] map[Breakpoint]T
type Screens map[Breakpoint]bool
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type RowProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	// Gutter accepts a number, CSS string, responsive map, or horizontal/vertical pair.
	Gutter         any
	Align, Justify any
	Wrap           option.Value[bool]
	Style          semantic.Style
}
type ColSize struct{ Span, Order, Offset, Push, Pull, Flex any }
type ColProps struct {
	ID, Class, RootClass, PrefixCls       string
	Ref                                   Ref
	Key                                   key.Value
	Attrs                                 templ.Attributes
	Events                                event.DOMEvents
	Span, Order, Offset, Push, Pull, Flex any
	XS, SM, MD, LG, XL, XXL, XXXL         any
	Style                                 semantic.Style
}

// Observe publishes the browser's complete seven-key map into an optional local
// model and typed callback. It emits no visual wrapper; SSR does not invent a viewport.
type ObserveProps struct {
	ID       string
	Ref      Ref
	Key      key.Value
	Bind     state.Binding[Screens]
	OnChange event.Binding[Screens]
}
type view struct {
	ID, Prefix, Theme, CSSVar, Class, State, StateKey, Kind, Config string
	Attrs                                                           templ.Attributes
	Children                                                        templ.Component
}

func Row(props RowProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, rootAttrs := gridcontext.ConsumeRootAttributes(ctx)
		managedAttrs, rootErr := render.NativeAttributes(rootAttrs)
		if rootErr != nil {
			return rootErr
		}

		if props.Wrap.IsNull() {
			return fmt.Errorf("grid: wrap cannot be null")
		}
		if err := render.Attributes(props.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "row", props.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, stateKey, err := identity(ctx, scope, props.ID, props.Ref, props.Key)
		if err != nil {
			return err
		}
		current, err := config.Current(ctx)
		if err != nil {
			return err
		}
		if err = validateBreakpoints(current.Token); err != nil {
			return err
		}
		var wrap *bool
		if value, ok := props.Wrap.Get(); ok {
			wrap = &value
		}
		row, err := gridcontext.Row(id, wrap, props.Gutter)
		if err != nil {
			return err
		}

		align, err := alignment(props.Align, schema.Source().Align)
		if err != nil {
			return err
		}
		justify, err := alignment(props.Justify, schema.Source().Justify)
		if err != nil {
			return err
		}
		base := templ.Classes(prefix, templ.KV(prefix+"-no-wrap", row.Wrap != nil && !*row.Wrap), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), props.Class, props.RootClass).String()
		listeners, err := control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		desc := emptyConfig("row", base, settings.PrefixCls)
		desc.Row, desc.Events = row, listeners
		desc.Semantics = rowStates(row, align, justify, styleCopy(props.Style), prefix)
		desc.Rules = rowRules(prefix, base, desc.Semantics)
		desc.Queries = queries(current.Token)
		next, slots := render.Children(ctx, children)
		next = gridcontext.With(next, row)
		attrs := maps.Clone(props.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		for name, value := range managedAttrs {
			attrs[name] = value
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, current.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		return finish(next, w, scope, id, stateKey, prefix, settings.CSSVar.Key, hash, attrs, desc, render.Group(slots...))
	})
}
func Col(props ColProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, rootAttrs := gridcontext.ConsumeRootAttributes(ctx)
		managedAttrs, rootErr := render.NativeAttributes(rootAttrs)
		if rootErr != nil {
			return rootErr
		}

		if err := render.Attributes(props.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "col", props.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, stateKey, err := identity(ctx, scope, props.ID, props.Ref, props.Key)
		if err != nil {
			return err
		}
		classes := []string{prefix}
		for _, field := range []struct {
			name string
			v    any
		}{{"", props.Span}, {"order-", props.Order}, {"offset-", props.Offset}, {"push-", props.Push}, {"pull-", props.Pull}} {
			s, present, truthy, err := classScalar(field.v)
			if err != nil {
				return err
			}
			if present && (field.name == "" || truthy) {
				classes = append(classes, prefix+"-"+field.name+s)
			}
		}
		classes = append(classes, props.Class, props.RootClass)
		variables := map[string]string{}
		responsive := []any{props.XS, props.SM, props.MD, props.LG, props.XL, props.XXL, props.XXXL}
		for i, point := range gridcontext.Points() {
			size, err := columnSize(responsive[i])
			if err != nil {
				return err
			}
			for _, field := range []struct {
				name string
				v    any
			}{{"", size.Span}, {"order-", size.Order}, {"offset-", size.Offset}, {"push-", size.Push}, {"pull-", size.Pull}} {
				s, present, _, err := classScalar(field.v)
				if err != nil {
					return err
				}
				if present && (field.name == "" || s != "") {
					classes = append(classes, prefix+"-"+point+"-"+field.name+s)
				}
			}
			flex, present, err := parseFlex(size.Flex)
			if err != nil {
				return err
			}
			if present {
				classes = append(classes, prefix+"-"+point+"-flex")
				variables[point] = flex
			}
		}
		if settings.Direction == config.RTL {
			classes = append(classes, prefix+"-rtl")
		}
		base := strings.TrimSpace(strings.Join(classes, " "))
		desc := emptyConfig("col", base, settings.PrefixCls)
		desc.Row = gridcontext.Current(ctx)
		flex, hasFlex, err := parseFlex(props.Flex)
		if err != nil {
			return err
		}
		desc.Semantics = colStates(desc.Row, flex, hasFlex, styleCopy(props.Style))
		desc.Rules = columnRules(prefix, settings.PrefixCls, base)
		desc.Variables = variables
		current, err := config.Current(ctx)
		if err != nil {
			return err
		}
		profile, err := mediaProfile(current.Token)
		if err != nil {
			return err
		}
		raw, err := json.Marshal(profile)
		if err != nil {
			return err
		}
		// Native CSS-variable styles capture the first numeric media profile for
		// this structural prefix, independently of changing token variable values.
		raw = scope.StyleProfile("grid-col\x00"+prefix+"\x00"+settings.PrefixCls, raw)
		if err = json.Unmarshal(raw, &desc.Media); err != nil {
			return err
		}
		desc.Events, err = control.DOMEvents(ctx, props.Events)
		if err != nil {
			return err
		}
		next, slots := render.Children(ctx, children)
		attrs := maps.Clone(props.Attrs)
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		for name, value := range managedAttrs {
			attrs[name] = value
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, current.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		return finish(next, w, scope, id, stateKey, prefix, settings.CSSVar.Key, hash, attrs, desc, render.Group(slots...))
	})
}
func Observe(props ObserveProps) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, stateKey, err := identity(ctx, scope, props.ID, props.Ref, props.Key)
		if err != nil {
			return err
		}
		current, err := config.Current(ctx)
		if err != nil {
			return err
		}
		if err = validateBreakpoints(current.Token); err != nil {
			return err
		}
		desc := emptyConfig("observer", "", settings.PrefixCls)
		desc.Queries = queries(current.Token)
		if props.Bind.IsSet() {
			raw, initial, err := props.Bind.Source(ctx)
			if err != nil {
				return err
			}
			for point := range initial {
				if !slices.Contains(gridcontext.Points(), string(point)) {
					return fmt.Errorf("grid: unknown initial screen %q", point)
				}
			}
			source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if err != nil {
				return err
			}
			desc.Binding = &source
		}
		desc.OnChange, err = control.Event(ctx, props.OnChange)
		if err != nil {
			return err
		}
		if desc.OnChange != nil && desc.OnChange.Kind == "validation" {
			return fmt.Errorf("grid: observer cannot call validation endpoint")
		}
		return finish(templ.ClearChildren(ctx), w, scope, id, stateKey, settings.PrefixCls+"-grid-observer", settings.CSSVar.Key, "", nil, desc, nil)
	})
}
func emptyConfig(kind, base, root string) protocol.GridConfig {
	return protocol.GridConfig{Kind: kind, BaseClass: base, RootPrefix: root, Semantics: []protocol.SemanticState{}, Rules: []protocol.GridRule{}, Variables: map[string]string{}, Media: map[string]float64{}, Events: []protocol.DOMListener{}, Queries: map[string]string{}}
}
func identity(ctx context.Context, scope *render.Scope, id string, ref Ref, keyValue key.Value) (string, string, error) {
	if ref.id != "" {
		if id != "" && id != ref.id {
			return "", "", fmt.Errorf("grid: ID and Ref disagree")
		}
		id = ref.id
	}
	stateKey := render.StateKey(id, keyValue)
	id, err := scope.InstanceID(ctx, id, "grid", keyValue)
	return id, stateKey, err
}
func finish(ctx context.Context, w io.Writer, scope *render.Scope, id, stateKey, prefix, cssVar, hash string, attrs templ.Attributes, c protocol.GridConfig, children templ.Component) error {
	if err := gridcontext.Validate(c.Row); err != nil {
		return err
	}
	if err := semanticstyles.Validate(c.Semantics, "root"); err != nil {
		return err
	}
	css, err := semanticstyles.CSS(id, c.Semantics)
	if err != nil {
		return err
	}
	if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
		return err
	}
	if c.Kind != "observer" {
		column, err := columnCSS(id, prefix, c)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id)+"-layout", id+":layout", column); err != nil {
			return err
		}
	}
	raw, err := protocol.Marshal("GridConfig", c)
	if err != nil {
		return err
	}
	themeID, err := render.ThemeID(ctx)
	if err != nil {
		return err
	}
	state := "static"
	classes := c.BaseClass
	if c.Row != nil {
		state = c.Row.Point
	}
	if c.Kind == "row" {
		for _, s := range c.Semantics {
			if s.Key == state {
				classes = strings.TrimSpace(classes + " " + s.ClassNames["root"])
				break
			}
		}
	}
	if hash != "" {
		classes = strings.TrimSpace(classes + " " + hash)
	}
	scope.Require("grid")
	return template(view{ID: id, Prefix: prefix, Theme: themeID, CSSVar: cssVar, Class: classes, State: state, StateKey: stateKey, Kind: c.Kind, Config: string(raw), Attrs: attrs, Children: children}).Render(ctx, w)
}
func alignment(value any, allowed []string) (map[string]string, error) {
	result := map[string]string{}
	if value == nil {
		return result, nil
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.String {
		result["scalar"] = v.String()
	} else if v.Kind() == reflect.Map && v.Type().Key().Kind() == reflect.String {
		for _, key := range v.MapKeys() {
			point := key.String()
			if !slices.Contains(gridcontext.Points(), point) {
				return nil, fmt.Errorf("grid: unknown alignment point")
			}
			raw := v.MapIndex(key)
			for raw.Kind() == reflect.Interface {
				raw = raw.Elem()
			}
			if raw.Kind() != reflect.String {
				return nil, fmt.Errorf("grid: alignment value needs string")
			}
			result[point] = raw.String()
		}
	} else {
		return nil, fmt.Errorf("grid: alignment requires string or responsive map")
	}
	for _, s := range result {
		if s != "" && !slices.Contains(allowed, s) {
			return nil, fmt.Errorf("grid: invalid alignment %q", s)
		}
	}
	return result, nil
}
func classScalar(value any) (string, bool, bool, error) {
	if value == nil {
		return "", false, false, nil
	}
	s, present, err := semanticstyles.Scalar(value, "")
	if err != nil {
		return "", false, false, err
	}
	truthy := s != ""
	if reflect.ValueOf(value).Kind() != reflect.String {
		truthy = s != "0"
	}
	return s, present, truthy, nil
}
func columnSize(value any) (ColSize, error) {
	if value == nil {
		return ColSize{}, nil
	}
	switch s := value.(type) {
	case ColSize:
		return s, nil
	case *ColSize:
		if s == nil {
			return ColSize{}, nil
		}
		return *s, nil
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.String {
		return ColSize{}, nil
	} // Native responsive primitive strings are ignored.
	if _, _, err := semanticstyles.Scalar(value, ""); err != nil {
		return ColSize{}, fmt.Errorf("grid: responsive size requires number or ColSize")
	}
	return ColSize{Span: value}, nil
}
func validateBreakpoints(token map[string]any) error { return gridcontext.ValidateBreakpoints(token) }

func numberToken(token map[string]any, name string) (float64, error) {
	gap, err := gridcontext.Gap(token[name])
	if err != nil || gap.Number == nil {
		return 0, fmt.Errorf("grid: invalid numeric token %s", name)
	}
	return *gap.Number, nil
}
