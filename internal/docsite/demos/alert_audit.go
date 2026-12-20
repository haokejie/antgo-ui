package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
)

// Inputs only. Expected native results remain exclusively in conformance fixtures.
//
//go:embed alert-audit.json
var alertAuditData []byte
var alertAuditCases = func() map[string]struct {
	Theme string
	Input json.RawMessage
} { var m map[string]struct {
	Theme string
	Input json.RawMessage
}; if err := json.Unmarshal(alertAuditData, &m); err != nil {
	panic(err)
}; return m }()

func alertNode(raw json.RawMessage) content.Node {
	if len(raw) == 0 {
		return content.Node{}
	}
	if strings.Contains(string(raw), `"empty-fragment"`) {
		return content.View(templ.NopComponent)
	}
	return auditContent(raw)
}
func alertClose(raw json.RawMessage) (*alert.CloseConfig, option.Value[bool]) {
	if len(raw) == 0 {
		return nil, option.Value[bool]{}
	}
	if raw[0] != '{' {
		return nil, auditBool(map[string]json.RawMessage{"closable": raw}, "closable")
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(raw, &m); err != nil {
		panic(err)
	}
	c := &alert.CloseConfig{Icon: alertNode(m["closeIcon"]), Disabled: auditBool(m, "disabled").Or(false), Attrs: templ.Attributes{}}
	for k, v := range m {
		if strings.HasPrefix(k, "aria-") || strings.HasPrefix(k, "data-") {
			c.Attrs[k] = auditString(v)
		}
	}
	return c, option.Value[bool]{}
}
func alertProvider(raw map[string]json.RawMessage, id string) config.Props {
	p := config.Props{ID: id, Direction: config.Direction(auditString(raw["direction"])), ComponentDisabled: auditBool(raw, "componentDisabled")}
	if a, ok := raw["alert"]; ok {
		var m map[string]json.RawMessage
		if err := json.Unmarshal(a, &m); err != nil {
			panic(err)
		}
		c, b := alertClose(m["closable"])
		p.Alert = &config.AlertConfig{Config: semantic.Config{Class: auditString(m["className"]), Style: auditStyle(m["style"]), Styles: auditStyles(m["styles"]), ClassNames: auditClasses(m["classNames"])}, Variant: config.AlertVariant(auditString(m["variant"])), Closable: b, CloseIcon: alertNode(m["closeIcon"]), SuccessIcon: alertNode(m["successIcon"]), InfoIcon: alertNode(m["infoIcon"]), WarningIcon: alertNode(m["warningIcon"]), ErrorIcon: alertNode(m["errorIcon"])}
		if c != nil {
			attrs := map[string]string{}
			for k, v := range c.Attrs {
				attrs[k] = v.(string)
			}
			p.Alert.Close = &config.AlertCloseConfig{Icon: c.Icon, Attrs: attrs}
		}
	}
	return p
}
func AlertAuditInput(raw json.RawMessage, algorithm string) (templ.Component, error) {
	var c struct {
		ID, Kind                       string
		Props, Provider, InnerProvider map[string]json.RawMessage
		Icon, CloseIcon, Action        string
	}
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, err
	}
	m := c.Props
	close, closable := alertClose(m["closable"])
	p := alert.Props{ID: "alert-audit-root", Type: alert.Type(auditString(m["type"])), Variant: alert.Variant(auditString(m["variant"])), PrefixCls: auditString(m["prefixCls"]), Title: alertNode(m["title"]), Message: alertNode(m["message"]), Description: alertNode(m["description"]), Action: alertNode(m["action"]), Icon: alertNode(m["icon"]), CloseText: alertNode(m["closeText"]), CloseIcon: alertNode(m["closeIcon"]), Close: close, Closable: closable, ShowIcon: auditBool(m, "showIcon"), Banner: auditBool(m, "banner").Or(false), Class: auditString(m["className"]), RootClass: auditString(m["rootClassName"]), Styles: auditStyles(m["styles"]), ClassNames: auditClasses(m["classNames"]), Style: auditStyle(m["style"]), Attrs: templ.Attributes{}}
	if v, ok := m["role"]; ok {
		if string(v) == "null" {
			p.Role = option.Null[string]()
		} else {
			p.Role = option.Some(auditString(v))
		}
	}
	for k, v := range m {
		if strings.HasPrefix(k, "aria-") || strings.HasPrefix(k, "data-") {
			p.Attrs[k] = auditString(v)
		}
	}
	if c.Icon == "svg" {
		p.Icon = content.View(tagAuditGlyph(nil))
	}
	if c.CloseIcon == "svg" {
		p.CloseIcon = content.View(tagAuditGlyph(nil))
	}
	if c.Action == "button" {
		p.Action = content.View(element.HTML("button")(templ.Attributes{"type": "button", "data-native-action": "true"}, auditActionText()))
	}
	var node templ.Component = alert.New(p)
	if c.InnerProvider != nil {
		node = config.Provider(alertProvider(c.InnerProvider, "alert-audit-inner"), node)
	}
	if c.Provider != nil {
		node = config.Provider(alertProvider(c.Provider, "alert-audit-provider"), node)
	}
	alg := []theme.Algorithm{theme.DefaultAlgorithm}
	switch algorithm {
	case "default", "":
	case "dark":
		alg = []theme.Algorithm{theme.DarkAlgorithm}
	case "compact":
		alg = []theme.Algorithm{theme.CompactAlgorithm}
	default:
		return nil, fmt.Errorf("alert audit: invalid algorithm")
	}
	return config.Provider(config.Props{ID: "alert-audit-theme", Locale: locale.EnUS(), Theme: &theme.Config{Algorithm: alg, CSSVar: &theme.CSSVar{Key: "native-alert"}}}, node), nil
}
func auditActionText() templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, "Action"); return err })
}
func AlertNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		c, ok := alertAuditCases[id]
		if !ok {
			return fmt.Errorf("alert audit: unknown case %s", id)
		}
		node, err := AlertAuditInput(c.Input, c.Theme)
		if err != nil {
			return err
		}
		return element.HTML("div")(templ.Attributes{"class": "demo-alert-audit-scroll"}, element.HTML("div")(templ.Attributes{"class": "demo-alert-audit-host", "data-antgo-reset": "false"}, node)).Render(ctx, w)
	})
}
