package menu_test

import (
	"bytes"
	"context"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestPrimitiveMenuPreparesInertRcCandidatesWithoutAntdMenuDefaults(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	label := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, e := io.WriteString(w, "Actual label")
		return e
	}))
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = menucontext.With(ctx, menucontext.Frame{Primitive: true, PrefixCls: "ant-mentions-dropdown-menu", SuppressStructuralStyle: true})
		return menu.New(menu.Props{ID: "candidates", Mode: menu.Vertical, Items: []menu.Item{{Key: key.String("a"), Label: label}}}).Render(ctx, w)
	})
	var out bytes.Buffer
	err = config.Provider(config.Props{Menu: &config.MenuConfig{Config: semantic.Config{Class: "wrong-menu-default", Style: semantic.Style{"color": "red"}}}}, child).Render(ctx, &out)
	if err != nil {
		t.Fatal(err)
	}
	body := out.String()
	end := strings.Index(body, "</ul>")
	if end < 0 || strings.Contains(body[:end], "<li") {
		t.Fatal("candidate children mounted before the parent selects them", body)
	}
	for _, unexpected := range []string{"wrong-menu-default", "--templ-css-class-unknown-type", "ant-mentions-dropdown-menu-css-var", "ant-mentions-dropdown-menu-light", "-title-content", `data-antgo-token-consumer="Menu"`} {
		if strings.Contains(body, unexpected) {
			t.Fatal("antd Menu presentation leaked", unexpected, body)
		}
	}
	if calls != 1 || !strings.Contains(body, `data-antgo-menu-candidate-source="0"`) || !strings.Contains(body, `role="menuitem"`) || !strings.Contains(body, "Actual label") {
		t.Fatal("pristine candidate was not prepared once", calls, body)
	}
}
