package antgo

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/rendering"
	"html"
	"io"
	"net/http"
	"net/url"
	"path"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

// Warning is an independent development diagnostic snapshot delivered after a successful Go render.
type Warning = devwarning.Message

// RenderMode selects where the initial presentation is built.
type RenderMode = rendering.Mode

const (
	Auto    = rendering.Auto
	Browser = rendering.Browser
	Server  = rendering.Server
)

type Options struct {
	// RenderMode sets the application preference. The zero value uses Auto.
	RenderMode RenderMode
	// Development enables request-local SSR and page-local browser diagnostics.
	Development bool
	// WarningHandler receives successful Go-render diagnostics. Nil uses the standard logger.
	// Concurrent requests may call the handler concurrently. Development=false disables it.
	WarningHandler func(Warning)
	AssetPrefix    string
	Algorithms     *theme.Registry
	Semantics      *semantic.Registry
	Contents       *content.Registry
	// SpinIndicator is an App-local native-root default, used after local and Provider indicators.
	SpinIndicator content.Node
	// EmptySpinIndicator selects an empty valid indicator instead of the built-in dots.
	// It is mutually exclusive with a set SpinIndicator.
	EmptySpinIndicator bool
	ThemeEndpoint      string
}
type App struct {
	renderMode         RenderMode
	development        bool
	warningHandler     func(Warning)
	prefix             string
	bundle             *assets.Bundle
	algorithms         *theme.Registry
	semantics          *semantic.Registry
	contents           *content.Registry
	spinIndicator      content.Node
	emptySpinIndicator bool
	themeEndpoint      string
}
type PageProps struct {
	Title string
	Lang  string
	// Nonce is supplied by the host for this HTML response. The host sets
	// the matching CSP header and handles any custom elements in Head.
	Nonce     string
	Head      templ.Component
	Transport Transport
	Config    config.Props
}
type Transport struct {
	Headers     map[string]string
	Credentials string
}
type PreparedPage struct{ head, body, scripts []byte }

func New(options Options) (*App, error) {
	if err := options.RenderMode.Validate(); err != nil {
		return nil, err
	}
	if err := configuration.ValidateSpinDefault(options.SpinIndicator, options.EmptySpinIndicator, options.Contents); err != nil {
		return nil, err
	}
	prefix := options.AssetPrefix
	if prefix == "" {
		prefix = "/_antgo/"
	}
	u, err := url.Parse(prefix)
	if err != nil || u.IsAbs() || u.Host != "" || !strings.HasPrefix(prefix, "/") || strings.HasPrefix(prefix, "//") || !strings.HasSuffix(prefix, "/") || path.Clean(prefix)+"/" != prefix || u.RawQuery != "" || u.Fragment != "" || strings.ContainsAny(prefix, "\\%<>'\" \t\r\n") {
		return nil, fmt.Errorf("antgo: AssetPrefix must be a clean absolute path ending in /, got %q", prefix)
	}
	b, err := assets.Load()
	if err != nil {
		return nil, err
	}
	if options.ThemeEndpoint != "" {
		endpoint, err := url.Parse(options.ThemeEndpoint)
		if err != nil || endpoint.IsAbs() || endpoint.Host != "" || !strings.HasPrefix(options.ThemeEndpoint, "/") || strings.HasPrefix(options.ThemeEndpoint, "//") || path.Clean(options.ThemeEndpoint) != options.ThemeEndpoint || endpoint.RawQuery != "" || endpoint.Fragment != "" || strings.ContainsAny(options.ThemeEndpoint, "\\%<>'\" \t\r\n") {
			return nil, fmt.Errorf("antgo: ThemeEndpoint must be a clean same-origin absolute path")
		}
	}
	return &App{renderMode: options.RenderMode, development: options.Development, warningHandler: options.WarningHandler, prefix: prefix, bundle: b, algorithms: options.Algorithms, semantics: options.Semantics, contents: options.Contents, spinIndicator: options.SpinIndicator, emptySpinIndicator: options.EmptySpinIndicator, themeEndpoint: options.ThemeEndpoint}, nil
}
func (a *App) withContents(ctx context.Context) context.Context {
	return configuration.WithSpinDefault(contents.WithRegistry(ctx, a.contents), a.spinIndicator, a.emptySpinIndicator)
}
func (a *App) AssetPrefix() string  { return a.prefix }
func (a *App) Assets() http.Handler { return a.bundle.Handler(a.prefix) }
func (a *App) EventHandler(handler http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		handler.ServeHTTP(w, r.WithContext(devwarning.WithContext(render.WithApplication(semanticstyles.WithRegistry(a.withContents(configuration.WithRegistry(r.Context(), a.algorithms)), a.semantics), render.Application{Build: a.bundle.Build(), Prefix: a.prefix, Bundle: a.bundle, Restore: configuration.Restore, FragmentContext: configuration.FragmentContext, FragmentThemes: configuration.FragmentThemes, RootContext: configuration.RootContext}), a.development, a.warningHandler)))
	})
}
func Text(text string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		_, err := io.WriteString(w, html.EscapeString(text))
		return err
	})
}
func Group(children ...templ.Component) templ.Component { return render.Group(children...) }
func (p *PreparedPage) Head() templ.Component           { return buffered(p.head) }
func (p *PreparedPage) Body() templ.Component           { return buffered(p.body) }
func (p *PreparedPage) Scripts() templ.Component        { return buffered(p.scripts) }
func buffered(data []byte) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := w.Write(data); return err })
}

