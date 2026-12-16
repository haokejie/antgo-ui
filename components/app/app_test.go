package app

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func appTestContext(t *testing.T) (context.Context, *render.Scope) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	return ctx, scope
}
func appTestRender(t *testing.T, component templ.Component) (string, *render.Scope) {
	t.Helper()
	ctx, scope := appTestContext(t)
	var out bytes.Buffer
	if e := component.Render(ctx, &out); e != nil {
		t.Fatal(e)
	}
	if e := scope.RenderRootContents(ctx, &out); e != nil {
		t.Fatal(e)
	}
	return out.String(), scope
}

func TestAppFiniteSourcesKeepAutomaticIDsAcrossDeferredAndFragmentRendering(t *testing.T) {
	probe := func(name string) templ.Component {
		return element.New("div", element.Props{Attrs: templ.Attributes{"data-app-source-probe": name}})
	}
	props := Props{
		ID: "stable-source-app",
		MessageSources: []message.Args{
			{Key: key.String("1"), Content: content.View(probe("message-string"))},
			{Key: key.Int(1), Content: content.View(probe("message-number"))},
		},
		NotificationSources: []notification.Args{{Key: key.String("notice"), Description: content.View(probe("notification"))}},
		ModalSources:        []modal.MethodProps{{Key: key.String("dialog"), Content: content.View(probe("modal"))}},
	}
	collect := func(fragment bool) map[string]string {
		ctx, scope := appTestContext(t)
		ctx = render.WithRegion(ctx, "stable-source-region")
		if fragment {
			ctx = render.WithFragment(ctx, "stable-source-region")
		}
		var out bytes.Buffer
		if err := New(props, probe("ordinary")).Render(ctx, &out); err != nil {
			t.Fatal(err)
		}
		if !fragment {
			if err := scope.RenderRootContents(ctx, &out); err != nil {
				t.Fatal(err)
			}
		}
		ids := map[string]string{}
		for _, match := range regexp.MustCompile(`<[^>]*data-app-source-probe="([^"]+)"[^>]*>`).FindAllStringSubmatch(out.String(), -1) {
			id := regexp.MustCompile(`\bid="([^"]+)"`).FindStringSubmatch(match[0])
			if len(id) != 2 || ids[match[1]] != "" {
				t.Fatalf("invalid source probe %s", match[0])
			}
			ids[match[1]] = id[1]
		}
		if len(ids) != 5 {
			t.Fatalf("missing finite sources: %v", ids)
		}
		return ids
	}
	initial, fragment := collect(false), collect(true)
	for source, id := range initial {
		if fragment[source] != id {
			t.Fatalf("source %s changed ID from %s to %s", source, id, fragment[source])
		}
	}
}
func appTestConfig(t *testing.T, body, id string) map[string]json.RawMessage {
	t.Helper()
	match := regexp.MustCompile(`id="` + regexp.QuoteMeta(id) + `"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatalf("missing Holder %s", id)
	}
	var out map[string]json.RawMessage
	if e := json.Unmarshal([]byte(html.UnescapeString(match[1])), &out); e != nil {
		t.Fatal(e)
	}
	return out
}
func TestAppUsesOneOfEachRealHolderAndNearestInstance(t *testing.T) {
	ref := NewRef("services")
	calls := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		instance, e := Current(ctx)
		if e != nil {
			return e
		}
		if instance.Message.ID() != ref.Instance().Message.ID() || instance.Notification.ID() != ref.Instance().Notification.ID() || instance.Modal.ID() != ref.Instance().Modal.ID() {
			return fmt.Errorf("wrong nearest App")
		}
		_, e = io.WriteString(w, `<span id="child">once</span>`)
		return e
	})
	body, _ := appTestRender(t, New(Props{Ref: ref}, child))
	if calls != 1 {
		t.Fatalf("children rendered %d times", calls)
	}
	for _, component := range []string{"message", "notification", "modal-service"} {
		if strings.Count(body, `data-antgo-component="`+component+`"`) != 1 {
			t.Fatalf("%s Holder duplicated or missing", component)
		}
	}
	if !strings.Contains(body, `data-antgo-component="app"`) || !strings.Contains(body, `ant-app`) {
		t.Fatal("default App div missing")
	}
	if strings.Index(body, `id="services-modal"`) > strings.Index(body, `id="services-message"`) || strings.Index(body, `id="services-message"`) > strings.Index(body, `id="services-notification"`) {
		t.Fatal("native Holder order changed")
	}
	if strings.Contains(body, `antgo-message-global`) || strings.Contains(body, `antgo-notification-global`) {
		t.Fatal("App replaced local services with root statics")
	}
}
func TestNestedAppMergesFieldsAndReplacesSemanticDictionaries(t *testing.T) {
	var captured appcontext.Frame
	inner := New(Props{Ref: NewRef("inner"), Message: &MessageConfig{PauseOnHover: option.Some(false), ClassNames: semantic.ClassNames{"title": "inner-title"}}, Notification: &NotificationConfig{Placement: option.Some(notification.BottomLeft)}}, templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		frame, ok := appcontext.Current(ctx)
		if !ok {
			return fmt.Errorf("missing nearest frame")
		}
		captured = *frame
		return nil
	}))
	body, _ := appTestRender(t, New(Props{Ref: NewRef("outer"), Message: &MessageConfig{Duration: option.Some[any](9), ClassNames: semantic.ClassNames{"root": "outer-root", "list": "outer-list"}}, Notification: &NotificationConfig{Duration: option.Some[any](false), ShowProgress: option.Some(true)}}, inner))
	messageRaw, e := computed.Decode(captured.MessageConfig)
	if e != nil {
		t.Fatal(e)
	}
	if messageRaw.Object == nil || messageRaw.Object.Fields["duration"].Number == nil || *messageRaw.Object.Fields["duration"].Number != "9" || string(messageRaw.Object.Fields["pauseOnHover"].Scalar) != "false" {
		t.Fatal("message defaults did not merge by property")
	}
	classes := messageRaw.Object.Fields["classNames"]
	if classes.Object == nil || len(classes.Object.Fields) != 1 || classes.Object.Fields["title"].Kind != "string" {
		t.Fatal("nested classNames merged individual parts instead of replacing dictionary")
	}
	c := appTestConfig(t, body, "inner-notification")
	if string(c["placement"]) != `"bottomLeft"` || string(c["showProgress"]) != "true" {
		t.Fatal("Notification inherited defaults missing")
	}
	if captured.ID != "inner" {
		t.Fatal("Current did not select nearest App")
	}
}
func TestExplicitUndefinedEmptyAndFalseOverrideInheritedValues(t *testing.T) {
	inner := New(Props{Ref: NewRef("clear"), Message: &MessageConfig{Undefined: []string{"duration"}, Stack: option.Some[any](false), PrefixCls: option.Some(""), ClassNames: semantic.ClassNames{}}})
	body, _ := appTestRender(t, New(Props{Ref: NewRef("parent"), Message: &MessageConfig{Duration: option.Some[any](9), PrefixCls: option.Some("outer-message"), Stack: option.Some[any](true), ClassNames: semantic.ClassNames{"root": "parent-message"}}}, inner))
	c := appTestConfig(t, body, "clear-message")
	var duration protocol.ComputedValue
	if e := json.Unmarshal(c["duration"], &duration); e != nil {
		t.Fatal(e)
	}
	if duration.Number == nil || *duration.Number != "3" || string(c["stack"]) != "false" {
		t.Fatal("undefined or false was removed before native merging")
	}
	if strings.Contains(string(c["semantics"]), "parent-message") {
		t.Fatal("empty classNames did not replace inherited dictionary")
	}
	if !strings.Contains(body, `id="clear-message" hidden data-antgo-component="message" data-antgo-prefix="ant-message"`) {
		t.Fatal("explicit empty prefix did not clear outer prefix")
	}
}
func TestTransparentAppKeepsContextAndRendersChildrenOnce(t *testing.T) {
	calls := 0
	body, _ := appTestRender(t, New(Props{Ref: NewRef("transparent"), Component: false, Class: "discarded-app", Style: semantic.Style{"color": "red"}}, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		instance, e := Current(ctx)
		if e != nil {
			return e
		}
		if instance.Message.ID() != "transparent-message" {
			return fmt.Errorf("transparent context missing")
		}
		_, e = io.WriteString(w, `<section id="transparent-child">content</section>`)
		return e
	})))
	if calls != 1 || strings.Contains(body, `data-antgo-app-style`) || strings.Contains(body, "discarded-app") {
		t.Fatal("transparent App added a wrapper or root props")
	}
	if !strings.Contains(body, `id="transparent-child" data-antgo-app-context=`) && !regexp.MustCompile(`<section[^>]*data-antgo-app-context=[^>]*id="transparent-child"`).MatchString(body) {
		t.Fatal("transparent child lost its App marker")
	}
}
func TestAppFiniteGoSourcesUseExistingHolderLifecycles(t *testing.T) {
	ref := NewRef("source-app")
	counts := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			instance, e := Current(ctx)
			if e != nil {
				return e
			}
			if instance.Modal.ID() != ref.Instance().Modal.ID() {
				return fmt.Errorf("Go source lost App context")
			}
			counts[name]++
			return input.New(input.Props{ID: "app-source-" + name, Bind: state.Bind(state.New("app-model-"+name, "draft"))}).Render(ctx, w)
		}))
	}
	_, scope := appTestRender(t, New(Props{Ref: ref, MessageSources: []message.Args{{Key: key.String("m"), Content: node("message")}}, NotificationSources: []notification.Args{{Key: key.String("n"), Description: node("notification")}}, ModalSources: []modal.MethodProps{{Key: key.String("d"), Content: node("modal")}}}))
	if len(scope.Models()) != 3 || counts["message"] != 1 || counts["notification"] != 1 || counts["modal"] != 1 {
		t.Fatalf("sources=%v models=%d", counts, len(scope.Models()))
	}
}
func TestAppRejectsInvalidContextsAndConfigurations(t *testing.T) {
	if _, e := Current(t.Context()); e == nil {
		t.Fatal("Current outside App succeeded")
	}
	for _, p := range []Props{{Component: true}, {Component: "input"}, {Ref: NewRef("a"), ID: "b"}, {Message: &MessageConfig{PauseOnHover: option.Some(false), Undefined: []string{"pauseOnHover"}}}, {Message: &MessageConfig{Undefined: []string{"unknown"}}}} {
		ctx, _ := appTestContext(t)
		if e := New(p).Render(ctx, io.Discard); e == nil {
			t.Fatal("invalid App declaration accepted")
		}
	}
}

func TestAppSourcesSnapshotMutableDeclarationsAtConstruction(t *testing.T) {
	messageAttrs := templ.Attributes{"data-snapshot": "message-before"}
	messageStyle := semantic.Style{"color": "#112231"}
	messageClasses := semantic.ClassNames{"root": "message-class-before"}
	messageStyles := semantic.Styles{"title": {"color": "#112232"}}
	notificationAttrs := templ.Attributes{"data-snapshot": "notification-before"}
	notificationStyle := semantic.Style{"color": "#112233"}
	notificationClasses := semantic.ClassNames{"root": "notification-class-before"}
	notificationStyles := semantic.Styles{"description": {"color": "#112234"}}
	close := &notification.ClosableConfig{Attrs: templ.Attributes{"aria-label": "notification-close-before"}}
	modalAttrs := templ.Attributes{"data-snapshot": "modal-before"}
	modalBodyAttrs := templ.Attributes{"data-snapshot": "modal-body-before"}
	modalClasses := semantic.ClassNames{"body": "modal-class-before"}
	modalStyle := semantic.Style{"color": "#112235"}
	modalStyles := semantic.Styles{"body": {"color": "#112236"}}
	buttonProps := &button.Props{Attrs: templ.Attributes{"data-snapshot": "button-before"}, Style: semantic.Style{"color": "#112237"}, Styles: semantic.Styles{"root": {"letter-spacing": "2.125px"}}}
	mask := &modal.MaskConfig{Enabled: option.Some(true)}
	focus := &modal.FocusableConfig{Trap: option.Some(false)}
	component := New(Props{Ref: NewRef("frozen-sources"),
		MessageSources:      []message.Args{{Key: key.String("m"), Content: content.Text("message"), Attrs: messageAttrs, Style: messageStyle, ClassNames: messageClasses, Styles: messageStyles}},
		NotificationSources: []notification.Args{{Key: key.String("n"), Description: content.Text("notification"), Attrs: notificationAttrs, Style: notificationStyle, ClassNames: notificationClasses, Styles: notificationStyles, Closable: close}},
		ModalSources:        []modal.MethodProps{{Key: key.String("d"), Props: modal.Props{Attrs: modalAttrs, BodyAttrs: modalBodyAttrs, ClassNames: modalClasses, Style: modalStyle, Styles: modalStyles, OkButtonProps: buttonProps, Mask: mask, Focusable: focus}, Content: content.Text("modal")}},
	})
	messageAttrs["data-snapshot"] = "message-after"
	messageStyle["color"] = "#998871"
	messageClasses["root"] = "message-class-after"
	messageStyles["title"]["color"] = "#998872"
	notificationAttrs["data-snapshot"] = "notification-after"
	notificationStyle["color"] = "#998873"
	notificationClasses["root"] = "notification-class-after"
	notificationStyles["description"]["color"] = "#998874"
	close.Attrs["aria-label"] = "notification-close-after"
	modalAttrs["data-snapshot"] = "modal-after"
	modalBodyAttrs["data-snapshot"] = "modal-body-after"
	modalClasses["body"] = "modal-class-after"
	modalStyle["color"] = "#998875"
	modalStyles["body"]["color"] = "#998876"
	buttonProps.Attrs["data-snapshot"] = "button-after"
	buttonProps.Style["color"] = "#998877"
	buttonProps.Styles["root"]["letter-spacing"] = "99.875px"
	mask.Enabled = option.Some(false)
	focus.Trap = option.Some(true)
	body, _ := appTestRender(t, component)
	for _, before := range []string{"message-before", "message-class-before", "#112231", "#112232", "notification-before", "notification-class-before", "notification-close-before", "#112233", "#112234", "modal-before", "modal-body-before", "modal-class-before", "#112235", "#112236", "button-before", "#112237", "2.125px"} {
		if !strings.Contains(body, before) {
			t.Fatalf("constructor snapshot lost %q", before)
		}
	}
	for _, after := range []string{"message-after", "message-class-after", "#998871", "#998872", "notification-after", "notification-class-after", "notification-close-after", "#998873", "#998874", "modal-after", "modal-body-after", "modal-class-after", "#998875", "#998876", "button-after", "#998877", "99.875px"} {
		if strings.Contains(body, after) {
			t.Fatalf("source mutation reached SSR: %q", after)
		}
	}
	match := regexp.MustCompile(`data-antgo-component="modal"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing actual frozen Modal")
	}
	var c map[string]json.RawMessage
	if e := json.Unmarshal([]byte(html.UnescapeString(match[1])), &c); e != nil {
		t.Fatal(e)
	}
	if string(c["mask"]) != "true" || string(c["focusTrap"]) != "false" {
		t.Fatal("mutable Modal pointer options escaped constructor snapshot")
	}
}
