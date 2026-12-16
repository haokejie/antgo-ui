package input_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestPasswordAlwaysKeepsSuffixAndOverridesNativeType(t *testing.T) {
	for _, show := range []bool{false, true} {
		body, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.Password(input.PasswordProps{Props: input.Props{ID: "secret", Type: "email", DefaultValue: option.Some("private")}, VisibilityToggle: input.VisibilityToggle{Visible: option.Some(show)}}))
		if err != nil {
			t.Fatal(err)
		}
		typ := "password"
		if show {
			typ = "text"
		}
		if !wire.Affix || !wire.HasSuffix || wire.Password == nil || wire.Password.Visible != show || !strings.Contains(body, `type="`+typ+`"`) || !strings.Contains(body, `role="button"`) {
			t.Fatal(body, wire)
		}
	}
	body, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.Password(input.PasswordProps{Props: input.Props{ID: "secret"}, VisibilityToggle: false}))
	if err != nil || !wire.Affix || !wire.HasSuffix || strings.Contains(body, `data-antgo-password-icon`) {
		t.Fatal(err, body, wire)
	}
}
func TestPasswordVisibilityOwnershipIsSeparateFromNamedValue(t *testing.T) {
	visible := state.New("visibility", true)
	_, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.Password(input.PasswordProps{Props: input.Props{ID: "secret", DefaultValue: option.Some("private")}, VisibilityToggle: input.VisibilityToggle{Bind: state.Bind(visible)}}))
	if err != nil || wire.Password == nil || wire.Password.Binding == nil || wire.Binding != nil || wire.Value != "private" || !wire.Password.Controlled {
		t.Fatal(err, wire)
	}
}
func TestPasswordRejectsInvalidVisibilityDeclarations(t *testing.T) {
	visible := state.New("visibility", false)
	for _, toggle := range []any{42, input.VisibilityToggle{Visible: option.Null[bool]()}, input.VisibilityToggle{Visible: option.Some(false), Bind: state.Bind(visible)}, input.VisibilityToggle{TabIndex: option.Null[int]()}} {
		app, _ := antgo.New(antgo.Options{})
		_, err := app.Prepare(context.Background(), antgo.PageProps{}, input.Password(input.PasswordProps{VisibilityToggle: toggle}))
		if err == nil {
			t.Fatal("invalid visibility accepted", toggle)
		}
	}
}
func TestPasswordIconRenderIsFiniteLazyAndInert(t *testing.T) {
	calls := [2]int{}
	renderer := func(visible bool) content.Node {
		i := 0
		id := "hidden-child"
		if visible {
			i = 1
			id = "shown-child"
		}
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls[i]++
			return input.New(input.Props{ID: id, Style: semantic.Style{"color": "purple"}}).Render(ctx, w)
		}))
	}
	app, _ := antgo.New(antgo.Options{})
	page, err := app.Prepare(context.Background(), antgo.PageProps{}, input.Password(input.PasswordProps{Props: input.Props{ID: "secret"}, IconRender: renderer}))
	if err != nil {
		t.Fatal(err)
	}
	var head, body strings.Builder
	if err = page.Head().Render(context.Background(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Body().Render(context.Background(), &body); err != nil {
		t.Fatal(err)
	}
	if calls != [2]int{1, 1} || !strings.Contains(body.String(), `<template data-antgo-password-content="true">`) || strings.Contains(head.String(), `data-antgo-semantic-owner="shown-child`) {
		t.Fatal(calls, head.String(), body.String())
	}
	_, _, err = prepare(t, antgo.Options{}, config.Props{}, input.Password(input.PasswordProps{VisibilityToggle: false, IconRender: func(bool) content.Node { t.Fatal("disabled toggle invoked icon renderer"); return content.Node{} }}))
	if err != nil {
		t.Fatal(err)
	}
}
func TestPasswordResolverRetainsRawOuterPropsAndInnerDefaults(t *testing.T) {
	calls := 0
	raw := input.PasswordProps{Props: input.Props{Type: "email", Styles: semantic.Styles{"root": {"color": "red"}}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.PasswordProps)
		calls++
		if p.Type != "email" || p.Size != "" || p.VisibilityToggle != nil || p.Styles["root"]["color"] != "red" {
			t.Fatal(p)
		}
		p.Styles["root"]["color"] = "changed"
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "own-password"}}
	}}}
	body, wire, err := prepare(t, antgo.Options{}, config.Props{Input: &config.InputConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "base-input"}}}, InputPassword: &config.InputPasswordConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "ctx-password"}}}}, input.Password(raw))
	if err != nil || calls == 0 || len(wire.Semantics) != 8 || !strings.Contains(body, "base-input ctx-password own-password") || raw.Styles["root"]["color"] != "red" {
		t.Fatal(err, calls, body)
	}
}
func TestPasswordFiniteManagedBranchesRequireDistinctIDs(t *testing.T) {
	_, _, err := prepare(t, antgo.Options{}, config.Props{}, input.Password(input.PasswordProps{IconRender: func(bool) content.Node {
		return content.View(element.New("span", element.Props{ID: "same-icon"}, antgo.Text("icon")))
	}}))
	if err == nil {
		t.Fatal("duplicate managed branch IDs accepted")
	}
}
