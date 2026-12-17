package image_test

import (
	"bytes"
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	image "github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func prepareImageSSR(t *testing.T, component templ.Component) (*antgo.PreparedPage, string, string, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body, head, scripts bytes.Buffer
	for _, part := range []struct {
		component templ.Component
		output    *bytes.Buffer
	}{{page.Body(), &body}, {page.Head(), &head}, {page.Scripts(), &scripts}} {
		if err := part.component.Render(t.Context(), part.output); err != nil {
			t.Fatal(err)
		}
	}
	return page, body.String(), head.String(), scripts.String()
}

var imageTag = regexp.MustCompile(`<([A-Za-z][A-Za-z0-9:-]*)\b[^>]*>`)
var imageAttribute = regexp.MustCompile(`([A-Za-z_:][A-Za-z0-9_:.-]*)(?:="([^"]*)")?`)

func imageAttrs(raw, tag string) map[string]string {
	attrs := map[string]string{}
	for _, match := range imageAttribute.FindAllStringSubmatch(raw[len(tag)+1:], -1) {
		attrs[match[1]] = html.UnescapeString(match[2])
	}
	return attrs
}
func imageController(t *testing.T, body, id string) (string, map[string]string, protocol.ImageConfig) {
	t.Helper()
	for _, match := range imageTag.FindAllStringSubmatch(body, -1) {
		attrs := imageAttrs(match[0], match[1])
		if attrs["id"] == id && attrs["data-antgo-component"] == "image" {
			wire, err := protocol.Decode[protocol.ImageConfig]("ImageConfig", []byte(attrs["data-antgo-props"]))
			if err != nil {
				t.Fatal(err)
			}
			return match[1], attrs, wire
		}
	}
	t.Fatal("missing actual Image controller", id)
	return "", nil, protocol.ImageConfig{}
}
func imageResources(t *testing.T, scripts string) []string {
	t.Helper()
	match := regexp.MustCompile(`<script\b[^>]*id="antgo-config"[^>]*>([\s\S]*?)</script>`).FindStringSubmatch(scripts)
	if len(match) != 2 {
		t.Fatal("missing page bootstrap")
	}
	wire, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(match[1]))
	if err != nil {
		t.Fatal(err)
	}
	return wire.Resources
}

func TestImageSSRPreparesGoRolesOnceAndCollectsAdoptedOrigins(t *testing.T) {
	calls := map[string]int{}
	view := func(name, part string, child templ.Component) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls[name]++
			owner, actual, ok := image.ContentRole(ctx)
			if !ok || owner != "image-once" || actual != part {
				t.Fatal("wrong content role", name, owner, actual, ok)
			}
			return child.Render(ctx, w)
		}))
	}
	component := image.New(image.Props{ID: "image-once", Src: "thumb.svg", Alt: option.Some("Thumbnail"), Width: 160, Height: 100,
		Placeholder: view("placeholder", "placeholder", antgo.Text("Loading source")),
		Preview: image.Preview{Open: option.Some(true), Src: option.Some("preview.svg"), Cover: view("cover", "cover", antgo.Text("Open image")), CloseIcon: view("close", "preview.close", antgo.Text("Close image")),
			ImageRender: func(info image.RenderInfo) content.Node {
				calls["image factory"]++
				if info.Image.Src != "preview.svg" {
					t.Fatal("ImageRender did not receive preview source", info.Image)
				}
				return view("image wrapper", "preview.image", element.New("section", element.Props{Attrs: templ.Attributes{"data-test-role": "preview-image"}}, info.Origin.Component(), input.New(input.Props{ID: "image-preview-note", DefaultValue: option.Some("draft")})))
			},
			ActionsRender: func(info image.ActionsInfo) content.Node {
				calls["actions factory"]++
				return view("actions wrapper", "preview.actions", element.New("aside", element.Props{Attrs: templ.Attributes{"data-test-role": "preview-actions"}}, info.Origin.Component()))
			},
		},
	})
	page, body, head, scripts := prepareImageSSR(t, component)
	for _, name := range []string{"placeholder", "cover", "close", "image factory", "image wrapper", "actions factory", "actions wrapper"} {
		if calls[name] != 1 {
			t.Fatal("Go role rendered more than once or was not prepared", name, calls[name])
		}
	}
	if strings.Count(body, `id="image-preview-note"`) != 1 || strings.Count(body, `data-antgo-image-preview-img="image-once"`) != 1 || strings.Count(body, `data-test-role="preview-actions"`) != 1 || strings.Contains(body, `role="dialog"`) {
		t.Fatal("preview Go roles were duplicated or incorrectly exposed as a live SSR portal")
	}
	_, attrs, wire := imageController(t, body, "image-once")
	if !wire.Preview || !wire.Open || !wire.CustomImage || !wire.CustomActions || !slices.Contains(strings.Fields(attrs["class"]), "ant-image-css-var") {
		t.Fatal("normal Image native carrier or static renderer contract changed", wire)
	}
	for _, name := range []string{"image", "input"} {
		if !slices.Contains(imageResources(t, scripts), name) {
			t.Fatal("missing actual child resource", name)
		}
	}
	if strings.Contains(body, ` style="`) || !strings.Contains(head, "antImageInkFlow1") {
		t.Fatal("Image structural resources bypassed their CSP style authority")
	}
	if err := antgo.Group(page.Head(), page.Body(), page.Scripts(), page.Body()).Render(t.Context(), io.Discard); err != nil {
		t.Fatal(err)
	}
	for name, count := range calls {
		if count != 1 {
			t.Fatal("prepared page re-executed business content", name, count)
		}
	}
}

