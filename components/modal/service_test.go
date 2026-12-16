package modal

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func methodTestContext(t *testing.T) (context.Context, *render.Scope) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	return ctx, scope
}
func methodTestSource(t *testing.T, p MethodProps) (string, map[string]json.RawMessage, *render.Scope) {
	t.Helper()
	ctx, scope := methodTestContext(t)
	_, node, e := methodSource(ctx, "method-test-holder", p.Key.Canonical(), p)
	if e != nil {
		t.Fatal(e)
	}
	var body bytes.Buffer
	if e = node.Render(ctx, &body); e != nil {
		t.Fatal(e)
	}
	match := regexp.MustCompile(`data-antgo-component="modal"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing actual Modal source")
	}
	var c map[string]json.RawMessage
	if e = json.Unmarshal([]byte(html.UnescapeString(match[1])), &c); e != nil {
		t.Fatal(e)
	}
	return body.String(), c, scope
}
func TestMethodDefaultsUseActualModalAndActionButtons(t *testing.T) {
	for _, kind := range []MethodType{InfoType, SuccessType, ErrorType, WarningType, ConfirmType} {
		t.Run(string(kind), func(t *testing.T) {
			body, c, _ := methodTestSource(t, MethodProps{Key: key.String("typed"), Type: kind, Content: content.Text("content")})
			if string(c["open"]) != "false" || string(c["closable"]) != "false" || string(c["maskClosable"]) != "false" || !strings.Contains(string(c["width"]), `"416"`) || len(c["parent"]) == 0 {
				t.Fatalf("original method defaults or private parent missing: %v", c)
			}
			cancel := strings.Contains(body, `data-antgo-modal-action="cancel"`)
			if cancel != (kind == ConfirmType) || !strings.Contains(body, `data-antgo-modal-action="ok"`) || !strings.Contains(body, `ant-modal-confirm-body-wrapper`) {
				t.Fatal("ConfirmContent did not use real action Buttons")
			}
			if !strings.Contains(body, `"transientLoading":true`) && !strings.Contains(html.UnescapeString(body), `"transientLoading":true`) {
				t.Fatal("HTTP ActionButton loading was not prepared")
			}
		})
	}
}
func TestMethodFiniteBodyKeepsItsActualRoleOnce(t *testing.T) {
	calls := 0
	node := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		owner, role, ok := ContentRole(ctx)
		if !ok || role != "body" || !strings.HasPrefix(owner, MethodContentOwner("method-test-holder", key.Int(0))) {
			return fmt.Errorf("missing actual Method body role")
		}
		calls++
		return input.New(input.Props{ID: "method-body-input", Bind: state.Bind(state.New("method-body-model", "draft"))}).Render(ctx, w)
	}))
	body, _, scope := methodTestSource(t, MethodProps{Key: key.Int(0), Content: node})
	if calls != 1 || len(scope.Models()) != 1 || !strings.Contains(body, `id="method-body-input"`) {
		t.Fatalf("body calls=%d models=%d", calls, len(scope.Models()))
	}
}
func TestMethodButtonLoadingOverridesRemainExplicit(t *testing.T) {
	no := button.LoadingConfig{}
	body, c, _ := methodTestSource(t, MethodProps{Key: key.String("override"), Props: Props{OkButtonLoading: &no, CancelButtonLoading: &no}, Type: ConfirmType})
	if !strings.Contains(string(c["parent"]), `"okLoadingOverride":true`) || !strings.Contains(string(c["parent"]), `"cancelLoadingOverride":true`) {
		t.Fatal("explicit loading=false lost")
	}
	if strings.Contains(html.UnescapeString(body), `"transientLoading":true`) {
		t.Fatal("explicit Button loading override acquired transient loading")
	}
}
func TestMethodSourcesRejectSecondOpenOwnerAndUnsafeKeys(t *testing.T) {
	ctx, _ := methodTestContext(t)
	for _, p := range []MethodProps{{Key: key.String("a"), Props: Props{Open: option.Some(false)}}, {Key: key.Int(9007199254740992)}} {
		if _, _, e := methodSource(ctx, "holder", "source", p); e == nil {
			t.Fatal("invalid method source accepted")
		}
	}
	for _, k := range []key.Value{key.Int(0), key.String("")} {
		if _, _, e := methodSource(ctx, "holder", k.Canonical(), MethodProps{Key: k}); e != nil {
			t.Fatal(e)
		}
	}
}
func TestMethodRendererDefersFactoryAndValidatesVersion(t *testing.T) {
	calls := 0
	r, e := NewMethodRenderer("/method-render-test", HolderProps{Ref: NewRef("method-render-holder")}, MethodRendererConfig{Version: "v1", Render: func(context.Context, MethodRenderInfo) (MethodProps, error) {
		calls++
		return MethodProps{Content: content.Text("dynamic")}, nil
	}})
	if e != nil {
		t.Fatal(e)
	}
	ctx, scope := methodTestContext(t)
	if e = r.Holder().Render(ctx, io.Discard); e != nil {
		t.Fatal(e)
	}
	if e = scope.RenderRootContents(ctx, io.Discard); e != nil {
		t.Fatal(e)
	}
	if calls != 0 {
		t.Fatal("Renderer factory ran before its explicit request")
	}
	if _, e = r.Open(key.String("a"), map[string]any{"version": 2}).JSON(ctx); e != nil {
		t.Fatal(e)
	}
	if _, e = NewMethodRenderer("/bad", HolderProps{}, MethodRendererConfig{}); e == nil {
		t.Fatal("invalid Renderer accepted")
	}
	for _, tc := range []struct{ ref, version string }{
		{"bad ref", "v1"}, {"bad\x00ref", "v1"},
		{"valid-ref", strings.Repeat("v", 513)}, {"valid-ref", "bad\x00version"},
	} {
		_, err := NewMethodRenderer("/bad-renderer", HolderProps{Ref: NewRef(tc.ref)}, MethodRendererConfig{Version: tc.version, Render: func(context.Context, MethodRenderInfo) (MethodProps, error) { return MethodProps{}, nil }})
		if err == nil {
			t.Fatal("invalid Renderer Ref or Version accepted")
		}
	}
}
func TestDestroyAllDeclaresMountedServicesBroadcast(t *testing.T) {
	ctx, _ := methodTestContext(t)
	raw, e := DestroyAll().JSON(ctx)
	if e != nil {
		t.Fatal(e)
	}
	var c protocol.Command
	if e = json.Unmarshal(raw, &c); e != nil {
		t.Fatal(e)
	}
	if c.Type != "modal.service.destroy" || !strings.Contains(string(c.Data), `"all":true`) {
		t.Fatalf("DestroyAll did not declare broadcast: %s", raw)
	}
}
