// Package render holds request-local rendering state. It never imports public components.
package render

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"maps"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/ssreval"
	"github.com/haokejie/antgo-ui/key"
)

type contextKey struct{}
type applicationKey struct{}
type themeKey struct{}
type Application struct {
	Build           string
	Prefix          string
	Bundle          *assets.Bundle
	Restore         func(context.Context, protocol.Envelope) (context.Context, error)
	FragmentContext func(context.Context, string) (context.Context, error)
	FragmentThemes  func(context.Context, string) ([]protocol.ThemeScope, error)
	RootContext     func(context.Context) (context.Context, error)
}

// RootContext selects the page's root configuration for a static service.
func RootContext(ctx context.Context) (context.Context, error) {
	application, err := ApplicationFrom(ctx)
	if err != nil {
		return ctx, err
	}
	if application.RootContext == nil {
		return ctx, fmt.Errorf("antgo: missing root configuration runtime")
	}
	return application.RootContext(templ.ClearChildren(ctx))
}

func WithTheme(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, themeKey{}, id)
}
func ThemeID(ctx context.Context) (string, error) {
	id, _ := ctx.Value(themeKey{}).(string)
	if id == "" {
		return "", fmt.Errorf("antgo: missing theme context")
	}
	return id, nil
}

type regionKey struct{}
type idNamespaceKey struct{}
type idNamespaceScope struct {
	name    string
	counter int
	region  *regionScope
}
type fragmentKey struct{}
type regionScope struct {
	id      string
	counter int
	parent  *regionScope
}

func WithRegion(ctx context.Context, id string) context.Context {
	parent, _ := ctx.Value(regionKey{}).(*regionScope)
	return context.WithValue(ctx, regionKey{}, &regionScope{id: id, parent: parent})
}

// WithIDNamespace allocates a content source's automatic IDs independently of
// surrounding render order. It does not create a Region or change ownership.
// A real nested Region starts its own normal identity boundary.
func WithIDNamespace(ctx context.Context, name string) context.Context {
	region, _ := ctx.Value(regionKey{}).(*regionScope)
	return context.WithValue(ctx, idNamespaceKey{}, &idNamespaceScope{name: name, region: region})
}

// The outbound fragment owns all new scopes, including those in nested Regions.
func WithFragment(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, fragmentKey{}, id)
}
func FragmentID(ctx context.Context) string {
	id, _ := ctx.Value(fragmentKey{}).(string)
	return id
}

// WithIdentityFrom keeps IDs and model registration at their render callsite,
// independently of a captured presentation/Provider context. Share the current
// region counter; a nil source also clears a captured outer Region identity.
func WithIdentityFrom(ctx, callsite context.Context) context.Context {
	region, _ := callsite.Value(regionKey{}).(*regionScope)
	namespace, _ := callsite.Value(idNamespaceKey{}).(*idNamespaceScope)
	ctx = context.WithValue(WithFragment(ctx, FragmentID(callsite)), regionKey{}, region)
	return context.WithValue(ctx, idNamespaceKey{}, namespace)
}

func RegionID(ctx context.Context) string {
	if region, ok := ctx.Value(regionKey{}).(*regionScope); ok && region != nil {
		return region.id
	}
	return ""
}

// WithinRegion also recognizes nested Regions owned by the requested boundary.
func WithinRegion(ctx context.Context, id string) bool {
	for region, _ := ctx.Value(regionKey{}).(*regionScope); region != nil; region = region.parent {
		if region.id == id {
			return true
		}
	}
	return false
}

func StateKey(id string, value key.Value) string {
	if value.IsSet() {
		return "key-" + identityHash(value.Canonical())
	}
	if id != "" {
		return "id-" + id
	}
	return ""
}
func identityHash(value string) string {
	digest := sha256.Sum256([]byte(value))
	return hex.EncodeToString(digest[:16])
}

func WithApplication(ctx context.Context, application Application) context.Context {
	return context.WithValue(ctx, applicationKey{}, application)
}
func ApplicationFrom(ctx context.Context) (Application, error) {
	application, ok := ctx.Value(applicationKey{}).(Application)
	if !ok {
		return Application{}, fmt.Errorf("antgo: event endpoint requires App.EventHandler")
	}
	return application, nil
}

// Scope is owned by one render call, never by an App or a global registry.
type Scope struct {
	instant        time.Time
	projections    sync.Map
	ID             string
	resources      []string
	interactive    bool
	ids            map[string]struct{}
	models         map[string]registeredModel
	modelOrder     []string
	modelRegions   map[string]map[string]bool
	counter        int
	styles         []componentStyle
	sharedStyles   map[string]int
	profiles       map[string][]byte
	deferredStyles int
	rootContent    map[string]templ.Component
	rootOrder      []string
}
type registeredModel struct {
	owner any
	value protocol.Model
}