func TestImageSSRGroupIsTransparentAndProgressUsesItsOwnDOM(t *testing.T) {
	calls := 0
	progress := image.New(image.Props{ID: "image-progress", Src: "ignored.svg", Class: "ordinary-class", Attrs: templ.Attributes{"data-business": "not-forwarded"}, Width: 180, Height: 120,
		ClassNames: semantic.ClassNames{"placeholder.progress.root": "not-native-root", "placeholder.progress.content": "not-native-content", "placeholder.progress.rail": "not-native-rail", "placeholder.progress.indicator": "not-native-indicator"},
		Styles:     semantic.Styles{"placeholder.progress.root": {"opacity": "0.7"}, "placeholder.progress.content": {"letter-spacing": "1px"}, "placeholder.progress.rail": {"margin-top": "9px"}, "placeholder.progress.indicator": {"text-decoration": "underline"}},
		Placeholder: image.Placeholder{Progress: &image.Progress{Percent: option.Some(46.6), Render: func(info image.ProgressInfo) content.Node {
			calls++
			if info.Percent == nil || *info.Percent != 47 {
				t.Fatal("progress renderer received an unnormalized percent", info.Percent)
			}
			return content.View(element.New("section", element.Props{Attrs: templ.Attributes{"data-progress-origin": "once"}}, info.Origin.Component()))
		}}},
	})
	_, body, head, scripts := prepareImageSSR(t, image.PreviewGroup(image.GroupProps{ID: "image-group", Items: []image.GroupItem{}},
		element.New("span", element.Props{Attrs: templ.Attributes{"data-group-child": "real"}}, image.New(image.Props{ID: "image-child", Src: "child.svg"}), progress)))
	tag, _, group := imageController(t, body, "image-group")
	if tag != "template" || group.Kind != "group" || !group.ItemsDeclared || len(group.Items) != 0 || strings.Contains(body, `<div id="image-group"`) {
		t.Fatal("PreviewGroup added a visible wrapper or lost its explicit empty source", tag, group)
	}
	_, _, child := imageController(t, body, "image-child")
	_, _, loading := imageController(t, body, "image-progress")
	if child.GroupId == nil || *child.GroupId != "image-group" || loading.Kind != "progress" || loading.GroupId != nil || loading.Preview || calls != 1 {
		t.Fatal("progress was registered as a group image or rendered incorrectly", child.GroupId, loading, calls)
	}
	var attrs map[string]string
	for _, match := range imageTag.FindAllStringSubmatch(body, -1) {
		a := imageAttrs(match[0], match[1])
		if a["data-antgo-image-progress"] == "image-progress" && match[1] == "div" {
			attrs = a
		}
		for _, name := range []string{"not-native-root", "not-native-content", "not-native-rail", "not-native-indicator"} {
			if slices.Contains(strings.Fields(a["class"]), name) {
				t.Fatal("Go added a nested progress class dropped by fixed public Image", name)
			}
		}
		if a["data-antgo-image-img"] == "image-progress" {
			t.Fatal("dedicated progress rendered an img")
		}
	}
	if attrs == nil || attrs["id"] != "" || attrs["data-business"] != "" || attrs["role"] != "progressbar" || attrs["aria-valuenow"] != "47" || attrs["aria-label"] != "47%" || !slices.Contains(strings.Fields(attrs["class"]), "ant-image-css-var") {
		t.Fatal("dedicated progress root diverged from native DOM", attrs)
	}
	for _, declaration := range []string{"opacity:0.7", "letter-spacing:1px", "margin-top:9px", "text-decoration:underline", "--progress-percent:47%"} {
		if !strings.Contains(head, declaration) {
			t.Fatal("native progress Style or private percent missing", declaration)
		}
	}
	if slices.Contains(imageResources(t, scripts), "progress") {
		t.Fatal("Image progress was replaced by public Progress")
	}
}

