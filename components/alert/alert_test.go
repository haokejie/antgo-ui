package alert_test

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"strings"
	"sync"
	"testing"
)

func render(t *testing.T, c templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", err
	}
	p, err := app.Prepare(context.Background(), antgo.PageProps{}, c)
	if err != nil {
		return "", err
	}
	var b bytes.Buffer
	err = p.Body().Render(context.Background(), &b)
	return b.String(), err
}
func TestPresenceAndClosePriority(t *testing.T) {
	cases := []struct {
		name   string
		p      alert.Props
		parts  []string
		absent []string
	}{
		{"default", alert.Props{Title: content.Text("Title")}, []string{`ant-alert-info`, `ant-alert-outlined`, `data-antgo-semantic-part="title"`, `role="alert"`}, []string{`data-antgo-semantic-part="close"`, `data-antgo-semantic-part="icon"`}},
		{"banner", alert.Props{Banner: true, Title: content.Text("Title")}, []string{`ant-alert-warning`, `ant-alert-banner`, `data-antgo-semantic-part="icon"`}, nil},
		{"zero", alert.Props{Title: content.Number(0), Description: content.Bool(true), Action: content.Number(0)}, []string{`ant-alert-with-description`, `data-antgo-semantic-part="title"`, `data-antgo-semantic-part="description"`, `data-antgo-semantic-part="actions"`}, nil},
		{"empty", alert.Props{Title: content.Text(""), Message: content.Text("legacy"), Description: content.Bool(false), Action: content.Text("")}, nil, []string{`data-antgo-semantic-part="title"`, `data-antgo-semantic-part="description"`, `data-antgo-semantic-part="actions"`, `legacy`}},
		{"null-title", alert.Props{Title: content.Null(), Message: content.Text("legacy")}, []string{`legacy`}, nil},
		{"text-wins-false", alert.Props{Closable: option.Some(false), CloseText: content.Text("close")}, []string{`data-antgo-semantic-part="close"`, `>close</button>`}, nil},
		{"zero-close", alert.Props{CloseIcon: content.Number(0)}, []string{`data-antgo-semantic-part="close"`, `>0</button>`}, nil},
		{"empty-close", alert.Props{CloseIcon: content.Text("")}, []string{`data-antgo-semantic-part="close"`}, []string{`data-antgo-icon="close"`}},
		{"false-local-icon", alert.Props{Closable: option.Some(true), CloseIcon: content.Bool(false)}, []string{`data-antgo-semantic-part="close"`}, []string{`data-antgo-icon="close"`}},
		{"object-false-icon", alert.Props{Close: &alert.CloseConfig{Icon: content.Bool(false)}}, []string{`data-antgo-icon="close"`}, nil},
		{"object-disabled", alert.Props{Close: &alert.CloseConfig{Disabled: true, Attrs: templ.Attributes{"aria-label": "custom"}}}, []string{`disabled`, `aria-label="custom"`}, nil},
		{"role-empty", alert.Props{Role: option.Some("")}, []string{`role=""`}, nil},
		{"role-null", alert.Props{Role: option.Null[string]()}, nil, []string{`role="alert"`}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, err := render(t, alert.New(tc.p))
			if err != nil {
				t.Fatal(err)
			}
			for _, v := range tc.parts {
				if !strings.Contains(s, v) {
					t.Errorf("missing %q", v)
				}
			}
			for _, v := range tc.absent {
				if strings.Contains(s, v) {
					t.Errorf("unexpected %q", v)
				}
			}
		})
	}
}
func TestOnlySelectedContentRunsOnceAndDescriptionIsReusable(t *testing.T) {
	var mu sync.Mutex
	calls := map[string]int{}
	node := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			mu.Lock()
			calls[name]++
			mu.Unlock()
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	component := alert.New(alert.Props{ID: "once", Title: node("title"), Message: node("unused-message"), Icon: node("icon"), ShowIcon: option.Some(true), Description: node("description"), Action: node("action"), CloseText: node("unused-text"), Close: &alert.CloseConfig{Icon: node("close")}})
	var wg sync.WaitGroup
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := render(t, component); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	for _, name := range []string{"title", "icon", "description", "action", "close"} {
		if calls[name] != 8 {
			t.Fatalf("%s ran %d", name, calls[name])
		}
	}
	if calls["unused-message"] != 0 || calls["unused-text"] != 0 {
		t.Fatal(calls)
	}
}
func TestProviderWholeObjectSemanticSnapshotAndNativeRoot(t *testing.T) {
	var seen alert.Props
	p := alert.Props{ID: "actual", Title: content.Text("T"), ShowIcon: option.Some(true), Style: semantic.Style{"padding": "7px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		seen = info.Props.(alert.Props)
		seen.Style["padding"] = "99px"
		return semantic.Slots{ClassNames: semantic.ClassNames{"title": "local-title"}}
	}}
	node := config.Provider(config.Props{Alert: &config.AlertConfig{Closable: option.Some(true), Variant: alert.Filled, InfoIcon: content.Text("i"), Config: semantic.Config{Class: "provider", Styles: semantic.Styles{"root": {"padding": "8px"}}}}}, alert.New(p), config.Provider(config.Props{Alert: &config.AlertConfig{}}, alert.New(alert.Props{ID: "reset"})))
	s, err := render(t, node)
	if err != nil {
		t.Fatal(err)
	}
	if seen.Type != alert.Info || seen.Variant != alert.Filled || seen.PrefixCls != "ant-alert" || !seen.Closable.Or(false) {
		t.Fatal("semantic normalization", seen)
	}
	if p.Style["padding"] != "7px" {
		t.Fatal("resolver changed caller")
	}
	if !strings.Contains(s, `id="actual" class="css-var-root ant-alert`) || !strings.Contains(s, `local-title`) {
		t.Fatal(s)
	}
	reset := s[strings.Index(s, `id="reset"`):]
	if strings.Contains(reset, `data-antgo-semantic-part="close"`) {
		t.Fatal("whole object did not reset")
	}
	if !strings.Contains(s, `id="actual-controller"`) {
		t.Fatal("missing stable controller")
	}
}
func TestInvalidContractsFailBeforeVisibleContent(t *testing.T) {
	count := 0
	node := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil }))
	cases := []alert.Props{{Type: "bogus"}, {Variant: "solid"}, {Closable: option.Some(true), Close: &alert.CloseConfig{}}, {Attrs: templ.Attributes{"onclick": "bad"}}, {Close: &alert.CloseConfig{Attrs: templ.Attributes{"data-antgo-forged": "yes"}}}, {ID: "x", Ref: alert.NewRef("y")}, {Style: semantic.Style{"padding": "1px;display:none"}}}
	for _, p := range cases {
		p.Title = node
		if _, err := render(t, alert.New(p)); err == nil {
			t.Fatal("accepted invalid props", p)
		}
	}
	if count != 0 {
		t.Fatal("invalid content executed", count)
	}
	_, err := render(t, antgo.Group(alert.New(alert.Props{ID: "collision"}), tag.New(tag.Props{ID: "collision-controller"})))
	if err == nil {
		t.Fatal("controller ID collision accepted")
	}
}
func TestBoundaryExplicitErrorStateAndTransparentFailure(t *testing.T) {
	count := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { count++; _, err := io.WriteString(w, "normal"); return err })
	s, err := render(t, alert.ErrorBoundary(alert.BoundaryProps{}, child))
	if err != nil || s != "normal" || count != 1 {
		t.Fatal(s, err, count)
	}
	s, err = render(t, alert.ErrorBoundary(alert.BoundaryProps{ID: "failure", Error: errors.New("failure <unsafe>"), Stack: "service.Save\nhandler.Update"}, child))
	if err != nil || count != 1 || !strings.Contains(s, "failure &lt;unsafe&gt;") || !strings.Contains(s, "<pre") {
		t.Fatal(s, err, count)
	}
	failure := errors.New("render-failed")
	_, err = render(t, alert.ErrorBoundary(alert.BoundaryProps{}, templ.ComponentFunc(func(context.Context, io.Writer) error { return failure })))
	if !errors.Is(err, failure) {
		t.Fatalf("render error swallowed: %v", err)
	}
}
func TestDOMEventAndLocalCloseBindingsAreAdmitted(t *testing.T) {
	flag := state.New("flag", false)
	c := alert.New(alert.Props{OnClick: event.Do[event.DOMEvent](state.Set(flag, true)), Close: &alert.CloseConfig{OnClose: event.Do[event.DOMEvent](state.Set(flag, false)), AfterClose: event.Do[struct{}](state.Set(flag, true))}})
	if _, err := render(t, c); err != nil {
		t.Fatal(err)
	}
}