func NewScope() *Scope {
	return &Scope{instant: time.Now(), ID: "page-" + rand.Text(), ids: make(map[string]struct{}), models: make(map[string]registeredModel), modelRegions: make(map[string]map[string]bool)}
}

// RequireRootContent registers a page-local service once. Its content is rendered
// later in the App root context, independently of the action's declaration site.
func (s *Scope) RequireRootContent(name string, child templ.Component) {
	if s.rootContent == nil {
		s.rootContent = make(map[string]templ.Component)
	}
	if _, exists := s.rootContent[name]; !exists {
		s.rootContent[name] = child
		s.rootOrder = append(s.rootOrder, name)
	}
}

// RootContent returns the request-owned service registered under name.
func (s *Scope) RootContent(name string) (templ.Component, bool) {
	child, exists := s.rootContent[name]
	return child, exists
}

func (s *Scope) RenderRootContents(ctx context.Context, w io.Writer) error {
	for index := 0; index < len(s.rootOrder); index++ {
		if index >= 64 {
			return fmt.Errorf("antgo: root content registration limit")
		}
		child := s.rootContent[s.rootOrder[index]]
		if child == nil {
			return fmt.Errorf("antgo: missing root content %q", s.rootOrder[index])
		}
		if err := child.Render(templ.ClearChildren(ctx), w); err != nil {
			return err
		}
	}
	return nil
}
func (s *Scope) InstanceID(ctx context.Context, id, prefix string, value key.Value) (string, error) {
	id = s.Identity(ctx, id, prefix, value)
	if forwarded, ok := ctx.Value(forwardedIdentityKey{}).(*forwardedIdentity); ok && forwarded.id == id {
		if forwarded.consumed {
			return id, fmt.Errorf("antgo: duplicate forwarded ID %q", id)
		}
		forwarded.consumed = true
		return id, nil
	}
	return id, s.ClaimID(id)
}
func (s *Scope) Identity(ctx context.Context, id, prefix string, value key.Value) string {
	if id == "" {
		namespace := "page"
		var ordinal int
		region, _ := ctx.Value(regionKey{}).(*regionScope)
		if local, _ := ctx.Value(idNamespaceKey{}).(*idNamespaceScope); local != nil && local.region == region {
			namespace = local.name
			local.counter++
			ordinal = local.counter
		} else if region != nil {
			namespace = region.id
			region.counter++
			ordinal = region.counter
		} else {
			s.counter++
			ordinal = s.counter
		}
		name := fmt.Sprint(ordinal)
		if value.IsSet() {
			name = StateKey("", value)
		}
		id = fmt.Sprintf("antgo-%s-%s-%s", identityHash(namespace), prefix, name)
	}
	return id
}
func (s *Scope) RegisterModel(ctx context.Context, owner any, model protocol.Model) error {
	if model.Name == "" || strings.ContainsAny(model.Name, " \t\r\n\x00") {
		return fmt.Errorf("antgo: invalid model name %q", model.Name)
	}
	for region, _ := ctx.Value(regionKey{}).(*regionScope); region != nil; region = region.parent {
		if s.modelRegions[region.id] == nil {
			s.modelRegions[region.id] = make(map[string]bool)
		}
		s.modelRegions[region.id][model.Name] = true
	}
	if registered, exists := s.models[model.Name]; exists {
		if registered.owner != owner {
			return fmt.Errorf("antgo: duplicate model name %q", model.Name)
		}
		return nil
	}
	s.models[model.Name] = registeredModel{owner: owner, value: model}
	s.modelOrder = append(s.modelOrder, model.Name)
	return nil
}
func (s *Scope) RegionModels(id string) []protocol.Model {
	models := make([]protocol.Model, 0)
	for _, name := range s.modelOrder {
		if s.modelRegions[id][name] {
			models = append(models, s.models[name].value)
		}
	}
	return models
}
func (s *Scope) Models() []protocol.Model {
	models := make([]protocol.Model, 0, len(s.models))
	for _, name := range s.modelOrder {
		models = append(models, s.models[name].value)
	}
	return models
}

// Model returns the request's canonical descriptor after declared field defaults.
func (s *Scope) Model(name string) (protocol.Model, error) {
	model, ok := s.models[name]
	if !ok {
		return protocol.Model{}, fmt.Errorf("antgo: unknown model %q", name)
	}
	return model.value, nil
}