func TestImageSSRNullishFallbackAndCoverPresenceFollowNative(t *testing.T) {
	component := config.Provider(config.Props{Image: &config.ImageConfig{Fallback: option.Some("inherited.svg")}}, antgo.Group(
		image.New(image.Props{ID: "image-cover-zero", Src: "source.svg", Fallback: option.Null[string](), Preview: image.Preview{Cover: content.Number(0)}}),
		image.New(image.Props{ID: "image-cover-false", Src: "source.svg", Preview: image.Preview{Cover: content.Bool(false)}}),
	))
	_, body, _, _ := prepareImageSSR(t, component)
	_, _, zero := imageController(t, body, "image-cover-zero")
	_, _, hidden := imageController(t, body, "image-cover-false")
	if zero.Fallback == nil || *zero.Fallback != "inherited.svg" || !zero.Cover || hidden.Cover {
		t.Fatal("nullish fallback or zero/false cover presence changed", zero.Fallback, zero.Cover, hidden.Cover)
	}
	if !strings.Contains(body, `>0</div>`) {
		t.Fatal("native numeric-zero cover did not render its text")
	}
}

func TestImageSSRUnsupportedDynamicCountAndDuplicateOriginFailClearly(t *testing.T) {
	for _, kind := range []string{"count", "duplicate origin"} {
		t.Run(kind, func(t *testing.T) {
			calls := 0
			var component templ.Component
			want := "more than once"
			if kind == "count" {
				component = image.PreviewGroup(image.GroupProps{ID: "image-invalid", Preview: image.GroupPreview{CountRender: func(float64, float64) content.Node { calls++; return content.Text("not static") }}}, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
				want = "explicit renderer"
			} else {
				component = image.New(image.Props{ID: "image-invalid", Src: "source.svg", Preview: image.Preview{ImageRender: func(info image.RenderInfo) content.Node {
					return content.View(antgo.Group(info.Origin.Component(), info.Origin.Component()))
				}}})
			}
			app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
			if err != nil {
				t.Fatal(err)
			}
			_, err = app.Prepare(t.Context(), antgo.PageProps{}, component)
			if err == nil || !strings.Contains(err.Error(), want) || calls != 0 {
				t.Fatal("invalid renderer silently succeeded or executed unsupported business content", err, calls)
			}
		})
	}
}

func TestImageSSRProgressNonfiniteAndAbsentPercentRemainIndeterminate(t *testing.T) {
	calls := 0
	var children []templ.Component
	for i, percent := range []option.Value[float64]{{}, option.Some(math.NaN()), option.Some(math.Inf(1)), option.Some(math.Inf(-1))} {
		id := "image-indeterminate-" + string(rune('0'+i))
		children = append(children, image.New(image.Props{ID: id, Placeholder: image.Placeholder{Progress: &image.Progress{Percent: percent, Render: func(info image.ProgressInfo) content.Node {
			calls++
			if info.Percent != nil {
				t.Fatal("absent/nonfinite percent reached the renderer as a numeric value", *info.Percent)
			}
			return content.Text("pending")
		}}}}))
	}
	_, body, _, _ := prepareImageSSR(t, antgo.Group(children...))
	if calls != 4 {
		t.Fatal("indeterminate renderer did not execute once per actual source", calls)
	}
	for i := range 4 {
		id := "image-indeterminate-" + string(rune('0'+i))
		_, _, wire := imageController(t, body, id)
		if wire.ProgressPercent != nil {
			t.Fatal("nonfinite percent escaped into the finite protocol", id, wire.ProgressPercent)
		}
	}
	if strings.Count(body, `aria-busy="true"`) != 4 || strings.Count(body, `role="status"`) != 4 || strings.Contains(body, `role="progressbar"`) || strings.Contains(body, `aria-valuenow=`) {
		t.Fatal("indeterminate Image progress did not retain its accessible loading state")
	}
}

func TestImageSSROpenPresenceAndGroupSemanticBoundaries(t *testing.T) {
	t.Run("nullish alias and actual image attributes", func(t *testing.T) {
		_, body, _, _ := prepareImageSSR(t, antgo.Group(
			image.New(image.Props{ID: "image-open-alias", Src: "source.svg", Alt: option.Some("Open source"), RootClass: "caller-root", Attrs: templ.Attributes{"role": "link", "tabindex": nil, "aria-label": nil}, Style: semantic.Style{"display": "none"}, Preview: image.Preview{Open: option.Null[bool](), Visible: option.Some(true), RootClass: "preview-root"}}),
			image.New(image.Props{ID: "image-open-null", Src: "source.svg", Preview: image.Preview{Open: option.Null[bool](), Visible: option.Null[bool]()}}),
			image.New(image.Props{ID: "image-open-false", Src: "source.svg", Attrs: templ.Attributes{"tabindex": "-1", "aria-label": ""}, Style: semantic.Style{"display": "none"}, Styles: semantic.Styles{"cover": {"display": "block"}}, Preview: image.Preview{Open: option.Some(false), Visible: option.Some(true)}}),
		))
		_, attrs, alias := imageController(t, body, "image-open-alias")
		_, _, nulls := imageController(t, body, "image-open-null")
		_, explicitAttrs, explicit := imageController(t, body, "image-open-false")
		if !alias.Open || !alias.OpenControlled || nulls.Open || nulls.OpenControlled || explicit.Open || !explicit.OpenControlled {
			t.Fatal("Open ?? Visible lost nullish presence", alias.Open, alias.OpenControlled, nulls.Open, nulls.OpenControlled, explicit.Open, explicit.OpenControlled)
		}
		if attrs["role"] != "button" || attrs["tabindex"] != "0" || attrs["aria-label"] != "Open source" || explicitAttrs["tabindex"] != "-1" || explicitAttrs["aria-label"] != "" {
			t.Fatal("native canPreview attributes lost their override/nullish order", attrs, explicitAttrs)
		}
		if alias.PreviewRootClass != "caller-root" || alias.PreviewSemantics[0].ClassNames["root"] != "preview-root" {
			t.Fatal("ordinary RootClass and Preview.RootClass were conflated", alias.PreviewRootClass, alias.PreviewSemantics)
		}
		for _, item := range []struct {
			wire    protocol.ImageConfig
			display string
		}{{alias, "none"}, {explicit, "block"}} {
			for _, state := range item.wire.Semantics {
				found := false
				for _, style := range state.Styles {
					if style.Part == "cover" {
						found = true
						if style.Properties["display"] != item.display {
							t.Fatal("cover did not follow final image display then its own Style", style)
						}
					}
				}
				if !found {
					t.Fatal("missing actual cover semantic declaration")
				}
			}
		}
	})
	t.Run("bound open resolves both group states", func(t *testing.T) {
		local, inherited := []bool{}, []bool{}
		capture := func(states *[]bool) semantic.Resolver {
			return func(info semantic.Info) semantic.Slots {
				props, ok := info.Props.(image.GroupProps)
				if !ok {
					t.Fatal("group resolver received a different component", info.Props)
				}
				preview, ok := props.Preview.(image.GroupPreview)
				if !ok || !preview.Open.IsSet() || preview.Open.IsNull() {
					t.Fatal("group Bind omitted finite resolved Open", props.Preview)
				}
				*states = append(*states, preview.Open.Or(false))
				return semantic.Slots{}
			}
		}
		registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:image-group-open@1", Component: "Image", Resolve: capture(&inherited)})
		if err != nil {
			t.Fatal(err)
		}
		ref, err := registry.Ref("go:image-group-open@1")
		if err != nil {
			t.Fatal(err)
		}
		app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}, Semantics: registry})
		if err != nil {
			t.Fatal(err)
		}
		opened := state.New("image-group-open", false)
		component := config.Provider(config.Props{Image: &config.ImageConfig{Config: semantic.Config{Resolve: ref}}}, image.PreviewGroup(image.GroupProps{ID: "image-bound-group", ResolveSemantic: capture(&local), Preview: image.GroupPreview{Preview: image.Preview{Bind: state.Bind(opened), RootClass: "group-preview-root"}}}))
		page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
		if err != nil {
			t.Fatal(err)
		}
		var body bytes.Buffer
		if err := page.Body().Render(t.Context(), &body); err != nil {
			t.Fatal(err)
		}
		_, _, wire := imageController(t, body.String(), "image-bound-group")
		if !slices.Equal(local, []bool{false, true}) || !slices.Equal(inherited, []bool{false, true}) || !wire.OpenControlled || wire.Binding == nil || wire.PreviewRootClass != "" || wire.PreviewSemantics[0].ClassNames["root"] != "group-preview-root" {
			t.Fatal("group Open states or legacy RootClass alias changed", local, inherited, wire.PreviewRootClass)
		}
	})
	t.Run("dynamic current rejects Go resolution before business", func(t *testing.T) {
		for _, provider := range []bool{false, true} {
			calls := 0
			resolver := func(semantic.Info) semantic.Slots { calls++; return semantic.Slots{} }
			registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:image-group-current@1", Component: "Image", Resolve: resolver})
			if err != nil {
				t.Fatal(err)
			}
			ref, err := registry.Ref("go:image-group-current@1")
			if err != nil {
				t.Fatal(err)
			}
			current := state.New("image-group-current", 0.0)
			props := image.GroupProps{ID: "image-current-group", Preview: image.GroupPreview{BindCurrent: state.Bind(current)}}
			if !provider {
				props.ResolveSemantic = resolver
			}
			var component templ.Component = image.PreviewGroup(props, templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))
			if provider {
				component = config.Provider(config.Props{Image: &config.ImageConfig{Config: semantic.Config{Resolve: ref}}}, component)
			}
			app, err := antgo.New(antgo.Options{Development: true, Semantics: registry})
			if err != nil {
				t.Fatal(err)
			}
			_, err = app.Prepare(t.Context(), antgo.PageProps{}, component)
			if err == nil || !strings.Contains(err.Error(), "changing group current require an explicit dynamic source") || calls != 0 {
				t.Fatal("dynamic current executed stale Go resolver or children", provider, err, calls)
			}
		}
	})
}

