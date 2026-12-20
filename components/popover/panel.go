package popover

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/popoverstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
	"strings"
)

// PanelProps is the static debug surface corresponding to the pinned internal
// PurePanel. Use New for interactive Popovers.
type PanelProps struct {
	Props    Props
	Children content.Node
}

func Panel(props PanelProps) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(props.Props)
		placement := p.Placement
		if placement == "" {
			placement = Top
		}
		if !slices.Contains([]Placement{Top, Bottom, Left, Right, TopLeft, TopRight, BottomLeft, BottomRight, LeftTop, LeftBottom, RightTop, RightBottom}, placement) {
			return fmt.Errorf("popover: invalid panel placement")
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "popover", p.PrefixCls)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		id, e := scope.InstanceID(ctx, p.ID, "popover-panel", p.Key)
		if e != nil {
			return e
		}
		contentID := p.ContentID
		if contentID == "" {
			contentID = id + "-content"
		}
		if e = scope.ClaimID(contentID); e != nil {
			return e
		}
		normalized := clone(p)
		normalized.Placement = placement
		slots := semantic.Slots{}
		if p.ResolveSemantic != nil {
			slots = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: normalized}))
		}
		for _, s := range []semantic.Slots{{ClassNames: p.ClassNames, Styles: p.Styles}, slots} {
			if e = semanticstyles.ValidateSlots(s, parts...); e != nil {
				return e
			}
		}
		classNames := semanticstyles.MergeClasses(p.ClassNames, slots.ClassNames)
		// PurePanel does not apply semantic root/arrow or Provider component defaults.
		selected := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", p.Style), semanticstyles.OrderedStyle("container", p.Styles["container"], slots.Styles["container"], p.Style), semanticstyles.OrderedStyle("title", p.Styles["title"], slots.Styles["title"]), semanticstyles.OrderedStyle("content", p.Styles["content"], slots.Styles["content"])}}
		for _, part := range []string{"container", "title", "content"} {
			selected.ClassNames[part] = classNames[part]
		}
		css, e := semanticstyles.OwnedCSS(id, []protocol.SemanticState{selected})
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id), id, css); e != nil {
			return e
		}
		ant := strings.ReplaceAll(settings.PrefixCls, ".", "")
		if e = scope.RequireSharedStyle(popoverstyles.ID(prefix, ant), func() string { return popoverstyles.CSS(prefix, ant) }); e != nil {
			return e
		}
		title, body := p.Title, p.Content
		if p.RenderTitle != nil {
			title = p.RenderTitle()
		}
		if p.RenderContent != nil {
			body = p.RenderContent()
		}
		for _, n := range []content.Node{title, body, props.Children} {
			if e = n.Validate(); e != nil {
				return e
			}
		}
		wire, e := protocol.Marshal("PopoverPanelConfig", protocol.PopoverPanelConfig{Semantics: []protocol.SemanticState{selected}, AntPrefix: settings.PrefixCls})
		if e != nil {
			return e
		}
		scope.Require("popover")
		consumer, e := configuration.TokenConsumer(ctx, "Popover")
		if e != nil {
			return e
		}
		return panelTemplate(panelView{Consumer: consumer, ID: id, ContentID: contentID, Theme: themeID, Prefix: prefix, CSSVar: settings.CSSVar.Key, Class: p.Class, Placement: string(placement), Config: string(wire), Selected: selected, Title: title, Content: body, Children: props.Children, HasChildren: panelTruthy(props.Children)}).Render(ctx, w)
	})
}
func panelTruthy(n content.Node) bool {
	switch n.Kind() {
	case "", "null":
		return false
	case "bool":
		return n.BoolValue()
	case "text":
		return n.TextValue() != ""
	case "number":
		return n.NumberValue() != 0
	}
	return true
}

type panelView struct {
	Consumer                                                       bool
	ID, ContentID, Theme, Prefix, CSSVar, Class, Placement, Config string
	Selected                                                       protocol.SemanticState
	Title, Content, Children                                       content.Node
	HasChildren                                                    bool
}

func (v panelView) attrs(part string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": part, "data-antgo-semantic-part-owner": v.ID, "data-antgo-reset": "false"}
}

func panelOverlay(v panelView) templ.Component {
	if v.HasChildren {
		return slotContent(v.Children)
	}
	nodes := []templ.Component{}
	if v.Title.Renderable() {
		nodes = append(nodes, panelSlot(v, "title", v.Title))
	}
	if v.Content.Renderable() {
		nodes = append(nodes, panelSlot(v, "content", v.Content))
	}
	return render.Group(nodes...)
}