// SetModelInitial changes only this render's snapshot, never the Ref definition.
func (s *Scope) SetModelInitial(name string, initial json.RawMessage) error {
	model, ok := s.models[name]
	if !ok {
		return fmt.Errorf("antgo: unknown model %q", name)
	}
	if err := codec.Validate(model.value.Codec, initial); err != nil {
		return err
	}
	model.value.Initial = append(json.RawMessage{}, initial...)
	s.models[name] = model
	return nil
}

// Memoize shares successful immutable results within one render. Callers use
// a private key type that includes every input to their projection. Overlapping
// calls can compute independently so callbacks never hold a shared lock.
func Memoize[K comparable, V any](s *Scope, key K, compute func() (V, error)) (V, error) {
	type projectionKey struct{ input K }
	keyID := projectionKey{input: key}
	type entry struct{ value V }
	if hit, ok := s.projections.Load(keyID); ok {
		return hit.(entry).value, nil
	}
	result, err := compute()
	if err != nil {
		return result, err
	}
	stored, _ := s.projections.LoadOrStore(keyID, entry{result})
	return stored.(entry).value, nil
}

// Instant is the shared reference instant for implicit clocks in this render.
// Each date component still applies its own explicit Now, zone or offset.
func (s *Scope) Instant() time.Time { return s.instant }

func WithScope(ctx context.Context, scope *Scope) context.Context {
	return context.WithValue(ssreval.WithRender(ctx), contextKey{}, scope)
}
func FromContext(ctx context.Context) (*Scope, error) {
	s, ok := ctx.Value(contextKey{}).(*Scope)
	if !ok {
		return nil, fmt.Errorf("antgo: component requires Document or Prepare context")
	}
	return s, nil
}
func (s *Scope) Require(id string) {
	s.interactive = true
	s.RequireLayout(id)
}

// RequireLayout records a resource whose SSR output can stand alone if the
// entire document is static. Mixed pages still hydrate every component.
func (s *Scope) RequireLayout(id string) {
	if !slices.Contains(s.resources, id) {
		s.resources = append(s.resources, id)
	}
}
func (s *Scope) StaticLayout() bool {
	return !s.interactive && len(s.models) == 0 && len(s.resources) > 1
}

func (s *Scope) Resources() []string { return slices.Clone(s.resources) }
func (s *Scope) ClaimID(id string) error {
	if id == "" {
		return nil
	}
	if strings.ContainsAny(id, " \t\n\r\x00") {
		return fmt.Errorf("antgo: invalid ID %q", id)
	}
	if _, exists := s.ids[id]; exists {
		return fmt.Errorf("antgo: duplicate ID %q", id)
	}
	s.ids[id] = struct{}{}
	return nil
}

// Children consumes templ's context children exactly once at each public boundary.
func Children(ctx context.Context, explicit []templ.Component) (context.Context, []templ.Component) {
	children := slices.Clone(explicit)
	if child := templ.GetChildren(ctx); child != nil {
		children = append(children, child)
	}
	return templ.ClearChildren(ctx), children
}

func Group(children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		for _, child := range children {
			if child != nil {
				if err := child.Render(ctx, w); err != nil {
					return err
				}
			}
		}
		return nil
	})
}

var attrName = regexp.MustCompile(`^[A-Za-z_:][A-Za-z0-9_.:-]*$`)

// Attributes rejects event handlers and owned attributes instead of silently overriding them.
func Attributes(attrs templ.Attributes, reserved ...string) error {
	return attributes(attrs, false, reserved...)
}

