package checkbox_test

import (
	"context"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"golang.org/x/net/html"
)

func TestCheckboxRefDOMEventsAndSemanticInheritance(t *testing.T) {
	ref := checkbox.NewRef("mail")
	if ref.InputID() != "mail" || ref.NativeElementID() != "mail-holder" || ref.WrapperID() != "mail-root" {
		t.Fatal("invalid ref")
	}
	for kind, action := range map[string]event.Action{"focus": ref.Focus(), "blur": ref.Blur()} {
		cmd, err := action.JSON(t.Context())
		if err != nil || !strings.Contains(string(cmd), `"target":"mail"`) || !strings.Contains(string(cmd), `"component.`+kind+`"`) {
			t.Error(string(cmd), err)
		}
	}
	counter := state.New("received", false)
	listener := event.Do[event.DOMEvent](state.Toggle(counter))
	seen := map[[3]bool]bool{}
	classes := semantic.ClassNames{"root": "local-root", "icon": "local-icon"}
	p := checkbox.Props{Ref: ref, DefaultChecked: option.Some(true), ClassNames: classes, OnFocus: listener, OnKeyDown: listener, OnBlur: listener,
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(checkbox.Props)
			checked, disabled := p.Checked.Or(false), p.Disabled.Or(false)
			seen[[3]bool{checked, disabled, p.Indeterminate}] = true
			p.ClassNames["root"] = "mutated"
			if checked && !disabled && !p.Indeterminate {
				return semantic.Slots{ClassNames: semantic.ClassNames{"label": "active"}}
			}
			return semantic.Slots{}
		}}
	node := checkbox.New(p, antgo.Text("Mail"))
	classes["icon"] = "changed"
	body, err := renderGroup(t, config.Provider(config.Props{ID: "defaults", Checkbox: &semantic.Config{Class: "provider", ClassNames: semantic.ClassNames{"icon": "icon", "label": "text", "root": "base"}}}, node))
	if err != nil {
		t.Fatal(err)
	}
	if len(seen) != 8 {
		t.Fatalf("missing states %d", len(seen))
	}
	for _, s := range []string{`id="mail-holder"`, `id="mail-root"`, `id="mail"`, "provider base local-root", "icon local-icon", "text active", `data-antgo-semantic-state="true-false-false"`, "focus", "blur", "keydown"} {
		if !strings.Contains(body, s) {
			t.Errorf("missing %s", s)
		}
	}
	if strings.Contains(body, "mutated") || strings.Contains(body, "changed") {
		t.Error("resolver or caller mutated prepared props")
	}
}

func TestCheckboxGroupOptionRefAndInvalidDeclarations(t *testing.T) {
	ref := checkbox.NewRef("weekly")
	group := checkbox.Group(checkbox.GroupProps[string]{ID: "topics", Options: []checkbox.GroupOption[string]{{Ref: ref, Value: "weekly", ClassNames: semantic.ClassNames{"label": "topic"}}}})
	body, err := renderGroup(t, group)
	if err != nil || !strings.Contains(body, "weekly-holder") || !strings.Contains(body, "weekly-root") || !strings.Contains(body, "ant-checkbox-label topic") {
		t.Fatal(err, body)
	}
	if _, err := (checkbox.Ref{}).Focus().JSON(context.Background()); err == nil {
		t.Fatal("empty ref accepted")
	}
	key := event.Do[event.DOMEvent](state.Toggle(state.New("key", false)))
	for _, c := range []templ.Component{
		checkbox.New(checkbox.Props{Ref: ref, ID: "other"}),
		checkbox.New(checkbox.Props{OnKeyDown: key, Events: event.DOMEvents{{Type: event.KeyDown, Binding: key}}}),
		checkbox.New(checkbox.Props{Styles: semantic.Styles{"unknown": {"color": "red"}}}),
		checkbox.Group(checkbox.GroupProps[string]{Options: []checkbox.GroupOption[string]{{Ref: ref, ID: "other", Value: "daily"}}}),
		config.Provider(config.Props{ID: "invalid", Checkbox: &semantic.Config{ClassNames: semantic.ClassNames{"not-a-part": "invalid"}}}, group),
	} {
		if _, err := renderGroup(t, c); err == nil {
			t.Error("accepted invalid checkbox declaration")
		}
	}
}

func TestFormItemClassesReachStandaloneAndGroupMembers(t *testing.T) {
	type settings struct {
		Enabled     bool     `json:"enabled"`
		Preferences []string `json:"preferences"`
	}
	seed := settings{Enabled: true, Preferences: []string{"daily"}}
	markup, err := renderGroup(t, antgo.Group(
		checkbox.New(checkbox.Props{ID: "outside"}, antgo.Text("Outside")),
		form.New(form.Props[settings]{ID: "settings", InitialValues: option.Some(seed)},
			form.Item(form.ItemProps{Name: form.Path("enabled")}, checkbox.New(checkbox.Props{ID: "inside", Disabled: option.Some(true)}, antgo.Text("Enabled"))),
			form.Item(form.ItemProps{Name: form.Path("preferences")}, checkbox.Group(checkbox.GroupProps[string]{ID: "prefs", Options: []checkbox.GroupOption[string]{{Value: "daily", Disabled: option.Some(true)}, {Value: "weekly"}}})),
		),
	))
	if err != nil {
		t.Fatal(err)
	}
	doc, err := html.Parse(strings.NewReader(markup))
	if err != nil {
		t.Fatal(err)
	}
	members := 0
	for n := range doc.Descendants() {
		if n.Type != html.ElementNode || n.Data != "label" {
			continue
		}
		var id, classes string
		for _, a := range n.Attr {
			switch a.Key {
			case "id":
				id = a.Val
			case "class":
				classes = a.Val
			}
		}
		if !strings.Contains(classes, "ant-checkbox-wrapper") {
			continue
		}
		if strings.Contains(classes, "ant-checkbox-wrapper-in-form-item") != (id != "outside-root") {
			t.Fatalf("wrong Form.Item context on %s", classes)
		}
		members++
	}
	if members != 4 {
		t.Fatalf("want four Checkbox labels, got %d", members)
	}
}