func TestImageSSRCloseIconNullishInheritanceAndFalsePresence(t *testing.T) {
	cases := []struct {
		name     string
		icon     content.Node
		provider bool
		visible  bool
	}{
		{"empty", content.Text(""), false, true},
		{"zero", content.Number(0), false, true},
		{"local-null", content.Null(), false, true},
		{"provider-null", content.Null(), true, false},
		{"false", content.Bool(false), false, false},
	}
	var children []templ.Component
	for _, item := range cases {
		for _, group := range []bool{false, true} {
			id := "image-close-" + item.name
			if group {
				id += "-group"
			}
			preview := image.Preview{CloseIcon: item.icon}
			var component templ.Component = image.New(image.Props{ID: id, Src: "source.svg", Preview: preview})
			if group {
				component = image.PreviewGroup(image.GroupProps{ID: id, Preview: image.GroupPreview{Preview: preview}})
			}
			if item.provider {
				component = config.Provider(config.Props{Image: &config.ImageConfig{Preview: &config.ImagePreviewConfig{CloseIcon: content.Null()}}}, component)
			}
			children = append(children, component)
		}
	}
	_, body, _, _ := prepareImageSSR(t, antgo.Group(children...))
	for _, item := range cases {
		for _, suffix := range []string{"", "-group"} {
			id := "image-close-" + item.name + suffix
			_, _, wire := imageController(t, body, id)
			if wire.CloseIcon != item.visible {
				t.Fatal("close icon confused nullish inheritance with truthiness", id, wire.CloseIcon, item.visible)
			}
			if item.visible {
				found := false
				for _, slot := range regexp.MustCompile(`<template\b([^>]*)>([\s\S]*?)</template>`).FindAllStringSubmatch(body, -1) {
					attrs := imageAttrs("<template"+slot[1]+">", "template")
					if attrs["data-antgo-image-owner"] == id && attrs["data-antgo-image-slot"] == "close" {
						found = strings.Contains(slot[2], `data-icon="close"`)
					}
				}
				if !found {
					t.Fatal("empty/zero/null close icon lost the default icon source", id)
				}
			}
		}
	}
}

