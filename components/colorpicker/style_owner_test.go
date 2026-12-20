package colorpicker

import (
	"bytes"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"regexp"
	"strings"
	"testing"
)

func TestColorSSRSeparatesSemanticAndMutablePresentationStyles(t *testing.T) {
	color, err := Parse("#1677ff")
	if err != nil {
		t.Fatal(err)
	}
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	if err = New(Props{RenderMode: rendering.Server,
		ID:    "color-style-owner",
		Value: option.Some(color),
		Styles: semantic.Styles{
			"root":       {"padding": "4px"},
			"popup.root": {"color": "rgb(1, 2, 3)"},
		},
		ClassNames: semantic.ClassNames{"popup.root": "custom-popup"},
	}).Render(ctx, &output); err != nil {
		t.Fatal(err)
	}
	owner := "color-style-owner-root"
	head := string(scope.StyleElements("nonce"))
	css := func(id, expectedOwner string) string {
		t.Helper()
		pattern := `<style id="` + regexp.QuoteMeta(id) + `" data-antgo-component-style="` + regexp.QuoteMeta(expectedOwner) + `"[^>]*>(.*?)</style>`
		found := regexp.MustCompile(pattern).FindStringSubmatch(head)
		if len(found) != 2 {
			t.Fatalf("missing stylesheet %s", id)
		}
		return found[1]
	}
	canonical := css(semanticstyles.ID(owner), owner)
	if !strings.Contains(canonical, "padding:4px;") || strings.Contains(canonical, "popup.root") || strings.Contains(canonical, "rgb(1, 2, 3)") || strings.Contains(canonical, "data-antgo-colorpicker-owner") {
		t.Fatalf("canonical sheet contains another style owner's declarations: %s", canonical)
	}
	geometry := css(semanticstyles.ID(owner)+"-motion-colorpicker", owner+":motion:colorpicker")
	if !strings.Contains(geometry, `data-antgo-colorpicker-owner="color-style-owner"`) || strings.Contains(geometry, "data-antgo-semantic-owner") {
		t.Fatalf("mutable presentation sheet has the wrong owner: %s", geometry)
	}
}

func TestColorPopupContainerResolvesProviderAndLocalSemanticLayers(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:color-container@1", Component: "ColorPicker", Resolve: func(_ semantic.Info) semantic.Slots {
		return semantic.Slots{ClassNames: semantic.ClassNames{"popup.container": "context-panel"}, Styles: semantic.Styles{"popupOverlayInner": {"padding": "12px", "width": "395px"}, "popup.container": {"width": "400px", "margin": "5px"}}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:color-container@1")
	if err != nil {
		t.Fatal(err)
	}
	ctx := semanticstyles.WithRegistry(t.Context(), registry)
	p := Props{ResolveSemantic: func(info semantic.Info) semantic.Slots {
		width := "480px"
		if info.Props.(Props).Disabled.Or(false) {
			width = "440px"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"popup.container": "custom-panel"}, Styles: semantic.Styles{"popupOverlayInner": {"width": "450px", "color": "red"}, "popup.container": {"width": width}}}
	}}
	states, legacy, err := semanticStates(ctx, p, &semantic.Config{Resolve: ref})
	if err != nil {
		t.Fatal(err)
	}
	if len(states) != 2 || !legacy {
		t.Fatalf("expected both disabled states with deprecated styles, got %d, %v", len(states), legacy)
	}
	for _, state := range states {
		panel := stylePart(state, "popup.container")
		if state.ClassNames["popup.container"] != "context-panel custom-panel" || panel["padding"] != "12px" || panel["color"] != "red" || panel["width"] != map[string]string{"normal": "480px", "disabled": "440px"}[state.Key] || panel["margin"] != "" {
			t.Fatalf("wrong merged container declarations %+v, %+v", state.ClassNames, panel)
		}
		if len(stylePart(state, "popup.root")) != 0 || len(stylePart(state, "popupOverlayInner")) != 0 {
			t.Fatal("container styles escaped the container")
		}
	}
}

func TestColorPickerLegacyStyleWarnsOnlyInDevelopment(t *testing.T) {
	for _, dev := range []bool{true, false} {
		var messages []devwarning.Message
		ctx := devwarning.WithContext(render.WithScope(t.Context(), render.NewScope()), dev, func(m devwarning.Message) { messages = append(messages, m) })
		ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
		if err != nil {
			t.Fatal(err)
		}
		var out bytes.Buffer
		if err := New(Props{ID: "legacy-popup", Styles: semantic.Styles{"popupOverlayInner": {"padding": "12px"}}}).Render(ctx, &out); err != nil {
			t.Fatal(err)
		}
		devwarning.Publish(ctx)
		if !dev {
			if len(messages) != 0 || strings.Contains(out.String(), "styles.popupOverlayInner") {
				t.Fatal("production emitted a deprecated warning")
			}
			continue
		}
		if len(messages) != 1 || messages[0].Component != "ColorPicker" || !strings.Contains(messages[0].Message, "styles.popup.container") || !strings.Contains(out.String(), "styles.popupOverlayInner") {
			t.Fatalf("missing migration warning %v", messages)
		}
	}
}
