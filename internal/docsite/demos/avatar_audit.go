package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

//go:embed avatar-audit.json
var avatarAuditJSON []byte

func avatarAuditProps(m map[string]json.RawMessage, id string) avatar.Props {
	p := avatar.Props{ID: id, Class: tooltipGet[string](m, "className"), RootClass: tooltipGet[string](m, "rootClassName"), PrefixCls: tooltipGet[string](m, "prefixCls"), Shape: avatar.Shape(tooltipGet[string](m, "shape")), Gap: tooltipOpt[float64](m, "gap"), Src: avatarAuditNode(m["src"], id+"-src"), Icon: avatarAuditNode(m["icon"], id+"-icon"), SrcSet: tooltipOpt[string](m, "srcSet"), Alt: tooltipOpt[string](m, "alt"), CrossOrigin: tooltipOpt[string](m, "crossOrigin"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), Attrs: templ.Attributes{}}
	if raw := m["size"]; len(raw) > 0 {
		json.Unmarshal(raw, &p.Size)
	}
	for _, k := range []string{"aria-label", "data-purpose", "role", "title", "tabIndex"} {
		if raw := m[k]; len(raw) > 0 {
			var v any
			json.Unmarshal(raw, &v)
			name := k
			if name == "tabIndex" {
				name = "tabindex"
			}
			p.Attrs[name] = v
		}
	}
	if raw := m["draggable"]; len(raw) > 0 {
		var v any
		json.Unmarshal(raw, &v)
		if b, ok := v.(bool); ok {
			p.Draggable = option.Some(b)
		} else if s, ok := v.(string); ok {
			p.Draggable = option.Some(s == "true")
		}
	}
	return p
}
func avatarAuditNode(raw json.RawMessage, id string) content.Node {
	seq := 0
	return avatarAuditNodeAt(raw, id, &seq)
}
func avatarAuditNodeAt(raw json.RawMessage, id string, seq *int) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	var v any
	if e := json.Unmarshal(raw, &v); e != nil {
		panic(e)
	}
	switch x := v.(type) {
	case nil:
		return content.Null()
	case bool:
		return content.Bool(x)
	case string:
		return content.Text(x)
	case float64:
		return content.Number(x)
	case []any:
		nodes := []templ.Component{}
		for i, n := range x {
			b, _ := json.Marshal(n)
			nodes = append(nodes, slotContentForAudit(avatarAuditNodeAt(b, fmt.Sprintf("%s-%d", id, i), seq)))
		}
		return content.View(antgo.Group(nodes...))
	case map[string]any:
		if _, ok := x["$undefined"]; ok {
			return content.Node{}
		}
		kind, _ := x["node"].(string)
		m := map[string]json.RawMessage{}
		b, _ := json.Marshal(x)
		json.Unmarshal(b, &m)
		switch kind {
		case "empty-component":
			return content.View(templ.NopComponent)
		case "fragment":
			if len(m["children"]) == 0 {
				return content.View(templ.NopComponent)
			}
			return avatarAuditNodeAt(m["children"], id, seq)
		case "avatar":
			props := tooltipGet[map[string]json.RawMessage](m, "props")
			id = fmt.Sprintf("native-avatar-item-%d", *seq)
			*seq++
			p := avatarAuditProps(props, id)
			p.Body = avatarAuditNodeAt(m["children"], id+"-body", seq)
			return content.View(avatar.New(p))
		case "group":
			props := tooltipGet[map[string]json.RawMessage](m, "props")
			return content.View(avatarAuditGroupAt(props, m["children"], id+"-group", seq))
		case "svg":
			// The independent native factory uses this same finite, self-owned glyph.
			return content.View(avatarAuditSVG(m))
		case "input":
			id := tooltipGet[string](m, "id")
			if id == "" {
				id = "native-avatar-content-input"
			}
			return content.View(tooltipAuditVoid(templ.Attributes{"id": id, "value": tooltipGet[string](m, "value"), "aria-label": "Avatar content"}))
		case "span":
			attrs := templ.Attributes{}
			for k, v := range tooltipGet[map[string]any](m, "attrs") {
				attrs[k] = v
			}
			if name := tooltipGet[string](m, "className"); name != "" {
				attrs["class"] = name
			}
			if value := tooltipGet[string](m, "id"); value != "" {
				attrs["id"] = value
			}
			return content.View(tooltipAuditStyled(id+"-style", spinStyle(tooltipGet[map[string]any](m, "style")), element.HTML("span"), attrs, antgo.Text(tooltipGet[string](m, "text"))))
		}
	}
	panic("avatar audit: unsupported finite node")
}
func avatarAuditGroup(m map[string]json.RawMessage, raw json.RawMessage, id string) templ.Component {
	seq := 0
	return avatarAuditGroupAt(m, raw, id, &seq)
}
func avatarAuditGroupAt(m map[string]json.RawMessage, raw json.RawMessage, id string, seq *int) templ.Component {
	p := avatar.GroupProps{ID: id, Class: tooltipGet[string](m, "className"), RootClass: tooltipGet[string](m, "rootClassName"), PrefixCls: tooltipGet[string](m, "prefixCls"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), Shape: avatar.Shape(tooltipGet[string](m, "shape")), MaxCount: tooltipOpt[float64](m, "maxCount"), MaxPopoverTrigger: tooltipOpt[string](m, "maxPopoverTrigger"), MaxPopoverPlacement: tooltipOpt[popover.Placement](m, "maxPopoverPlacement")}
	if len(m["size"]) > 0 {
		json.Unmarshal(m["size"], &p.Size)
	}
	if len(m["maxStyle"]) > 0 {
		p.MaxStyle = spinStyle(tooltipGet[map[string]any](m, "maxStyle"))
	}
	if len(m["max"]) > 0 {
		max := tooltipGet[map[string]json.RawMessage](m, "max")
		p.Max = &avatar.Max{Count: tooltipOpt[float64](max, "count")}
		if len(max["style"]) > 0 {
			p.Max.Style = spinStyle(tooltipGet[map[string]any](max, "style"))
		}
		if len(max["popover"]) > 0 {
			m := tooltipGet[map[string]json.RawMessage](max, "popover")
			q := &popover.Props{ID: "native-avatar-owner", ContentID: tooltipGet[string](m, "id"), Open: tooltipOpt[bool](m, "open"), DefaultOpen: tooltipOpt[bool](m, "defaultOpen"), DestroyOnHidden: tooltipOpt[bool](m, "destroyOnHidden"), Title: avatarAuditNode(m["title"], "native-avatar-title"), Content: avatarAuditNode(m["content"], "native-avatar-content"), Placement: popover.Placement(tooltipGet[string](m, "placement")), Trigger: popoverAuditTriggers(m), RootClass: tooltipGet[string](m, "rootClassName"), ClassNames: tooltipGet[semantic.ClassNames](m, "classNames"), Styles: tooltipSem(m).Styles}
			p.Max.Popover = q
		}
	}
	nodes := []templ.Component{}
	var add func(json.RawMessage, string)
	add = func(raw json.RawMessage, itemID string) {
		var a []json.RawMessage
		if len(raw) > 0 && raw[0] == '[' {
			json.Unmarshal(raw, &a)
			for i, n := range a {
				add(n, fmt.Sprintf("native-avatar-item-%d", i))
			}
			return
		}
		var node map[string]json.RawMessage
		if len(raw) > 0 && raw[0] == '{' {
			json.Unmarshal(raw, &node)
			if tooltipGet[string](node, "node") == "fragment" {
				add(node["children"], itemID)
				return
			}
		}
		n := avatarAuditNodeAt(raw, itemID, seq)
		nodes = append(nodes, avatar.Value(n))
	}
	add(raw, id+"-child")
	return avatar.Group(p, nodes...)
}
func avatarAuditProvider(m map[string]json.RawMessage) config.Props {
	p := popoverAuditProvider(m)
	p.ComponentSize = config.Size(tooltipGet[string](m, "componentSize"))
	if raw := m["avatar"]; len(raw) > 0 {
		d := tooltipGet[map[string]json.RawMessage](m, "avatar")
		p.Avatar = &config.AvatarConfig{Class: tooltipGet[string](d, "className"), Style: spinStyle(tooltipGet[map[string]any](d, "style"))}
	}
	return p
}
func AvatarAuditComponent(raw []byte) (templ.Component, error) {
	var in struct {
		Kind                           string
		Props, Provider, LocalProvider map[string]json.RawMessage
		Children                       json.RawMessage
		Theme, Direction               string
		ThemeConfig                    json.RawMessage
		ErrorReturn                    json.RawMessage
	}
	if e := json.Unmarshal(raw, &in); e != nil {
		return nil, e
	}
	var node templ.Component
	if in.Kind == "group" {
		node = avatarAuditGroup(in.Props, in.Children, "native-avatar-root")
	} else {
		p := avatarAuditProps(in.Props, "native-avatar-root")
		p.Body = avatarAuditNode(in.Children, "native-avatar-body")
		if string(in.ErrorReturn) == `"false"` {
			p.PreserveImageOnError = true
		}
		node = avatar.New(p)
	}
	if in.LocalProvider != nil {
		node = config.Provider(avatarAuditProvider(in.LocalProvider), node)
	}
	provider := avatarAuditProvider(in.Provider)
	provider.Direction = config.Direction(in.Direction)
	provider.Theme = progressAuditTheme(in.ThemeConfig, in.Theme)
	provider.Theme.CSSVar = &theme.CSSVar{Key: "native-avatar-scope"}
	provider.Theme.Hashed = option.Some(false)
	node = tooltipAuditStyled("avatar-anchor-style", semantic.Style{"position": "absolute", "left": "280px", "top": "200px"}, element.HTML("div"), templ.Attributes{"id": "native-avatar-anchor"}, node)
	host := semantic.Style{"position": "relative", "margin": "8px", "width": "600px", "height": "480px", "max-width": "none", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1, 2, 3)"}
	return config.Provider(provider, tooltipAuditStyled("avatar-host-style", host, element.HTML("div"), templ.Attributes{"id": "native-avatar-host"}, node)), nil
}
func AvatarNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var f struct {
			Cases []struct {
				ID    string
				Input json.RawMessage
			}
		}
		if e := json.Unmarshal(avatarAuditJSON, &f); e != nil {
			return e
		}
		for _, c := range f.Cases {
			if c.ID == id {
				n, e := AvatarAuditComponent(c.Input)
				if e != nil {
					return e
				}
				return n.Render(ctx, w)
			}
		}
		return fmt.Errorf("unknown avatar audit %q", id)
	})
}