func TestPreviewGroupPreparesCurrentDependentSemantics(t *testing.T) {
	for _, provider := range []bool{false, true} {
		indices := []float64{}
		resolve := func(info semantic.Info) semantic.Slots {
			p := info.Props.(image.GroupProps)
			q := p.Preview.(image.GroupPreview)
			index, ok := q.Current.Get()
			if !ok {
				t.Fatal("missing projected Current")
			}
			indices = append(indices, index)
			return semantic.Slots{ClassNames: semantic.ClassNames{"popup.root": fmt.Sprintf("slide-%.0f", index)}}
		}
		registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:image-bound-items@1", Component: "Image", Resolve: resolve})
		if err != nil {
			t.Fatal(err)
		}
		ref, err := registry.Ref("go:image-bound-items@1")
		if err != nil {
			t.Fatal(err)
		}
		props := image.GroupProps{ID: "image-bound", Items: image.Sources("/a.svg", "/b.svg"), Preview: image.GroupPreview{BindCurrent: state.Bind(state.New("image-current", 1.0))}}
		if !provider {
			props.ResolveSemantic = resolve
		}
		node := image.PreviewGroup(props)
		if provider {
			node = config.Provider(config.Props{Image: &config.ImageConfig{Config: semantic.Config{Resolve: ref}}}, node)
		}
		app, err := antgo.New(antgo.Options{Semantics: registry})
		if err != nil {
			t.Fatal(err)
		}
		page, err := app.Prepare(t.Context(), antgo.PageProps{}, node)
		if err != nil {
			t.Fatal(err)
		}
		var buf bytes.Buffer
		if err = page.Body().Render(t.Context(), &buf); err != nil {
			t.Fatal(err)
		}
		_, _, wire := imageController(t, buf.String(), "image-bound")
		if !slices.Equal(indices, []float64{0, 0, 1, 1}) || len(wire.PreviewSemantics) != 4 {
			t.Fatal(indices, wire.PreviewSemantics)
		}
		for i, entry := range wire.PreviewSemantics {
			if entry.Key != fmt.Sprintf("%t:%d", i%2 == 1, i/2) || entry.ClassNames["root"] != fmt.Sprintf("slide-%d", i/2) {
				t.Fatal(entry)
			}
		}
	}
}

