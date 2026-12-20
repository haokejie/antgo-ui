package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strconv"
)

// Input descriptors only. Independent native expectations stay in conformance fixtures.
//
//go:embed result-audit.json
var resultAuditData []byte
var resultAuditCases = func() map[string]struct {
	Theme string
	Input json.RawMessage
} {
	var v map[string]struct {
		Theme string
		Input json.RawMessage
	}
	if err := json.Unmarshal(resultAuditData, &v); err != nil {
		panic(err)
	}
	return v
}()

func resultAuditNode(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	if raw[0] != '{' {
		return auditContent(raw)
	}
	var v struct {
		Node, Status string
		Props        map[string]json.RawMessage
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		panic(err)
	}
	switch v.Node {
	case "empty-fragment", "null-component":
		return content.View(templ.NopComponent)
	case "svg":
		return content.View(resultAuditGlyph())
	case "button", "buttons":
		button := func(label, id string) templ.Component {
			return element.HTML("button")(templ.Attributes{"type": "button", "data-native-action": id}, antgo.Text(label))
		}
		if v.Node == "button" {
			return content.View(button("Action", "true"))
		}
		return content.View(renderAuditGroup(button("First", "first"), button("Second", "second")))
	case "result":
		return content.View(result.New(resultAuditProps(v.Props, "")))
	case "presented-image":
		switch v.Status {
		case "403":
			return content.View(result.PresentedImage403())
		case "404":
			return content.View(result.PresentedImage404())
		case "500":
			return content.View(result.PresentedImage500())
		}
	}
	panic("result audit: unknown content descriptor " + v.Node)
}
func renderAuditGroup(nodes ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		for _, n := range nodes {
			if err := n.Render(ctx, w); err != nil {
				return err
			}
		}
		return nil
	})
}
func resultAuditProps(m map[string]json.RawMessage, id string) result.Props {
	status := auditString(m["status"])
	if len(m["status"]) > 0 && m["status"][0] != '"' {
		var n int
		if err := json.Unmarshal(m["status"], &n); err == nil {
			status = strconv.Itoa(n)
		}
	}
	p := result.Props{ID: id, Status: result.Status(status), PrefixCls: auditString(m["prefixCls"]), Class: auditString(m["className"]), RootClass: auditString(m["rootClassName"]), Title: resultAuditNode(m["title"]), SubTitle: resultAuditNode(m["subTitle"]), Icon: resultAuditNode(m["icon"]), Extra: resultAuditNode(m["extra"]), Body: resultAuditNode(m["children"]), ClassNames: auditClasses(m["classNames"]), Styles: auditStyles(m["styles"]), Style: auditStyle(m["style"]), Attrs: templ.Attributes{}}
	for k, v := range m {
		if k == "role" || len(k) > 5 && k[:5] == "aria-" || len(k) > 5 && k[:5] == "data-" {
			p.Attrs[k] = auditString(v)
		}
	}
	return p
}
func resultAuditProvider(m map[string]json.RawMessage, id string) config.Props {
	p := config.Props{ID: id, Direction: config.Direction(auditString(m["direction"]))}
	if raw, ok := m["result"]; ok {
		var v map[string]json.RawMessage
		if err := json.Unmarshal(raw, &v); err != nil {
			panic(err)
		}
		p.Result = &semantic.Config{Class: auditString(v["className"]), Style: auditStyle(v["style"]), ClassNames: auditClasses(v["classNames"]), Styles: auditStyles(v["styles"])}
	}
	return p
}
func ResultAuditInput(raw json.RawMessage, algorithm string) (templ.Component, error) {
	var c struct {
		Props, Provider, InnerProvider map[string]json.RawMessage
		Theme                          struct {
			Components map[string]theme.Token
			Token      theme.Token
		}
	}
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, err
	}
	node := result.New(resultAuditProps(c.Props, "result-audit-root"))
	if c.InnerProvider != nil {
		node = config.Provider(resultAuditProvider(c.InnerProvider, "result-audit-inner"), node)
	}
	if c.Provider != nil {
		node = config.Provider(resultAuditProvider(c.Provider, "result-audit-provider"), node)
	}
	alg := theme.DefaultAlgorithm
	switch algorithm {
	case "default", "":
	case "dark":
		alg = theme.DarkAlgorithm
	case "compact":
		alg = theme.CompactAlgorithm
	default:
		return nil, fmt.Errorf("result audit: invalid algorithm")
	}
	components := map[string]theme.Component{}
	for k, v := range c.Theme.Components {
		components[k] = theme.Component{Token: v}
	}
	return config.Provider(config.Props{ID: "result-audit-theme", Locale: locale.EnUS(), Theme: &theme.Config{Algorithm: []theme.Algorithm{alg}, Token: c.Theme.Token, Components: components, CSSVar: &theme.CSSVar{Key: "native-result"}}}, node), nil
}
func ResultNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		c, ok := resultAuditCases[id]
		if !ok {
			return fmt.Errorf("result audit: unknown case %s", id)
		}
		node, err := ResultAuditInput(c.Input, c.Theme)
		if err != nil {
			return err
		}
		return element.HTML("div")(templ.Attributes{"class": "demo-result-audit-scroll"}, element.HTML("div")(templ.Attributes{"class": "demo-result-audit-host", "data-antgo-reset": "false"}, node)).Render(ctx, w)
	})
}
