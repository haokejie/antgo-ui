// Layout native comparison cases. Expectations are independently collected from pinned antd.
// Host must be an ordinary div, not Layout. All IDs use <caseID>-<logical target>.
package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
)

func layoutAuditEmpty() templ.Component {
	return templ.ComponentFunc(func(context.Context, io.Writer) error { return nil })
}
func layoutAuditOpaque(child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { return child.Render(ctx, w) })
}
func layoutAuditTag(tag, id string, child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, err := io.WriteString(w, "<"+tag+" id=\""+html.EscapeString(id)+"\">"); err != nil {
			return err
		}
		if err := child.Render(ctx, w); err != nil {
			return err
		}
		_, err := io.WriteString(w, "</"+tag+">")
		return err
	})
}
func LayoutNativeAudit(id string) templ.Component {
	switch id {
	case "layout-empty":
		return config.Provider(config.Props{ID: "layout-empty-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-empty-layout"}, layout.New(layout.Props{ID: "layout-empty-main-layout"}, layout.Header(layout.PartProps{ID: "layout-empty-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-empty-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-empty-footer"}, antgo.Text("Footer")))))
	case "layout-direct":
		return config.Provider(config.Props{ID: "layout-direct-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-direct-layout"}, layout.Sider(layout.SiderProps{ID: "layout-direct-sider"}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-direct-main-layout"}, layout.Header(layout.PartProps{ID: "layout-direct-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-direct-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-direct-footer"}, antgo.Text("Footer")))))
	case "layout-fragment":
		return config.Provider(config.Props{ID: "layout-fragment-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-fragment-layout"}, layout.Sider(layout.SiderProps{ID: "layout-fragment-sider"}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-fragment-main-layout"}, layout.Header(layout.PartProps{ID: "layout-fragment-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-fragment-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-fragment-footer"}, antgo.Text("Footer")))))
	case "layout-opaque":
		return config.Provider(config.Props{ID: "layout-opaque-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-opaque-layout"}, layoutAuditOpaque(layout.Sider(layout.SiderProps{ID: "layout-opaque-sider"}, antgo.Text("Sider"))), layout.New(layout.Props{ID: "layout-opaque-main-layout"}, layout.Header(layout.PartProps{ID: "layout-opaque-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-opaque-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-opaque-footer"}, antgo.Text("Footer")))))
	case "layout-dom":
		return config.Provider(config.Props{ID: "layout-dom-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-dom-layout"}, layoutAuditTag("div", "layout-dom-wrapper", layout.Sider(layout.SiderProps{ID: "layout-dom-sider"}, antgo.Text("Sider"))), layout.New(layout.Props{ID: "layout-dom-main-layout"}, layout.Header(layout.PartProps{ID: "layout-dom-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-dom-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-dom-footer"}, antgo.Text("Footer")))))
	case "layout-nested-layout":
		return config.Provider(config.Props{ID: "layout-nested-layout-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-nested-layout-layout"}, layout.New(layout.Props{ID: "layout-nested-layout-inner-layout"}, layout.Sider(layout.SiderProps{ID: "layout-nested-layout-sider"}, antgo.Text("Sider")), layout.Content(layout.PartProps{ID: "layout-nested-layout-inner-content"}, antgo.Text("Inner content"))), layout.New(layout.Props{ID: "layout-nested-layout-main-layout"}, layout.Header(layout.PartProps{ID: "layout-nested-layout-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-nested-layout-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-nested-layout-footer"}, antgo.Text("Footer")))))
	case "layout-hassider-false":
		return config.Provider(config.Props{ID: "layout-hassider-false-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-hassider-false-layout", HasSider: option.Some(false)}, layout.Sider(layout.SiderProps{ID: "layout-hassider-false-sider"}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-hassider-false-main-layout"}, layout.Header(layout.PartProps{ID: "layout-hassider-false-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-hassider-false-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-hassider-false-footer"}, antgo.Text("Footer")))))
	case "layout-hassider-true-empty":
		return config.Provider(config.Props{ID: "layout-hassider-true-empty-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-hassider-true-empty-layout", HasSider: option.Some(true)}, layout.New(layout.Props{ID: "layout-hassider-true-empty-main-layout"}, layout.Header(layout.PartProps{ID: "layout-hassider-true-empty-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-hassider-true-empty-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-hassider-true-empty-footer"}, antgo.Text("Footer")))))
	case "layout-hassider-null":
		return config.Provider(config.Props{ID: "layout-hassider-null-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-hassider-null-layout", HasSider: option.Null[bool]()}, layout.Sider(layout.SiderProps{ID: "layout-hassider-null-sider"}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-hassider-null-main-layout"}, layout.Header(layout.PartProps{ID: "layout-hassider-null-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-hassider-null-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-hassider-null-footer"}, antgo.Text("Footer")))))
	case "layout-hassider-null-empty":
		return config.Provider(config.Props{ID: "layout-hassider-null-empty-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-hassider-null-empty-layout", HasSider: option.Null[bool]()}, layout.New(layout.Props{ID: "layout-hassider-null-empty-main-layout"}, layout.Header(layout.PartProps{ID: "layout-hassider-null-empty-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-hassider-null-empty-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-hassider-null-empty-footer"}, antgo.Text("Footer")))))
	case "header-default":
		return config.Provider(config.Props{ID: "header-default-provider", ComponentSize: config.Middle}, layout.Header(layout.PartProps{ID: "header-default-part"}, antgo.Text("header")))
	case "footer-default":
		return config.Provider(config.Props{ID: "footer-default-provider", ComponentSize: config.Middle}, layout.Footer(layout.PartProps{ID: "footer-default-part"}, antgo.Text("footer")))
	case "content-default":
		return config.Provider(config.Props{ID: "content-default-provider", ComponentSize: config.Middle}, layout.Content(layout.PartProps{ID: "content-default-part"}, antgo.Text("content")))
	case "header-alias":
		return config.Provider(config.Props{ID: "header-alias-provider", ComponentSize: config.Middle}, layout.Header(layout.PartProps{ID: "header-alias-part", PrefixCls: "alias"}, antgo.Text("header")))
	case "footer-alias":
		return config.Provider(config.Props{ID: "footer-alias-provider", ComponentSize: config.Middle}, layout.Footer(layout.PartProps{ID: "footer-alias-part", PrefixCls: "alias"}, antgo.Text("footer")))
	case "content-alias":
		return config.Provider(config.Props{ID: "content-alias-provider", ComponentSize: config.Middle}, layout.Content(layout.PartProps{ID: "content-alias-part", PrefixCls: "alias"}, antgo.Text("content")))
	case "header-rootclassname":
		return config.Provider(config.Props{ID: "header-rootclassname-provider", ComponentSize: config.Middle}, layout.Header(layout.PartProps{ID: "header-rootclassname-part", RootClass: "caller-root", Class: "caller-class"}, antgo.Text("header")))
	case "footer-rootclassname":
		return config.Provider(config.Props{ID: "footer-rootclassname-provider", ComponentSize: config.Middle}, layout.Footer(layout.PartProps{ID: "footer-rootclassname-part", RootClass: "caller-root", Class: "caller-class"}, antgo.Text("footer")))
	case "content-rootclassname":
		return config.Provider(config.Props{ID: "content-rootclassname-provider", ComponentSize: config.Middle}, layout.Content(layout.PartProps{ID: "content-rootclassname-part", RootClass: "caller-root", Class: "caller-class"}, antgo.Text("content")))
	case "layout-alias-rootclass":
		return config.Provider(config.Props{ID: "layout-alias-rootclass-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-alias-rootclass-layout", PrefixCls: "alias-layout", Class: "caller-class", RootClass: "caller-root"}, layout.New(layout.Props{ID: "layout-alias-rootclass-main-layout"}, layout.Header(layout.PartProps{ID: "layout-alias-rootclass-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-alias-rootclass-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-alias-rootclass-footer"}, antgo.Text("Footer")))))
	case "sider-width-number":
		return config.Provider(config.Props{ID: "sider-width-number-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-number-sider", Width: 200}, antgo.Text("Sider")))
	case "sider-width-numeric-string":
		return config.Provider(config.Props{ID: "sider-width-numeric-string-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-numeric-string-sider", Width: "200"}, antgo.Text("Sider")))
	case "sider-width-percent":
		return config.Provider(config.Props{ID: "sider-width-percent-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-percent-sider", Width: "20%"}, antgo.Text("Sider")))
	case "sider-width-zero-em":
		return config.Provider(config.Props{ID: "sider-width-zero-em-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-zero-em-sider", Width: "0em"}, antgo.Text("Sider")))
	case "sider-width-empty":
		return config.Provider(config.Props{ID: "sider-width-empty-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-empty-sider", Width: ""}, antgo.Text("Sider")))
	case "sider-width-whitespace":
		return config.Provider(config.Props{ID: "sider-width-whitespace-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-whitespace-sider", Width: " "}, antgo.Text("Sider")))
	case "sider-width-numeric-spaced":
		return config.Provider(config.Props{ID: "sider-width-numeric-spaced-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-numeric-spaced-sider", Width: " 200 "}, antgo.Text("Sider")))
	case "sider-width-auto":
		return config.Provider(config.Props{ID: "sider-width-auto-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-auto-sider", Width: "auto"}, antgo.Text("Sider")))
	case "sider-width-calc":
		return config.Provider(config.Props{ID: "sider-width-calc-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-calc-sider", Width: "calc(100% - 20px)"}, antgo.Text("Sider")))
	case "sider-width-exponent":
		return config.Provider(config.Props{ID: "sider-width-exponent-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-width-exponent-sider", Width: "1e2"}, antgo.Text("Sider")))
	case "sider-style-width-cannot-override":
		return config.Provider(config.Props{ID: "sider-style-width-cannot-override-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-style-width-cannot-override-sider", Width: 240, Style: semantic.Style{"width": "99px", "min-width": "77px", "max-width": "88px", "flex": "2 2 0%", "padding": "3px"}}, antgo.Text("Sider")))
	case "sider-default-collapsed":
		return config.Provider(config.Props{ID: "sider-default-collapsed-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-default-collapsed-sider", DefaultCollapsed: option.Some(true), Collapsible: true}, antgo.Text("Sider")))
	case "sider-controlled-false":
		return config.Provider(config.Props{ID: "sider-controlled-false-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-controlled-false-sider", DefaultCollapsed: option.Some(true), Collapsed: option.Some(false), Collapsible: true}, antgo.Text("Sider")))
	case "sider-zero-trigger-absent":
		return config.Provider(config.Props{ID: "sider-zero-trigger-absent-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-absent-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.Node{}}, antgo.Text("Sider")))
	case "sider-zero-trigger-false":
		return config.Provider(config.Props{ID: "sider-zero-trigger-false-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-false-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.Bool(false)}, antgo.Text("Sider")))
	case "sider-zero-trigger-zero":
		return config.Provider(config.Props{ID: "sider-zero-trigger-zero-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-zero-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.Number(0)}, antgo.Text("Sider")))
	case "sider-zero-trigger-empty":
		return config.Provider(config.Props{ID: "sider-zero-trigger-empty-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-empty-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.Text("")}, antgo.Text("Sider")))
	case "sider-zero-trigger-fragment":
		return config.Provider(config.Props{ID: "sider-zero-trigger-fragment-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-fragment-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.View(layoutAuditEmpty())}, antgo.Text("Sider")))
	case "sider-zero-trigger-null":
		return config.Provider(config.Props{ID: "sider-zero-trigger-null-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-null-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.Null()}, antgo.Text("Sider")))
	case "sider-zero-trigger-custom":
		return config.Provider(config.Props{ID: "sider-zero-trigger-custom-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-zero-trigger-custom-sider", DefaultCollapsed: option.Some(true), CollapsedWidth: 0, Collapsible: true, Trigger: content.View(layoutAuditTag("b", "sider-zero-trigger-custom-sider-custom-trigger", antgo.Text("Custom trigger")))}, antgo.Text("Sider")))
	case "sider-regular-trigger-false":
		return config.Provider(config.Props{ID: "sider-regular-trigger-false-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-regular-trigger-false-sider", Collapsible: true, Trigger: content.Bool(false)}, antgo.Text("Sider")))
	case "sider-regular-trigger-zero":
		return config.Provider(config.Props{ID: "sider-regular-trigger-zero-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-regular-trigger-zero-sider", Collapsible: true, Trigger: content.Number(0)}, antgo.Text("Sider")))
	case "sider-regular-trigger-fragment":
		return config.Provider(config.Props{ID: "sider-regular-trigger-fragment-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-regular-trigger-fragment-sider", Collapsible: true, Trigger: content.View(layoutAuditEmpty())}, antgo.Text("Sider")))
	case "sider-regular-trigger-null":
		return config.Provider(config.Props{ID: "sider-regular-trigger-null-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-regular-trigger-null-sider", Collapsible: true, Trigger: content.Null()}, antgo.Text("Sider")))
	case "sider-collapsed-width-empty":
		return config.Provider(config.Props{ID: "sider-collapsed-width-empty-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-collapsed-width-empty-sider", Collapsed: option.Some(true), CollapsedWidth: "", Collapsible: true}, antgo.Text("Sider")))
	case "sider-collapsed-width-zero-em":
		return config.Provider(config.Props{ID: "sider-collapsed-width-zero-em-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-collapsed-width-zero-em-sider", Collapsed: option.Some(true), CollapsedWidth: "0em", Collapsible: true}, antgo.Text("Sider")))
	case "sider-rtl-expanded":
		return config.Provider(config.Props{ID: "sider-rtl-expanded-provider", ComponentSize: config.Middle, Direction: config.RTL}, layout.Sider(layout.SiderProps{ID: "sider-rtl-expanded-sider", Collapsible: true}, antgo.Text("Sider")))
	case "sider-rtl-collapsed":
		return config.Provider(config.Props{ID: "sider-rtl-collapsed-provider", ComponentSize: config.Middle, Direction: config.RTL}, layout.Sider(layout.SiderProps{ID: "sider-rtl-collapsed-sider", DefaultCollapsed: option.Some(true), Collapsible: true}, antgo.Text("Sider")))
	case "sider-ltr-reverse":
		return config.Provider(config.Props{ID: "sider-ltr-reverse-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-ltr-reverse-sider", ReverseArrow: true, Collapsible: true}, antgo.Text("Sider")))
	case "sider-rtl-reverse":
		return config.Provider(config.Props{ID: "sider-rtl-reverse-provider", ComponentSize: config.Middle, Direction: config.RTL}, layout.Sider(layout.SiderProps{ID: "sider-rtl-reverse-sider", ReverseArrow: true, Collapsible: true}, antgo.Text("Sider")))
	case "sider-light":
		return config.Provider(config.Props{ID: "sider-light-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-light-sider", Theme: layout.Light, Collapsible: true}, antgo.Text("Sider")))
	case "layout-dark":
		return config.Provider(config.Props{ID: "layout-dark-provider", ComponentSize: config.Middle, Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}}, layout.New(layout.Props{ID: "layout-dark-layout"}, layout.Sider(layout.SiderProps{ID: "layout-dark-sider", Collapsible: true}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-dark-main-layout"}, layout.Header(layout.PartProps{ID: "layout-dark-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-dark-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-dark-footer"}, antgo.Text("Footer")))))
	case "layout-compact":
		return config.Provider(config.Props{ID: "layout-compact-provider", ComponentSize: config.Middle, Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}}}, layout.New(layout.Props{ID: "layout-compact-layout"}, layout.Sider(layout.SiderProps{ID: "layout-compact-sider", Collapsible: true}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-compact-main-layout"}, layout.Header(layout.PartProps{ID: "layout-compact-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-compact-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-compact-footer"}, antgo.Text("Footer")))))
	case "layout-dark-compact":
		return config.Provider(config.Props{ID: "layout-dark-compact-provider", ComponentSize: config.Middle, Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}}, layout.New(layout.Props{ID: "layout-dark-compact-layout"}, layout.Sider(layout.SiderProps{ID: "layout-dark-compact-sider", Theme: layout.Light, Collapsible: true}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-dark-compact-main-layout"}, layout.Header(layout.PartProps{ID: "layout-dark-compact-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-dark-compact-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-dark-compact-footer"}, antgo.Text("Footer")))))
	case "layout-component-tokens":
		return config.Provider(config.Props{ID: "layout-component-tokens-provider", ComponentSize: config.Middle, Theme: &theme.Config{Components: map[string]theme.Component{"Layout": {Token: theme.Token{"fontSize": 19, "headerHeight": 70, "headerPadding": "2px 7px", "headerColor": "rgb(9, 8, 7)", "footerPadding": "3px 9px", "bodyBg": "#eeeeee", "headerBg": "#123456", "footerBg": "#fedcba", "siderBg": "#334455", "triggerHeight": 31, "triggerBg": "#778899", "zeroTriggerWidth": 27, "zeroTriggerHeight": 29}}}}}, layout.New(layout.Props{ID: "layout-component-tokens-layout"}, layout.Sider(layout.SiderProps{ID: "layout-component-tokens-sider", Collapsible: true}, antgo.Text("Sider")), layout.New(layout.Props{ID: "layout-component-tokens-main-layout"}, layout.Header(layout.PartProps{ID: "layout-component-tokens-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-component-tokens-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-component-tokens-footer"}, antgo.Text("Footer")))))
	case "layout-provider-local-merge":
		return config.Provider(config.Props{ID: "layout-provider-local-merge-provider", ComponentSize: config.Middle, Layout: &config.LayoutConfig{Class: "provider-class", Style: semantic.Style{"padding": "2px", "color": "red"}}}, layout.New(layout.Props{ID: "layout-provider-local-merge-layout", Class: "local-class", RootClass: "local-root", Style: semantic.Style{"padding": "4px", "background": "#abcdef"}}, layout.New(layout.Props{ID: "layout-provider-local-merge-main-layout"}, layout.Header(layout.PartProps{ID: "layout-provider-local-merge-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-provider-local-merge-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-provider-local-merge-footer"}, antgo.Text("Footer")))))
	case "layout-provider-object-replace":
		return config.Provider(config.Props{ID: "layout-provider-object-replace-outer-provider", ComponentSize: config.Middle, Layout: &config.LayoutConfig{Class: "parent-class", Style: semantic.Style{"padding": "2px", "color": "red"}}}, config.Provider(config.Props{ID: "layout-provider-object-replace-provider", ComponentSize: config.Middle, Layout: &config.LayoutConfig{Style: semantic.Style{"padding": "4px"}}}, layout.New(layout.Props{ID: "layout-provider-object-replace-layout"}, layout.New(layout.Props{ID: "layout-provider-object-replace-main-layout"}, layout.Header(layout.PartProps{ID: "layout-provider-object-replace-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-provider-object-replace-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-provider-object-replace-footer"}, antgo.Text("Footer"))))))
	case "layout-provider-inherit":
		return config.Provider(config.Props{ID: "layout-provider-inherit-outer-provider", ComponentSize: config.Middle, Layout: &config.LayoutConfig{Class: "parent-class", Style: semantic.Style{"padding": "2px", "color": "red"}}}, config.Provider(config.Props{ID: "layout-provider-inherit-provider", ComponentSize: config.Middle}, layout.New(layout.Props{ID: "layout-provider-inherit-layout"}, layout.New(layout.Props{ID: "layout-provider-inherit-main-layout"}, layout.Header(layout.PartProps{ID: "layout-provider-inherit-header"}, antgo.Text("Header")), layout.Content(layout.PartProps{ID: "layout-provider-inherit-content"}, antgo.Text("Content")), layout.Footer(layout.PartProps{ID: "layout-provider-inherit-footer"}, antgo.Text("Footer"))))))
	case "sider-semantic-defaults":
		return config.Provider(config.Props{ID: "sider-semantic-defaults-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-semantic-defaults-sider", ResolveSemantic: func(info semantic.Info) semantic.Slots {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "semantic-root", "body": "semantic-body"}, Styles: semantic.Styles{"root": semantic.Style{"outline": "2px solid rgb(1, 2, 3)"}, "body": semantic.Style{"padding": "11px"}}}
		}}, antgo.Text("Sider")))
	case "sider-semantic-style-priority":
		return config.Provider(config.Props{ID: "sider-semantic-style-priority-provider", ComponentSize: config.Middle}, layout.Sider(layout.SiderProps{ID: "sider-semantic-style-priority-sider", Width: 210, Style: semantic.Style{"background-color": "rgb(10, 20, 30)", "width": "90px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "semantic-root", "body": "semantic-body"}, Styles: semantic.Styles{"root": semantic.Style{"background-color": "rgb(100, 110, 120)", "width": "70px"}, "body": semantic.Style{"padding": "13px", "color": "rgb(9, 8, 7)"}}}
		}}, antgo.Text("Sider")))
	default:
		return nil
	}
}