func TestImageRenderableZeroPlaceholder(t *testing.T) {
	for _, tc := range []struct {
		placeholder                content.Node
		custom, defaultPlaceholder bool
	}{
		{content.Number(0), true, false},
		{content.Text(""), false, false},
		{content.Bool(false), false, false},
		{content.Bool(true), false, true},
	} {
		_, body, _, _ := prepareImageSSR(t, image.New(image.Props{ID: "image-zero-placeholder", Src: "pending.svg", Placeholder: tc.placeholder}))
		_, _, wire := imageController(t, body, "image-zero-placeholder")
		if wire.CustomPlaceholder != tc.custom || wire.Placeholder != tc.defaultPlaceholder || strings.Contains(body, `data-antgo-image-placeholder="image-zero-placeholder">0</div>`) != tc.custom {
			t.Fatalf("placeholder %v: custom %v, default %v", tc.placeholder, wire.CustomPlaceholder, wire.Placeholder)
		}
	}
}

func TestLocalPreviewScaleStep(t *testing.T) {
	step := state.Bind(state.New("image-zoom-step", .75))
	view := func(preview image.Preview) templ.Component {
		return image.New(image.Props{ID: "preview-step", Src: "/item.png", Preview: preview})
	}
	_, body, _, _ := prepareImageSSR(t, view(image.Preview{BindScaleStep: step}))
	_, _, wire := imageController(t, body, "preview-step")
	if wire.ScaleStep != .75 || wire.ScaleStepBinding == nil || wire.ScaleStepBinding.Model != "image-zoom-step" {
		t.Fatal("missing initial scale step or binding", wire.ScaleStep, wire.ScaleStepBinding)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range []image.Preview{
		{BindScaleStep: step, ScaleStep: option.Some(1.)},
		{BindScaleStep: state.Bind(state.New("invalid-step", 0.))},
	} {
		if _, err := app.Prepare(t.Context(), antgo.PageProps{}, view(p)); err == nil {
			t.Fatal("invalid bound scale step accepted")
		}
	}
}
