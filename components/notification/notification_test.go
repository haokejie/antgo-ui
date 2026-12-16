package notification

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"strings"
	"testing"
)

func TestPreparedRolesExecuteOnceAndKeepAliases(t *testing.T) {
	counts := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role, ok := ContentRole(ctx)
			if !ok || role.Owner != "holder" || role.Key.Canonical() != key.String("a").Canonical() {
				t.Fatal("missing role ownership")
			}
			counts[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	p := Args{Key: key.String("a"), Title: node("title"), Message: node("unused-message"), Description: node("description"), Actions: node("actions"), Btn: node("unused-btn"), Icon: node("icon"), CloseIcon: node("closeIcon")}
	_, source, err := prepareSource(context.Background(), "holder", p, HolderProps{}, &config.NotificationConfig{})
	if err != nil {
		t.Fatal(err)
	}
	if len(counts) != 0 {
		t.Fatal("preparation executed Go content early")
	}
	var output bytes.Buffer
	if err = source.Render(context.Background(), &output); err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{"title", "description", "actions", "icon", "closeIcon"} {
		if counts[part] != 1 {
			t.Fatalf("role %s executed %d times", part, counts[part])
		}
	}
	if counts["unused-message"] != 0 || counts["unused-btn"] != 0 {
		t.Fatal("inactive aliases executed")
	}
	if !strings.HasPrefix(output.String(), "<template") || strings.Contains(output.String(), "-notice\"") {
		t.Fatal("prepared source became a live notice")
	}
}

func TestDurationAndKeyPresence(t *testing.T) {
	for _, p := range []Duration{option.Some[any](false), option.Null[any](), option.Some[any](0), option.Some[any](-1.5), option.Some[any](.25)} {
		wire, err := duration(p, false)
		if err != nil {
			t.Fatal(err)
		}
		if wire == nil {
			t.Fatal("duration presence lost")
		}
	}
	for _, p := range []Duration{option.Some[any](true), option.Some[any](math.NaN()), option.Some[any](math.Inf(1)), option.Some[any]("3")} {
		if _, err := duration(p, false); err == nil {
			t.Fatal("invalid duration accepted")
		}
	}
	a, err := keyWire(key.Int(7))
	if err != nil {
		t.Fatal(err)
	}
	b, err := keyWire(key.String("7"))
	if err != nil {
		t.Fatal(err)
	}
	if a.Kind != "number" || b.Kind != "string" {
		t.Fatal("typed key identity lost")
	}
	if _, err := duration(option.Some[any](1e100), false); err != nil {
		t.Fatal("finite large duration rejected", err)
	}
	if _, err := optionalNumber(option.Some(1e100), "top"); err != nil {
		t.Fatal("finite large offset rejected", err)
	}
	if _, err := keyWire(key.Int(9007199254740992)); err == nil {
		t.Fatal("unsafe numeric key accepted")
	}
}
func TestNativeHolderProgram(t *testing.T) {
	for _, test := range []struct {
		input    any
		expected string
	}{{false, "boolean"}, {nil, "boolean"}, {0, "boolean"}, {-.25, "boolean"}, {.25, "number"}, {4.5, "number"}} {
		input := option.Some[any](test.input)
		if test.input == nil {
			input = option.Null[any]()
		}
		d, err := duration(input, false)
		if err != nil {
			t.Fatal(err)
		}
		var got struct {
			Duration  protocol.ComputedValue `json:"duration"`
			Stack     bool                   `json:"stack"`
			Threshold float64                `json:"threshold"`
		}
		if err = run(context.Background(), "prepare", map[string]any{"duration": d, "stack": true}, &got); err != nil {
			t.Fatal(err)
		}
		if got.Duration.Kind != test.expected || !got.Stack || got.Threshold != 3 {
			t.Fatalf("native defaults: %#v", got)
		}
	}
}
func TestActionsPreserveFullReplacementAndRejectGoView(t *testing.T) {
	r := NewRef("notice-holder")
	p := Args{Key: key.Int(1), Title: content.Text("hello"), Style: semantic.Style{"color": "red"}, Duration: option.Some[any](.75)}
	action := r.Info(p)
	p.Style["color"] = "blue"
	raw, err := action.JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	open, err := protocol.Decode[protocol.NotificationOpen]("NotificationOpen", decoded.Data)
	if err != nil {
		t.Fatal(err)
	}
	if open.Args == nil || open.Args.CloseAttrs != nil || open.Args.Closable != nil {
		t.Fatal("unspecified close options must inherit the Holder", string(decoded.Data))
	}
	var command struct {
		Type, Target string
		Data         struct {
			Args struct {
				Type      string
				Semantics protocol.SemanticState
			}
		}
	}
	if err = json.Unmarshal(raw, &command); err != nil {
		t.Fatal(err)
	}
	if command.Type != "notification.open" || command.Target != r.ID() || command.Data.Args.Type != "info" {
		t.Fatalf("invalid action: %s", raw)
	}
	for _, style := range command.Data.Args.Semantics.Styles {
		if style.Part == "root" && style.Properties["color"] != "red" {
			t.Fatal("Action was not frozen")
		}
	}
	if _, err = r.Open(Args{Title: content.View(nil)}).JSON(context.Background()); err == nil || !strings.Contains(err.Error(), "Sources") {
		t.Fatalf("Go view should require a real source: %v", err)
	}
	if _, err = (Ref{}).Open(Args{}).JSON(context.Background()); err == nil {
		t.Fatal("zero Ref accepted")
	}
	if _, err = r.OpenSource(key.Value{}).JSON(context.Background()); err == nil {
		t.Fatal("unset source key accepted")
	}
}
func TestStaticTargetAndDestroyCallbacks(t *testing.T) {
	ctx := render.WithScope(context.Background(), render.NewScope())
	for _, action := range []interface {
		JSON(context.Context) (json.RawMessage, error)
	}{Success(Args{Title: content.Text("ok")}), Destroy(), Config(HolderProps{Duration: option.Some[any](false)})} {
		raw, err := action.JSON(ctx)
		if err != nil {
			t.Fatal(err)
		}
		var command protocol.Command
		if err = json.Unmarshal(raw, &command); err != nil {
			t.Fatal(err)
		}
		if command.Target != StaticHolderID {
			t.Fatalf("wrong static target: %s", raw)
		}
	}
	if _, err := NewRef("holder").Destroy(key.Int(1), key.Int(2)).JSON(ctx); err == nil {
		t.Fatal("multiple destroy keys accepted")
	}
}