func TestSemanticResolversPreserveNilAndEmptyPropsIndependently(t *testing.T) {
	for _, empty := range []bool{false, true} {
		t.Run(map[bool]string{false: "nil", true: "empty"}[empty], func(t *testing.T) {
			calls := 0
			inspect := func(info semantic.Info) semantic.Slots {
				p := info.Props.(alert.Props)
				calls++
				if (p.ClassNames != nil) != empty || (p.Style != nil) != empty || (p.Styles != nil) != empty {
					t.Error("map presence changed")
				}
				if len(p.ClassNames) != 0 || len(p.Style) != 0 {
					t.Error("resolver received prior mutation")
				}
				if p.ShowIcon.IsSet() || p.Title.IsSet() || p.Message.TextValue() != "Legacy" {
					t.Error("raw slot/default presence changed")
				}
				if empty {
					if p.Styles["description"] != nil {
						t.Error("inner nil style changed")
					}
					p.ClassNames["root"] = "mutated"
					p.Style["color"] = "red"
					p.Styles["description"] = semantic.Style{"color": "red"}
				}
				return semantic.Slots{}
			}
			registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:alert-semantics@1", Component: "Alert", Resolve: inspect})
			if err != nil {
				t.Fatal(err)
			}
			ref, err := registry.Ref("go:alert-semantics@1")
			if err != nil {
				t.Fatal(err)
			}
			app, err := antgo.New(antgo.Options{Semantics: registry})
			if err != nil {
				t.Fatal(err)
			}
			props := alert.Props{Message: content.Text("Legacy"), ResolveSemantic: inspect}
			if empty {
				props.ClassNames = semantic.ClassNames{}
				props.Style = semantic.Style{}
				props.Styles = semantic.Styles{"description": nil}
			}
			component := config.Provider(config.Props{Alert: &config.AlertConfig{Config: semantic.Config{Resolve: ref}}}, alert.New(props))
			if _, err = app.Prepare(context.Background(), antgo.PageProps{}, component); err != nil {
				t.Fatal(err)
			}
			if calls != 2 {
				t.Fatal(calls)
			}
		})
	}
}

