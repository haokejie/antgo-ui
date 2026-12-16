package message

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"
)

func testContext(t *testing.T) (context.Context, *render.Scope) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	return ctx, scope
}
func testHolder(t *testing.T, component templ.Component) (string, *render.Scope) {
	t.Helper()
	ctx, scope := testContext(t)
	var body bytes.Buffer
	if e := component.Render(ctx, &body); e != nil {
		t.Fatal(e)
	}
	return body.String(), scope
}
func testConfig(t *testing.T, body string) protocol.MessageConfig {
	t.Helper()
	match := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing Message Holder config")
	}
	c, e := protocol.Decode[protocol.MessageConfig]("MessageConfig", []byte(html.UnescapeString(match[1])))
	if e != nil {
		t.Fatal(e)
	}
	return c
}
func TestHolderUsesOriginalMessageDefaultsAndNoInitialNotice(t *testing.T) {
	body, _ := testHolder(t, NewHolder(HolderProps{Ref: NewRef("message-holder")}))
	c := testConfig(t, body)
	if c.Duration.Kind != "number" || c.Duration.Number == nil || *c.Duration.Number != "3" || c.Stack || !c.PauseOnHover || c.Top.Number == nil || *c.Top.Number != "8" {
		t.Fatalf("invalid defaults: %+v", c)
	}
	if strings.Contains(body, `role="alert"`) || !strings.Contains(body, `hidden`) || strings.Count(body, `data-antgo-message-role=`) != 5 {
		t.Fatal("empty Holder created live notices or lost default glyph sources")
	}
	if strings.Contains(body, ` style="`) {
		t.Fatal("Holder bypassed CSP ownership")
	}
}
func TestMessageDurationTopAndTypedKeyPresence(t *testing.T) {
	for _, p := range []Duration{option.Some[any](false), option.Null[any](), option.Some[any](0), option.Some[any](-.25), option.Some[any](.25)} {
		wire, e := duration(p, false)
		if e != nil || wire == nil {
			t.Fatalf("duration presence lost: %v %v", wire, e)
		}
		var result struct {
			Duration protocol.ComputedValue
			Stack    bool
		}
		if e = run(t.Context(), "prepare", map[string]any{"duration": wire, "stack": false}, &result); e != nil {
			t.Fatal(e)
		}
		if result.Duration.Kind != wire.Kind {
			t.Fatalf("duration was normalized away: %s -> %s", wire.Kind, result.Duration.Kind)
		}
	}
	for _, p := range []Duration{option.Some[any](true), option.Some[any](math.NaN()), option.Some[any]("3")} {
		if _, e := duration(p, false); e == nil {
			t.Fatal("invalid duration accepted")
		}
	}
	v, e := offset("calc(2rem + 3px)")
	if e != nil || v.Kind != "string" {
		t.Fatalf("CSS top lost: %v %v", v, e)
	}
	a, e := keyWire(key.Int(0))
	if e != nil || a == nil || a.Kind != "number" || a.Number == nil || *a.Number != "0" {
		t.Fatal("numeric zero key lost")
	}
	b, e := keyWire(key.String(""))
	if e != nil || b == nil || b.Kind != "string" || string(b.Scalar) != `""` {
		t.Fatal("empty string key lost")
	}
	if _, e := keyWire(key.Int(9007199254740992)); e == nil {
		t.Fatal("unsafe key accepted")
	}
}
func TestCommandsPreserveCommandReturnAndAllFiveTypes(t *testing.T) {
	var commands []event.Command
	r := NewRef("local-message")
	commands = append(commands, r.Success("saved"), r.Info(content.Number(0)), r.Warning(Args{Content: content.Text("warning")}), r.Error("failed"), r.Loading(Args{Key: key.String("pending"), Content: content.Text("working"), Duration: option.Some[any](0)}))
	for index, command := range commands {
		raw, e := command.JSON(t.Context())
		if e != nil {
			t.Fatal(e)
		}
		var c protocol.Command
		if e = json.Unmarshal(raw, &c); e != nil {
			t.Fatal(e)
		}
		open, e := protocol.Decode[protocol.MessageOpen]("MessageOpen", c.Data)
		if e != nil {
			t.Fatal(e)
		}
		want := []string{"success", "info", "warning", "error", "loading"}[index]
		if c.Type != "message.open" || c.Target != r.ID() || open.Args == nil || open.Args.Type == nil || *open.Args.Type != want {
			t.Fatalf("invalid typed command: %s", raw)
		}
	}
	for _, command := range []event.Command{r.Destroy(key.Int(0)), r.Destroy(key.String("")), r.Destroy()} {
		if _, e := command.JSON(t.Context()); e != nil {
			t.Fatal(e)
		}
	}
	if _, e := r.Open(content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return nil }))).JSON(t.Context()); e == nil {
		t.Fatal("unprepared Go content accepted by scalar action")
	}
}
func TestFiniteGoContentRunsEachPhysicalRoleOnce(t *testing.T) {
	counts := map[string]int{}
	part := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role, ok := ContentRole(ctx)
			if !ok || role.Owner != "finite" || role.Key.Canonical() != key.Int(0).Canonical() || role.Part != name {
				return fmt.Errorf("missing source role %s", name)
			}
			counts[name]++
			return input.New(input.Props{ID: "finite-" + name, Bind: state.Bind(state.New("finite-"+name+"-model", "draft"))}).Render(ctx, w)
		}))
	}
	body, scope := testHolder(t, NewHolder(HolderProps{Ref: NewRef("finite"), Sources: []Args{{Key: key.Int(0), Content: part("content"), Icon: part("icon")}}}))
	if counts["content"] != 1 || counts["icon"] != 1 || len(scope.Models()) != 2 {
		t.Fatalf("source executions=%v models=%d", counts, len(scope.Models()))
	}
	c := testConfig(t, body)
	if len(c.Sources) != 1 || c.Sources[0].Content == nil || c.Sources[0].Content.Kind != "bool" {
		t.Fatal("finite content capability missing")
	}
	raw, e := NewRef("finite").OpenSource(key.Int(0)).JSON(t.Context())
	if e != nil || !strings.Contains(string(raw), `source`) {
		t.Fatalf("OpenSource=%s %v", raw, e)
	}
}
func TestStaticServiceRegistersOnceAndUsesRootContext(t *testing.T) {
	ctx, scope := testContext(t)
	local := config.Provider(config.Props{PrefixCls: "nested"}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		if _, e := Success("one").JSON(ctx); e != nil {
			return e
		}
		_, e := Error("two").JSON(ctx)
		return e
	}))
	if e := local.Render(ctx, io.Discard); e != nil {
		t.Fatal(e)
	}
	var body bytes.Buffer
	if e := scope.RenderRootContents(ctx, &body); e != nil {
		t.Fatal(e)
	}
	if strings.Count(body.String(), `data-antgo-component="message"`) != 1 || !strings.Contains(body.String(), `data-antgo-prefix="ant-message"`) {
		t.Fatal("static service was duplicated or inherited the trigger Provider")
	}
}
func TestRendererDefersFactoryAndRejectsAmbiguousSources(t *testing.T) {
	calls := 0
	r, e := NewRenderer("/message-render", HolderProps{Ref: NewRef("message-renderer")}, RendererConfig{Version: "v1", Render: func(context.Context, RenderInfo) (Args, error) {
		calls++
		return Args{Content: content.Text("dynamic")}, nil
	}})
	if e != nil {
		t.Fatal(e)
	}
	body, _ := testHolder(t, r.Holder())
	if calls != 0 || testConfig(t, body).Renderer == nil {
		t.Fatal("Renderer ran before its explicit HTTP request")
	}
	if _, e := r.Open(key.String("a"), map[string]any{"body": "one"}).JSON(t.Context()); e != nil {
		t.Fatal(e)
	}
	ctx, _ := testContext(t)
	var body2 bytes.Buffer
	e = NewHolder(HolderProps{Ref: NewRef("duplicate"), Sources: []Args{{Key: key.String("a")}, {Key: key.String("a")}}}).Render(ctx, &body2)
	if e == nil {
		t.Fatal("duplicate finite source accepted")
	}
}

func TestPreparedContentOwnerIsDistinctFromNotification(t *testing.T) {
	for _, k := range []key.Value{key.Int(0), key.String(""), key.String("same")} {
		if ContentOwner("same-holder", k) == notification.ContentOwner("same-holder", k) {
			t.Fatal("Message and Notification shared a prepared-content lifetime")
		}
	}
}
