package space

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/layoutfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/spacestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"strings"
)

type CompactProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Size                            config.Size
	Orientation                     Orientation
	Vertical                        option.Value[bool]
	Direction                       Orientation
	Block                           bool
	Style                           semantic.Style
}

func Compact(props CompactProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, family := layoutfamily.Consume(ctx)
		if err := layoutfamily.Validate(family); err != nil {
			return err
		}
		ctx, searchRoot := compact.ConsumeSearchRoot(ctx)
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		p := props
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		if family != nil {
			p.Attrs = maps.Clone(p.Attrs)
			if p.Attrs == nil {
				p.Attrs = templ.Attributes{}
			}
			maps.Copy(p.Attrs, family.Attributes)
		}
		if searchRoot != nil {
			p.Attrs = maps.Clone(p.Attrs)
			if p.Attrs == nil {
				p.Attrs = templ.Attributes{}
			}
			for name, value := range searchRoot.Attributes() {
				p.Attrs[name] = value
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "space-compact", p.PrefixCls)
		if err != nil {
			return err
		}
		direction, err := orientation(p.Orientation, p.Vertical, p.Direction)
		if err != nil {
			return err
		}
		size := p.Size
		if size == "" {
			size = settings.ComponentSize
		}
		state := &protocol.CompactContext{Size: string(size), Orientation: string(direction), First: true, Last: true}
		if err = compact.Validate(state); err != nil {
			return err
		}
		if parent := compact.Current(ctx); parent != nil {
			state.First = parent.First
			state.Last = parent.Last
		}
		// An unmarked templ slot is one opaque element; all declarations stay lazy.
		nodes, err := collect(compact.With(ctx, state), children, slot, true)
		if err != nil {
			return err
		}
		selectedNodes := []layoutNode{}
		for _, node := range nodes {
			if node.compactPresent() {
				selectedNodes = append(selectedNodes, node)
			}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("space")
		warnings := []protocol.DevWarning{}
		if p.Direction != "" {
			warnings = devwarning.Add(ctx, "Space.Compact", "deprecated", "`direction` is deprecated. Please use `orientation` instead.", settings.Warning == nil || settings.Warning.Strict.Or(true))
		}
		if len(selectedNodes) == 0 {
			return nil
		}
		id, err := identity(ctx, p.ID, p.Ref, p.Key)
		if err != nil {
			return err
		}
		sem := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: semanticstyles.EncodeStyles(semantic.Styles{"root": semanticstyles.MergeStyle(p.Style)})}
		if family != nil {
			layers := append([]protocol.SemanticStyle{semanticstyles.OrderedStyle("root", p.Style)}, family.OrderedStyles...)
			sem.Styles = []protocol.SemanticStyle{semanticstyles.MergeOrderedStyles("root", layers...)}
		}
		encoded, err := descriptor(ctx, id, "compact", p.Events, sem, warnings)
		if err != nil {
			return err
		}
		body := []templ.Component{}
		for index, node := range selectedNodes {
			node := node
			current := *state
			current.First = index == 0 && state.First
			current.Last = index == len(selectedNodes)-1 && state.Last
			body = append(body, templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				itemContext := node.ctx
				if compact.Current(node.ctx) != nil {
					itemContext = compact.With(itemContext, &current)
				}
				return node.render(itemContext, w)
			}))
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		classes := templ.Classes(prefix, p.Class, p.RootClass, templ.KV(prefix+"-block", p.Block), templ.KV(prefix+"-vertical", direction == Vertical), templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		if searchRoot != nil {
			p.Attrs["data-antgo-search-fixed-class"] = classes
			classes = strings.TrimSpace(classes + " " + searchRoot.Class)
		}
		hash, err := spacestyles.Sheet.Prepare(ctx, prefix)
		if err != nil {
			return err
		}
		return template(view{Hash: hash, ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: encoded, Direction: string(settings.Direction), Classes: classes, Kind: "compact", Semantics: sem, Content: render.Group(body...), Attrs: p.Attrs, Orientation: direction, Block: p.Block}).Render(ctx, w)
	})
}
func boolText(value bool) string { return fmt.Sprint(value) }