func (a *App) Prepare(ctx context.Context, props PageProps, body templ.Component) (*PreparedPage, error) {
	return a.prepare(ctx, props, body, false)
}

func (a *App) prepare(ctx context.Context, props PageProps, body templ.Component, document bool) (*PreparedPage, error) {
	ctx = devwarning.WithContext(ctx, a.development, a.warningHandler)
	scope := render.NewScope()
	if err := scope.ClaimID("antgo-config"); err != nil {
		return nil, err
	}
	scope.RequireLayout("base")
	ctx = a.withContents(semanticstyles.WithRegistry(render.WithScope(templ.ClearChildren(ctx), scope), a.semantics))
	if props.Config.ID != "" || props.Config.Key.IsSet() {
		return nil, fmt.Errorf("antgo: root config ID/Key are fixed; use config.Provider for local scopes")
	}
	rootConfig := theme.Config{}
	if props.Config.Theme != nil {
		rootConfig = *props.Config.Theme
	}
	if props.Config.RenderMode == "" {
		props.Config.RenderMode = a.renderMode
	}
	settings, err := configuration.EncodeProps(props.Config)
	if err != nil {
		return nil, err
	}
	rootConfig, sources, err := configuration.BindTheme(ctx, rootConfig, props.Config.TokenBindings)
	if err != nil {
		return nil, err
	}
	ctx, manager, err := configuration.Initialize(configuration.WithRegistry(ctx, a.algorithms), rootConfig, settings, props.Config.Theme != nil || len(sources) > 0)
	if err != nil {
		return nil, err
	}
	err = manager.BindTokens(configuration.RootScope, sources)
	if err != nil {
		return nil, err
	}
	if props.Config.Select != nil {
		if err := configuration.AttachSelectSearchEvent(ctx, props.Config.Select.ShowSearch); err != nil {
			return nil, err
		}
	}
	var customHead, bodyHTML bytes.Buffer
	if props.Head != nil {
		if err := props.Head.Render(ctx, &customHead); err != nil {
			return nil, err
		}
	}
	if body != nil {
		if err := body.Render(ctx, &bodyHTML); err != nil {
			return nil, err
		}
	}
	if err := scope.RenderRootContents(ctx, &bodyHTML); err != nil {
		return nil, err
	}
	if settings.Tooltip != nil && settings.Tooltip.Unique != nil && *settings.Tooltip.Unique {
		if err := render.TooltipProviderMarker(ctx, &bodyHTML, "config:"+configuration.RootScope); err != nil {
			return nil, err
		}
	}
	ids, err := a.bundle.Resolve(scope.Resources())
	if err != nil {
		return nil, err
	}
	var head bytes.Buffer
	fmt.Fprintf(&head, `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>%s</title>`, html.EscapeString(props.Title))
	seen := map[string]bool{}
	nonce := ""
	if props.Nonce != "" {
		nonce = ` nonce="` + html.EscapeString(props.Nonce) + `"`
	}
	if a.development {
		// A deferred module would miss policy violations during HTML parsing.
		name := a.bundle.CSPDiagnostics()
		fmt.Fprintf(&head, `<script src="%s" integrity="%s"%s></script>`, html.EscapeString(a.bundle.URL(a.prefix, name)), a.bundle.Integrity(name), nonce)
	}
	static := document && !a.development && props.Head == nil && scope.StaticLayout()
	preload := func(name string) {
		if seen[name] {
			return
		}
		fmt.Fprintf(&head, `<link rel="modulepreload" href="%s" integrity="%s"%s>`, html.EscapeString(a.bundle.URL(a.prefix, name)), a.bundle.Integrity(name), nonce)
		seen[name] = true
	}
	if !static {
		preload(a.bundle.Runtime())
	}
	for _, id := range ids {
		resource := a.bundle.Resource(id)
		if !static && len(resource.JS) > 0 {
			// The manifest lists static imports before the component entry.
			preload(resource.JS[len(resource.JS)-1])
		}
		for _, name := range resource.CSS {
			if !seen[name] {
				fmt.Fprintf(&head, `<link rel="stylesheet" href="%s" integrity="%s"%s>`, html.EscapeString(a.bundle.URL(a.prefix, name)), a.bundle.Integrity(name), nonce)
				seen[name] = true
			}
		}
	}
	styles, err := manager.Styles(props.Nonce, ids)
	if err != nil {
		return nil, err
	}
	head.Write(styles)
	head.Write(scope.StyleElements(props.Nonce))
	head.Write(customHead.Bytes())
	transport := protocol.Transport{Headers: props.Transport.Headers, Credentials: props.Transport.Credentials}
	if transport.Headers == nil {
		transport.Headers = map[string]string{}
	}
	if transport.Credentials == "" {
		transport.Credentials = "same-origin"
	}
	for key, value := range transport.Headers {
		if strings.EqualFold(key, "content-type") || strings.ContainsAny(key+value, "\r\n") {
			return nil, fmt.Errorf("antgo: invalid transport header %q", key)
		}
	}
	if static {
		return &PreparedPage{head: head.Bytes(), body: bodyHTML.Bytes()}, nil
	}
	runtime := protocol.ThemeRuntime{Algorithms: a.algorithms.Algorithms(), Stamp: a.algorithms.Stamp()}
	if a.themeEndpoint != "" {
		runtime.Endpoint = &a.themeEndpoint
	}
	configuration := protocol.PageConfig{Development: &a.development, Protocol: protocol.Version, Build: a.bundle.Build(), Scope: scope.ID, Resources: ids, Models: scope.Models(), Transport: transport, AssetPrefix: a.prefix, Themes: manager.All(), ThemeRuntime: runtime, SemanticRuntime: semanticstyles.Runtime(a.semantics), ContentRuntime: contents.Runtime(a.contents)}
	data, err := protocol.Marshal("PageConfig", configuration)
	if err != nil {
		return nil, err
	}
	var scripts bytes.Buffer
	scripts.Grow(len(data) + 256)
	fmt.Fprintf(&scripts, `<script type="application/json" id="antgo-config"%s>`, nonce)
	scripts.Write(data)
	fmt.Fprintf(&scripts, `</script><script type="module" src="%s"%s></script>`, html.EscapeString(a.bundle.URL(a.prefix, a.bundle.Runtime())), nonce)
	devwarning.Publish(ctx)
	return &PreparedPage{head: head.Bytes(), body: bodyHTML.Bytes(), scripts: scripts.Bytes()}, nil
}

func (a *App) Document(props PageProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx, merged := render.Children(ctx, children)
		page, err := a.prepare(ctx, props, render.Group(merged...), true)
		if err != nil {
			return err
		}
		lang := props.Lang
		if lang == "" {
			lang = "en"
		}
		var out bytes.Buffer
		out.Grow(len(page.head) + len(page.body) + len(page.scripts) + 128)
		fmt.Fprintf(&out, `<!doctype html><html lang="%s"><head>`, html.EscapeString(lang))
		out.Write(page.head)
		out.WriteString("</head><body>")
		out.Write(page.body)
		out.Write(page.scripts)
		out.WriteString("</body></html>")
		_, err = w.Write(out.Bytes())
		return err
	})
}
