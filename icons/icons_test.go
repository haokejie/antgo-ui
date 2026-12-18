package icons_test

import (
	"bytes"
	"context"
	"math"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/semantic"
)

func prepare(t *testing.T, children ...templ.Component) (string, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	page, err := app.Prepare(ctx, antgo.PageProps{Nonce: "icon-test", Config: config.Props{IconPrefixCls: "demo-icon"}}, antgo.Group(children...))
	if err != nil {
		t.Fatal(err)
	}
	var head, body bytes.Buffer
	if err = page.Head().Render(ctx, &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	return head.String(), body.String()
}

func TestCatalog(t *testing.T) {
	names := icons.Names()
	if len(names) != 848 || !slices.IsSorted(names) {
		t.Fatalf("unexpected catalogue size/order: %d", len(names))
	}
	children := make([]templ.Component, 0, len(names))
	for i, name := range names {
		fn, ok := icons.Lookup(name)
		if !ok || i > 0 && name == names[i-1] {
			t.Fatal(name)
		}
		children = append(children, fn())
	}
	_, body := prepare(t, children...)
	for _, marker := range []string{"<svg ", `data-antgo-icon="`, `role="img"`, `data-icon="`, `aria-hidden="true"`} {
		if got := strings.Count(body, marker); got != len(names) {
			t.Fatalf("%s: %d", marker, got)
		}
	}
	for _, marker := range []string{"__PRIMARY__", "__SECONDARY__", "<script", "<style", "<use ", " style="} {
		if strings.Contains(body, marker) {
			t.Errorf("unexpected content %q", marker)
		}
	}
}

func TestIconStylesAndRenderer(t *testing.T) {
	props := icons.Props{Size: 22, Color: "red", Spin: true, Rotate: 30, Style: semantic.Style{"color": "purple"}, Class: "custom"}
	attrs := templ.Attributes{"class": "parent", "aria-label": "客服", "data-antgo-part": "slot"}
	head, body := prepare(t, icons.Renderer(icons.CustomerServiceOutlined, props)(attrs, nil), icons.CustomerServiceOutlined(props), icons.LoadingOutlined(), icons.Symbol("my-logo"))
	for _, marker := range []string{`class="demo-icon demo-icon-customer-service demo-icon-spin parent custom"`, `data-antgo-part="slot"`, `aria-label="客服"`, `demo-icon-loading demo-icon-spin`, `<use href="#my-logo"`} {
		if !strings.Contains(body, marker) {
			t.Fatalf("missing %q: %s", marker, body)
		}
	}
	if strings.Count(body, "data-antgo-icon-spin") != 3 || attrs["class"] != "parent" || strings.Contains(body, " style=") {
		t.Fatal(body)
	}
	if strings.Count(head, "transform:rotate(30deg)") != 1 || !strings.Contains(head, "color:purple;font-size:22px;") || !strings.Contains(head, `nonce="icon-test"`) {
		t.Fatal("missing or duplicated scoped styles")
	}
}

func TestTwoTonePalette(t *testing.T) {
	_, body := prepare(t, icons.New("HeartTwoTone", icons.Props{TwoToneColor: "#eb2f96"}), icons.SmileTwoTone(icons.Props{TwoToneColor: "#222", SecondaryColor: "#aaa"}))
	for _, fill := range []string{"#eb2f96", "#fff0f6", "#222", "#aaa"} {
		if !strings.Contains(body, `fill="`+fill+`"`) {
			t.Fatalf("missing %s: %s", fill, body)
		}
	}
}

func TestInvalidIcons(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for name, icon := range map[string]templ.Component{
		"missing": icons.New("NoSuchIcon"), "extra props": icons.HomeOutlined(icons.Props{}, icons.Props{}),
		"size": icons.HomeOutlined(icons.Props{Size: -1}), "rotation": icons.HomeOutlined(icons.Props{Rotate: math.NaN()}),
		"style":    icons.HomeOutlined(icons.Props{Color: "red;} body{color:cyan"}),
		"event":    icons.HomeOutlined(icons.Props{Attrs: templ.Attributes{"onload": "alert(1)"}}),
		"external": icons.Symbol("https://example.org/#icon"), "empty": icons.Custom(nil),
		"missing primary": icons.HeartTwoTone(icons.Props{SecondaryColor: "black"}),
	} {
		if _, err = app.Prepare(context.Background(), antgo.PageProps{}, icon); err == nil {
			t.Errorf("%s should fail", name)
		}
	}
}