// NativeAttributes validates and snapshots a library-prepared native root,
// including reserved metadata. URL attributes use templ's safe URL policy;
// invalid values are errors rather than a silently substituted URL.
func NativeAttributes(attrs templ.Attributes) (templ.Attributes, error) {
	if err := attributes(attrs, true, "style"); err != nil {
		return nil, err
	}
	result := maps.Clone(attrs)
	for name, value := range attrs {
		lower := strings.ToLower(name)
		// ARIA/data attributes are string-valued, including explicit false. templ's
		// general boolean-attribute shorthand would otherwise omit or empty them.
		if strings.HasPrefix(lower, "aria-") || (strings.HasPrefix(lower, "data-") && !strings.HasPrefix(lower, "data-antgo-")) {
			v := reflect.ValueOf(value)
			if v.IsValid() && v.Kind() == reflect.Pointer && v.Type().Elem().Kind() == reflect.Bool && !v.IsNil() {
				v = v.Elem()
			}
			if v.IsValid() && v.Kind() == reflect.Bool {
				result[name] = fmt.Sprint(v.Bool())
				continue
			}
		}
		switch lower {
		case "href", "src", "action", "formaction", "xlink:href", "cite", "poster", "background", "longdesc", "manifest":
		default:
			continue
		}
		if value == nil {
			continue
		}
		if conditional, ok := value.(templ.KeyValue[string, bool]); ok {
			if !conditional.Value {
				delete(result, name)
				continue
			}
			value = conditional.Key
		}
		v := reflect.ValueOf(value)
		if v.Kind() == reflect.Pointer && (v.Type().Elem().Kind() == reflect.String || v.Type().Elem().Kind() == reflect.Bool) {
			if v.IsNil() {
				continue
			}
			v = v.Elem()
		}
		if v.Kind() == reflect.Bool && !v.Bool() {
			delete(result, name)
			continue
		}
		if v.Kind() != reflect.String {
			return nil, fmt.Errorf("antgo: URL attribute %q requires a string", name)
		}
		text := v.String()
		if strings.ContainsAny(text, "\x00\r\n\t") || templ.URL(text) == templ.FailedSanitizationURL {
			return nil, fmt.Errorf("antgo: unsafe URL attribute %q", name)
		}
		// Dynamic templ attributes otherwise omit named strings such as SafeURL.
		result[name] = text
	}
	return result, nil
}
func attributes(attrs templ.Attributes, managed bool, reserved ...string) error {
	for name := range attrs {
		lower := strings.ToLower(name)
		if !attrName.MatchString(name) || strings.HasPrefix(lower, "on") || !managed && strings.HasPrefix(lower, "data-antgo") || slices.Contains(reserved, lower) {
			return fmt.Errorf("antgo: attribute %q is invalid or owned by the component", name)
		}
	}
	return nil
}

// componentStyle is request-local; style elements are emitted only in document head.
type componentStyle struct {
	id, owner, css string
	deferred       bool
}

func (s *Scope) RegisterStyle(id, owner, css string) error {
	if css == "" {
		return nil
	}
	if err := s.ClaimID(id); err != nil {
		return err
	}
	if owner == "" {
		if s.sharedStyles == nil {
			s.sharedStyles = make(map[string]int)
		}
		s.sharedStyles[id] = len(s.styles)
	}
	s.styles = append(s.styles, componentStyle{id: id, owner: owner, css: css, deferred: s.deferredStyles > 0})
	return nil
}

// RegisterSharedStyle collects one immutable structural hook per prefix.
func (s *Scope) RegisterSharedStyle(id, css string) error {
	if index, ok := s.sharedStyles[id]; ok && s.styles[index].css != css {
		return fmt.Errorf("antgo: shared style conflict")
	}
	return s.RequireSharedStyle(id, func() string { return css })
}

// RequireSharedStyle expands a structural template once per render. The ID
// includes every template argument. A visible use promotes a deferred sheet.
func (s *Scope) RequireSharedStyle(id string, build func() string) error {
	if index, ok := s.sharedStyles[id]; ok {
		if !s.StylesDeferred() {
			s.styles[index].deferred = false
		}
		return nil
	}
	return s.RegisterStyle(id, "", build())
}

func (s *Scope) StyleElements(nonce string) []byte {
	var out strings.Builder
	for _, style := range s.styles {
		if style.deferred {
			continue
		}
		if style.owner == "" {
			fmt.Fprintf(&out, `<style id="%s" data-antgo-shared-style="%s" nonce="%s">%s</style>`, html.EscapeString(style.id), html.EscapeString(style.id), html.EscapeString(nonce), style.css)
		} else {
			fmt.Fprintf(&out, `<style id="%s" data-antgo-component-style="%s" nonce="%s">%s</style>`, html.EscapeString(style.id), html.EscapeString(style.owner), html.EscapeString(nonce), style.css)
		}
	}
	return []byte(out.String())
}

// StyleProfile captures first-use structural inputs for this render, matching
// stylesheet caches whose numeric media queries cannot become CSS variables.
func (s *Scope) StyleProfile(id string, initial []byte) []byte {
	if s.profiles == nil {
		s.profiles = map[string][]byte{}
	}
	if previous, ok := s.profiles[id]; ok {
		return slices.Clone(previous)
	}
	if s.deferredStyles > 0 {
		return slices.Clone(initial)
	}
	s.profiles[id] = slices.Clone(initial)
	return slices.Clone(initial)
}

// DeferStyles prepares one explicit finite content branch without publishing its
// component sheets or first-use numeric style profiles. IDs/models/resources
// remain checked and declared; clients mount through the ordinary runtime.
// StylesDeferred reports explicit finite-content preparation, before its actual activation.
func (s *Scope) StylesDeferred() bool { return s.deferredStyles > 0 }
func (s *Scope) DeferStyles() func()  { s.deferredStyles++; return func() { s.deferredStyles-- } }