func TestNativeIDCSSQuoteCannotTerminateHead(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	id := `alert</style><script>unsafe</script>`
	p, err := app.Prepare(context.Background(), antgo.PageProps{}, alert.New(alert.Props{ID: id, PrefixCls: "a<b", Style: semantic.Style{"padding": "3px"}, Title: content.Text("safe"), Closable: option.Some(true)}))
	if err != nil {
		t.Fatal(err)
	}
	var head bytes.Buffer
	if err = p.Head().Render(context.Background(), &head); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(head.String(), "<script>unsafe") || strings.Contains(head.String(), `[id="`+id) {
		t.Fatal("ID escaped style boundary")
	}
}

func TestProviderStatusIconPriority(t *testing.T) {
	defaults := config.AlertConfig{
		SuccessIcon: content.Text("provider-success"),
		InfoIcon:    content.Text("provider-info"),
		WarningIcon: content.Text("provider-warning"),
		ErrorIcon:   content.Text("provider-error"),
	}
	for _, status := range []alert.Type{alert.Success, alert.Info, alert.Warning, alert.Error} {
		t.Run(string(status), func(t *testing.T) {
			provider := "provider-" + string(status)
			for _, tc := range []struct {
				name string
				icon content.Node
				want string
			}{
				{"omitted", content.Node{}, provider},
				{"null", content.Null(), provider},
				{"local", content.Text("local"), "local"},
				{"false", content.Bool(false), ""},
				{"zero", content.Number(0), "0"},
			} {
				t.Run(tc.name, func(t *testing.T) {
					body, err := render(t, config.Provider(config.Props{Alert: &defaults}, alert.New(alert.Props{ID: "status", Type: status, ShowIcon: option.Some(true), Icon: tc.icon})))
					if err != nil {
						t.Fatal(err)
					}
					if !strings.Contains(body, `data-antgo-semantic-part-owner="status">`+tc.want+`</span>`) {
						t.Fatalf("unexpected %s icon, want %q in %s", status, tc.want, body)
					}
				})
			}
		})
	}
}

func TestProviderStatusIconNullishFallback(t *testing.T) {
	defaults := config.AlertConfig{SuccessIcon: content.Null(), WarningIcon: content.Bool(false), InfoIcon: content.Number(0), ErrorIcon: content.Text("")}
	for _, tc := range []struct {
		status alert.Type
		want   string
	}{
		{alert.Success, `data-antgo-icon="check-circle"`},
		{alert.Warning, `data-antgo-semantic-part-owner="status"></span>`},
		{alert.Info, `data-antgo-semantic-part-owner="status">0</span>`},
		{alert.Error, `data-antgo-semantic-part-owner="status"></span>`},
	} {
		t.Run(string(tc.status), func(t *testing.T) {
			body, err := render(t, config.Provider(config.Props{Alert: &defaults}, alert.New(alert.Props{ID: "status", Type: tc.status, ShowIcon: option.Some(true)})))
			if err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(body, tc.want) {
				t.Fatalf("expected %q in %s", tc.want, body)
			}
		})
	}
}
