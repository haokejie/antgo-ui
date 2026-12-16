package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"maps"
)

//go:embed badge-audit.json
var badgeAuditJSON []byte

type badgeSlot struct {
	Kind  string
	Value any
	Style map[string]any
	Text  *string
}
type badgeAuditProps struct {
	Count, Text                                                                         badgeSlot
	Size, Status, Placement, PrefixCls, ScrollNumberPrefixCls, ClassName, RootClassName string
	Color                                                                               *string
	Dot, ShowZero                                                                       *bool
	OverflowCount                                                                       *float64
	Title                                                                               json.RawMessage
	Offset                                                                              []any
	Style                                                                               map[string]any
	Styles                                                                              map[string]map[string]any
	ClassNames                                                                          map[string]string
	SemanticFn                                                                          bool
	Role                                                                                string
	AriaLabel                                                                           string `json:"aria-label"`
	AriaLive                                                                            string `json:"aria-live"`
}
type badgeAuditInput struct {
	ID, Kind, Direction, AntPrefix string
	Props                          badgeAuditProps
	Children                       badgeSlot
	Providers                      []map[string]badgeAuditProps
	Theme                          json.RawMessage
}

func badgeNode(s badgeSlot) content.Node {
	switch s.Kind {
	case "", "undefined":
		return content.Node{}
	case "null":
		return content.Null()
	case "bool":
		return content.Bool(s.Value.(bool))
	case "number":
		return content.Number(s.Value.(float64))
	case "text":
		return content.Text(s.Value.(string))
	case "fragment":
		return content.View(templ.NopComponent)
	case "custom":
		return content.View(badgeCustom(s)(templ.Attributes{}, nil))
	case "box":
		return content.View(element.HTML("span")(templ.Attributes{"data-native-box": "child", "data-antgo-reset": "false"}, antgo.Text("child")))
	}
	panic("badge audit: unsupported slot")
}
func badgeCustom(s badgeSlot) element.Renderer {
	return func(attrs templ.Attributes, _ templ.Component) templ.Component {
		attrs = maps.Clone(attrs)
		attrs["class"] = classesAudit("original-custom", fmt.Sprint(attrs["class"]))
		attrs["title"] = "original custom"
		attrs["data-native-custom"] = "count"
		text := "custom"
		if s.Text != nil {
			text = *s.Text
		}
		return element.HTML("em")(attrs, antgo.Text(text))
	}
}
func classesAudit(a, b string) string {
	if b == "<nil>" {
		return a
	}
	return a + " " + b
}
func badgeNativeSemantic(p badgeAuditProps) semantic.Slots {
	classes := semantic.ClassNames(p.ClassNames)
	styles := spinStyles(p.Styles)
	if p.SemanticFn {
		if p.ClassNames == nil {
			classes = semantic.ClassNames{"root": "fn-root", "indicator": "fn-indicator"}
		}
		if p.Styles == nil {
			styles = semantic.Styles{"indicator": {"font-weight": "700"}}
		}
	}
	return semantic.Slots{ClassNames: classes, Styles: styles}
}
func BadgeAuditComponent(raw []byte) (templ.Component, error) {
	var in badgeAuditInput
	if err := json.Unmarshal(raw, &in); err != nil {
		return nil, err
	}
	p := in.Props
	s := badgeNativeSemantic(p)
	var node templ.Component
	if in.Kind == "ribbon" {
		rp := badge.RibbonProps{ID: "native-badge-root", Text: badgeNode(p.Text), Body: badgeNode(in.Children), Placement: badge.Placement(p.Placement), PrefixCls: p.PrefixCls, Class: p.ClassName, RootClass: p.RootClassName, Style: spinStyle(p.Style), ClassNames: s.ClassNames, Styles: s.Styles}
		if p.Color != nil {
			rp.Color = option.Some(*p.Color)
		}
		node = badge.Ribbon(rp)
	} else {
		bp := badge.Props{ID: "native-badge-root", Count: badgeNode(p.Count), Text: badgeNode(p.Text), Body: badgeNode(in.Children), Size: badge.Size(p.Size), PrefixCls: p.PrefixCls, ScrollNumberPrefixCls: p.ScrollNumberPrefixCls, Class: p.ClassName, RootClass: p.RootClassName, Style: spinStyle(p.Style), ClassNames: s.ClassNames, Styles: s.Styles, Attrs: templ.Attributes{}}
		if p.Count.Kind == "custom" {
			bp.Count = content.Node{}
			bp.RenderCount = badgeCustom(p.Count)
			bp.CountStyle = semanticstylesAudit(p.Count.Style)
		}
		if p.Dot != nil {
			bp.Dot = option.Some(*p.Dot)
		}
		if p.ShowZero != nil {
			bp.ShowZero = option.Some(*p.ShowZero)
		}
		if p.OverflowCount != nil {
			bp.OverflowCount = option.Some(*p.OverflowCount)
		}
		if p.Status != "" {
			bp.Status = option.Some(badge.Status(p.Status))
		}
		if p.Color != nil {
			bp.Color = option.Some(*p.Color)
		}
		if len(p.Offset) == 2 {
			bp.Offset = &badge.Offset{X: p.Offset[0], Y: p.Offset[1]}
		}
		if len(p.Title) > 0 {
			var v any
			if err := json.Unmarshal(p.Title, &v); err != nil {
				return nil, err
			}
			switch x := v.(type) {
			case nil:
				bp.Title = content.Null()
			case bool:
				bp.Title = content.Bool(x)
			case string:
				bp.Title = content.Text(x)
			}
		}
		for k, v := range map[string]string{"role": p.Role, "aria-label": p.AriaLabel, "aria-live": p.AriaLive} {
			if v != "" {
				bp.Attrs[k] = v
			}
		}
		node = badge.New(bp)
	}
	for i := len(in.Providers) - 1; i >= 0; i-- {
		provider := in.Providers[i]
		cp := config.Props{}
		if v, ok := provider["badge"]; ok {
			slots := badgeNativeSemantic(v)
			cp.Badge = &semantic.Config{Class: v.ClassName, Style: spinStyle(v.Style), ClassNames: slots.ClassNames, Styles: slots.Styles}
		}
		if v, ok := provider["ribbon"]; ok {
			slots := badgeNativeSemantic(v)
			cp.Ribbon = &semantic.Config{Class: v.ClassName, Style: spinStyle(v.Style), ClassNames: slots.ClassNames, Styles: slots.Styles}
		}
		node = config.Provider(cp, node)
	}
	var ts theme.Config
	if len(in.Theme) > 0 {
		var spec map[string]any
		if err := json.Unmarshal(in.Theme, &spec); err != nil {
			return nil, err
		}
		if spec["token"] == nil {
			spec["token"] = map[string]any{}
		}
		if spec["components"] == nil {
			spec["components"] = map[string]any{}
		}
		raw, e := json.Marshal(spec)
		if e != nil {
			return nil, e
		}
		if err := json.Unmarshal(raw, &ts); err != nil {
			return nil, err
		}
	}
	ts.CSSVar = &theme.CSSVar{Key: "native-badge"}
	node = config.Provider(config.Props{Theme: &ts, Direction: config.Direction(in.Direction), PrefixCls: in.AntPrefix}, node)
	return element.HTML("div")(templ.Attributes{"id": "native-host"}, node), nil
}
func semanticstylesAudit(extra map[string]any) semantic.Style {
	style := semantic.Style{"display": "inline-block", "width": "18px", "height": "18px", "color": "rgb(255, 0, 0)"}
	for k, v := range spinStyle(extra) {
		style[k] = v
	}
	return style
}
func BadgeNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var inputs map[string]json.RawMessage
		if err := json.Unmarshal(badgeAuditJSON, &inputs); err != nil {
			return err
		}
		raw, ok := inputs[id]
		if !ok {
			return fmt.Errorf("badge audit: unknown case %s", id)
		}
		node, err := BadgeAuditComponent(raw)
		if err != nil {
			return err
		}
		return node.Render(ctx, w)
	})
}
