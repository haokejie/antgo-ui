// Package result displays completed actions and exception results.
package result

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/resultstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"slices"
)

type Status string

const (
	Success     Status = "success"
	Error       Status = "error"
	Info        Status = "info"
	Warning     Status = "warning"
	Forbidden   Status = "403"
	NotFound    Status = "404"
	ServerError Status = "500"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls    string
	Key                                key.Value
	Ref                                Ref
	Attrs                              templ.Attributes
	Events                             event.DOMEvents
	Status                             Status
	Icon, Title, SubTitle, Extra, Body content.Node
	// HasBody describes opaque templ children, including a deliberately empty body.
	// Unset uses logical Body/Go children presence or nonempty rendered templ output.
	HasBody         option.Value[bool]
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
type view struct {
	ID, StateKey, Prefix, Theme, CSSVar, Classes, Config string
	Props                                                Props
	HasIcon, Image                                       bool
	Icon, Body                                           templ.Component
	Semantics                                            protocol.SemanticState
}

var parts = []string{"root", "icon", "title", "subTitle", "extra", "body"}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	if p.Styles != nil {
		styles := make(semantic.Styles, len(p.Styles))
		for name, s := range p.Styles {
			styles[name] = maps.Clone(s)
		}
		p.Styles = styles
	}
	return p
}
func validStatus(s Status) bool {
	return s == "" || s == Success || s == Error || s == Info || s == Warning || s == Forbidden || s == NotFound || s == ServerError
}

// Styles supplies Result styles for ZeroRuntime. An omitted prefix uses the
// current Provider's component, icon and CSS variable prefixes.
func Styles(prefixes ...string) templ.Component {
	requests := slices.Clone(prefixes)
	if len(requests) == 0 {
		requests = []string{""}
	}
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		for _, request := range requests {
			prefix, err := config.Prefix(ctx, "result", request)
			if err != nil {
				return err
			}
			if prefix == "ant-result" && settings.CSSVar.Prefix == "ant" && settings.IconPrefixCls == "anticon" {
				scope.Require("result-static")
				continue
			}
			if err = resultstyles.Register(scope, prefix, "", settings.CSSVar.Prefix, settings.IconPrefixCls); err != nil {
				return err
			}
		}
		return nil
	})
}

func New(props Props, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(props)
		semanticProps := cloneProps(props)
		if semanticProps.Status == "" {
			semanticProps.Status = Info
		}
		if !validStatus(p.Status) {
			return fmt.Errorf("result: invalid status %q", p.Status)
		}
		if p.HasBody.IsNull() {
			return fmt.Errorf("result: HasBody cannot be null")
		}
		var err error
		if err = render.Attributes(p.Attrs, "id", "class", "style", "dir"); err != nil {
			return err
		}
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		for _, n := range []content.Node{p.Title, p.SubTitle, p.Icon, p.Extra, p.Body} {
			if err = n.Validate(); err != nil {
				return err
			}
		}
		ctx, nodes := render.Children(ctx, children)
		if p.Status == "" {
			p.Status = Info
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Result
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "result", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("result: ID and Ref disagree")
			}
			p.ID = p.Ref.id
			stable = p.ID
		}
		id, err := scope.InstanceID(ctx, p.ID, "result", p.Key)
		if err != nil {
			return err
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(semanticProps)})
			if err != nil {
				return err
			}
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(semanticProps)}))
		}
		for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err = semanticstyles.ValidateSlots(s, parts...); err != nil {
				return err
			}
		}
		styles := semantic.Styles{}
		for _, part := range parts {
			styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
		}
		styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
		selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
		if err = semanticstyles.Validate([]protocol.SemanticState{selected}, parts...); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSS(id, []protocol.SemanticState{selected})
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if err = resultstyles.Register(scope, prefix, hash, settings.CSSVar.Prefix, settings.IconPrefixCls); err != nil {
				return err
			}
		}
		if p.Attrs == nil {
			p.Attrs = templ.Attributes{}
		}
		p.Attrs["data-antgo-structural-hash"] = hash
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		if p.Icon.Kind() == "text" && utf16Length(p.Icon.TextValue()) > 2 {
			strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
			warnings = devwarning.Add(ctx, "Result", "breaking", "`icon` is using ReactNode instead of string naming in v4. Please check `"+p.Icon.TextValue()+"` at https://ant.design/components/icon", strict)
		}
		wire := protocol.ResultConfig{Semantics: []protocol.SemanticState{selected}, IconPrefix: settings.IconPrefixCls, Events: events, Warnings: warnings}
		encoded, err := protocol.Marshal("ResultConfig", wire)
		if err != nil {
			return err
		}
		image := p.Status == Forbidden || p.Status == NotFound || p.Status == ServerError
		hasIcon := image || !(p.Icon.Kind() == "null" || p.Icon.Kind() == "bool" && !p.Icon.BoolValue())
		var icon templ.Component = templ.NopComponent
		if image {
			icon = presentedImage(p.Status)
		} else if hasIcon {
			if p.Icon.Renderable() {
				icon = contents.Render(p.Icon, nil)
			} else {
				name := "exclamation-circle"
				switch p.Status {
				case Success:
					name = "check-circle"
				case Error:
					name = "close-circle"
				case Warning:
					name = "warning"
				}
				icon = icons.Builtin(name, nil)
			}
		}
		classes := templ.Classes(prefix, prefix+"-"+string(p.Status), p.Class, defaults.Class, p.RootClass, templ.KV(prefix+"-rtl", settings.Direction == config.RTL), hash, selected.ClassNames["root"]).String()
		body := bodyContent(p, id, prefix, selected, children != nil, nodes)
		scope.Require("result")
		return template(view{ID: id, StateKey: render.StateKey(stable, p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Classes: classes, Config: string(encoded), Props: p, HasIcon: hasIcon, Image: image, Icon: icon, Body: body, Semantics: selected}).Render(ctx, w)
	})
}
func utf16Length(s string) int {
	n := 0
	for _, r := range s {
		n++
		if r > 0xffff {
			n++
		}
	}
	return n
}

// templ does not expose whether GetChildren's NopComponent is omitted. Render once
// at the body position, retaining explicit Go/content presence independently.
func bodyContent(p Props, id, prefix string, selected protocol.SemanticState, goChildren bool, nodes []templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		has, explicit := p.HasBody.Get()
		if explicit && !has {
			return nil
		}
		var b bytes.Buffer
		if err := render.Group(append([]templ.Component{contents.Render(p.Body, nil)}, nodes...)...).Render(ctx, &b); err != nil {
			return err
		}
		if !explicit {
			has = p.Body.Renderable() || goChildren || b.Len() > 0
		}
		if !has {
			return nil
		}
		return bodyTemplate(id, prefix, selected, templ.Raw(b.String())).Render(ctx, w)
	})
}
