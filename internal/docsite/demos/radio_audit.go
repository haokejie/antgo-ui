package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"strconv"
	"strings"
)

// Native input descriptors only. Expectations remain in conformance fixtures.
//
//go:embed radio-audit.json
var radioAuditData []byte
var radioAuditCases = func() map[string]struct {
	Theme string
	Input json.RawMessage
} {
	var v map[string]struct {
		Theme string
		Input json.RawMessage
	}
	if err := json.Unmarshal(radioAuditData, &v); err != nil {
		panic(err)
	}
	return v
}()

func radioAuditContent(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	if raw[0] == '{' {
		var p struct{ Node string }
		if err := json.Unmarshal(raw, &p); err != nil {
			panic(err)
		}
		if p.Node == "empty-fragment" || p.Node == "null-component" {
			return content.View(templ.NopComponent)
		}
		panic("radio audit: unknown content node " + p.Node)
	}
	return auditContent(raw)
}
func radioAuditValue(raw json.RawMessage) value.Value {
	if len(raw) == 0 {
		return value.Value{}
	}
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		panic(err)
	}
	kind := ""
	var wire []byte
	switch v.(type) {
	case nil:
		wire = []byte(`{"kind":"null"}`)
	case string:
		kind = "string"
	case bool:
		kind = "boolean"
	case float64:
		kind = "number"
	default:
		panic("radio audit: object identity is native-reference-only")
	}
	if kind == "number" {
		wire = []byte(`{"kind":"number","number":` + strconv.Quote(string(raw)) + `}`)
	} else if kind != "" {
		wire = []byte(`{"kind":` + strconv.Quote(kind) + `,"scalar":` + string(raw) + `}`)
	}
	var out value.Value
	if err := json.Unmarshal(wire, &out); err != nil {
		panic(err)
	}
	return out
}
func radioAuditAny(raw json.RawMessage) option.Value[any] {
	if len(raw) == 0 {
		return option.Value[any]{}
	}
	if string(raw) == "null" {
		return option.Null[any]()
	}
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		panic(err)
	}
	return option.Some(v)
}
func radioAuditString(raw json.RawMessage) option.Value[string] {
	if len(raw) == 0 {
		return option.Value[string]{}
	}
	if string(raw) == "null" {
		return option.Null[string]()
	}
	return option.Some(auditString(raw))
}
func radioAuditAttrs(m map[string]json.RawMessage, group bool) templ.Attributes {
	a := templ.Attributes{}
	for k, v := range m {
		if !(strings.HasPrefix(k, "data-") || strings.HasPrefix(k, "aria-") || !group && (k == "tabIndex" || k == "form" || k == "autoComplete")) {
			continue
		}
		if string(v) == "null" {
			continue
		}
		var n any
		if err := json.Unmarshal(v, &n); err != nil {
			panic(err)
		}
		a[strings.ToLower(k)] = fmt.Sprint(n)
	}
	return a
}
func radioAuditProps(m map[string]json.RawMessage) radio.Props {
	return radio.Props{ID: auditString(m["id"]), Class: auditString(m["className"]), RootClass: auditString(m["rootClassName"]), PrefixCls: auditString(m["prefixCls"]), Name: radioAuditString(m["name"]), Title: radioAuditString(m["title"]), Value: radioAuditAny(m["value"]), Checked: auditBool(m, "checked"), DefaultChecked: auditBool(m, "defaultChecked"), Disabled: auditBool(m, "disabled"), Required: auditBool(m, "required").Or(false), AutoFocus: auditBool(m, "autoFocus").Or(false), Label: radioAuditContent(m["children"]), Style: auditStyle(m["style"]), ClassNames: auditClasses(m["classNames"]), Styles: auditStyles(m["styles"]), Attrs: radioAuditAttrs(m, false)}
}
func radioAuditBuild(raw json.RawMessage) (templ.Component, error) {
	var c struct {
		Kind, Tag string
		Props     map[string]json.RawMessage
		Children  []json.RawMessage
	}
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, err
	}
	children := []templ.Component{}
	for _, ch := range c.Children {
		n, err := radioAuditBuild(ch)
		if err != nil {
			return nil, err
		}
		children = append(children, n)
	}
	if c.Kind == "wrap" {
		return element.HTML(c.Tag)(templ.Attributes{}, renderAuditGroup(children...)), nil
	}
	m := c.Props
	if c.Kind == "radio" {
		return radio.New(radioAuditProps(m)), nil
	}
	if c.Kind == "button" {
		return radio.Button(radioAuditProps(m)), nil
	}
	if c.Kind != "group" {
		return nil, fmt.Errorf("radio audit: unknown kind %s", c.Kind)
	}
	p := radio.GroupProps[value.Value]{ID: auditString(m["id"]), Class: auditString(m["className"]), RootClass: auditString(m["rootClassName"]), PrefixCls: auditString(m["prefixCls"]), Name: radioAuditString(m["name"]), Role: radioAuditString(m["role"]), Disabled: auditBool(m, "disabled"), OptionType: radio.OptionType(auditString(m["optionType"])), ButtonStyle: radio.ButtonStyle(auditString(m["buttonStyle"])), Size: config.Size(auditString(m["size"])), Orientation: radio.Orientation(auditString(m["orientation"])), Vertical: auditBool(m, "vertical").Or(false), Block: auditBool(m, "block").Or(false), Style: auditStyle(m["style"]), ClassNames: auditClasses(m["classNames"]), Styles: auditStyles(m["styles"]), Attrs: radioAuditAttrs(m, true)}
	if v, ok := m["value"]; ok {
		if string(v) == "null" {
			p.Value = option.Null[*value.Value]()
		} else {
			x := radioAuditValue(v)
			p.Value = option.Some(&x)
		}
	}
	if v, ok := m["defaultValue"]; ok {
		if string(v) == "null" {
			p.DefaultValue = option.Null[*value.Value]()
		} else {
			x := radioAuditValue(v)
			p.DefaultValue = option.Some(&x)
		}
	}
	if v, ok := m["options"]; ok {
		var opts []json.RawMessage
		if err := json.Unmarshal(v, &opts); err != nil {
			return nil, err
		}
		p.Options = []radio.GroupOption[value.Value]{}
		for _, o := range opts {
			if len(o) > 0 && o[0] == '{' {
				var v map[string]json.RawMessage
				if err := json.Unmarshal(o, &v); err != nil {
					return nil, err
				}
				label := radioAuditContent(v["label"])
				p.Options = append(p.Options, radio.GroupOption[value.Value]{Value: radioAuditValue(v["value"]), Label: contents.Render(label, nil), HasLabel: option.Some(label.Renderable()), ID: auditString(v["id"]), Class: auditString(v["className"]), Style: auditStyle(v["style"]), Title: radioAuditString(v["title"]), Disabled: auditBool(v, "disabled"), Required: auditBool(v, "required").Or(false)})
			} else {
				label := radioAuditContent(o)
				p.Options = append(p.Options, radio.GroupOption[value.Value]{Value: radioAuditValue(o), Label: contents.Render(label, nil), HasLabel: option.Some(label.Renderable())})
			}
		}
	}
	return radio.Group(p, children...), nil
}
func radioAuditProvider(m map[string]json.RawMessage, id string) config.Props {
	p := config.Props{ID: id, Direction: config.Direction(auditString(m["direction"])), ComponentDisabled: auditBool(m, "componentDisabled"), ComponentSize: config.Size(auditString(m["componentSize"]))}
	if raw, ok := m["radio"]; ok {
		var v map[string]json.RawMessage
		if err := json.Unmarshal(raw, &v); err != nil {
			panic(err)
		}
		p.Radio = &semantic.Config{Class: auditString(v["className"]), Style: auditStyle(v["style"]), ClassNames: auditClasses(v["classNames"]), Styles: auditStyles(v["styles"])}
	}
	return p
}
func RadioAuditInput(raw json.RawMessage, algorithm string) (templ.Component, error) {
	node, err := radioAuditBuild(raw)
	if err != nil {
		return nil, err
	}
	var c struct {
		Provider, InnerProvider map[string]json.RawMessage
		Theme                   struct {
			Token      theme.Token
			Components map[string]theme.Token
		}
	}
	if err = json.Unmarshal(raw, &c); err != nil {
		return nil, err
	}
	if c.InnerProvider != nil {
		node = config.Provider(radioAuditProvider(c.InnerProvider, "radio-audit-inner"), node)
	}
	if c.Provider != nil {
		node = config.Provider(radioAuditProvider(c.Provider, "radio-audit-provider"), node)
	}
	alg := theme.DefaultAlgorithm
	switch algorithm {
	case "", "default":
	case "dark":
		alg = theme.DarkAlgorithm
	case "compact":
		alg = theme.CompactAlgorithm
	default:
		return nil, fmt.Errorf("radio audit: invalid algorithm")
	}
	components := map[string]theme.Component{}
	for k, v := range c.Theme.Components {
		components[k] = theme.Component{Token: v}
	}
	return config.Provider(config.Props{ID: "radio-audit-theme", Locale: locale.EnUS(), Theme: &theme.Config{Algorithm: []theme.Algorithm{alg}, Token: c.Theme.Token, Components: components, CSSVar: &theme.CSSVar{Key: "native-radio"}}}, node), nil
}
func RadioNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		c, ok := radioAuditCases[id]
		if !ok {
			return fmt.Errorf("radio audit: unknown %s", id)
		}
		node, err := RadioAuditInput(c.Input, c.Theme)
		if err != nil {
			return err
		}
		return element.HTML("div")(templ.Attributes{"class": "demo-radio-audit-scroll"}, element.HTML("div")(templ.Attributes{"id": "radio-audit-root", "class": "demo-radio-audit-host", "data-antgo-reset": "false"}, node)).Render(ctx, w)
	})
}
