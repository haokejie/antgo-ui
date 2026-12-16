package result_test

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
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
	p, err := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if err != nil {
		return "", err
	}
	var b bytes.Buffer
	err = p.Body().Render(t.Context(), &b)
	return b.String(), err
}
func TestOnlySelectedSlotsRenderOnceAndReusable(t *testing.T) {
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
	c := result.New(result.Props{ID: "repeat", Status: result.NotFound, Icon: node("ignored-icon"), Title: node("title"), SubTitle: node("subtitle"), Extra: node("extra"), Body: node("body")}, node("children").Component())
	var wg sync.WaitGroup
	for range 4 {
		wg.Go(func() {
			if _, err := render(t, c); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	for _, name := range []string{"title", "subtitle", "extra", "body", "children"} {
		if calls[name] != 4 {
			t.Fatal(name, calls)
		}
	}
	if calls["ignored-icon"] != 0 {
		t.Fatal(calls)
	}
	failure := errors.New("Result child failure")
	count := 0
	_, err := render(t, result.New(result.Props{}, templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return failure })))
	if !errors.Is(err, failure) || count != 1 {
		t.Fatal("render error/call count changed", err, count)
	}
}
func TestBodyLogicalPresenceAndTemplSlot(t *testing.T) {
	for _, tc := range []struct {
		name    string
		c       templ.Component
		present bool
	}{
		{"omitted", result.New(result.Props{}), false}, {"empty-slice", result.New(result.Props{}, []templ.Component{}...), true},
		{"false", result.New(result.Props{Body: content.Bool(false)}), false}, {"zero", result.New(result.Props{Body: content.Number(0)}), true},
		{"opaque", result.New(result.Props{}, templ.NopComponent), true}, {"explicit-off", result.New(result.Props{HasBody: option.Some(false)}, templ.NopComponent), false},
		{"explicit-on", result.New(result.Props{HasBody: option.Some(true)}), true},
		{"templ-slot-explicit-empty", templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return result.New(result.Props{HasBody: option.Some(true)}).Render(templ.WithChildren(ctx, templ.NopComponent), w)
		}), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s, err := render(t, tc.c)
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(s, `data-antgo-semantic-part="body"`) != tc.present {
				t.Fatal("body presence", s)
			}
		})
	}
}
func TestSemanticSnapshotsProviderReplaceAndRef(t *testing.T) {
	for _, empty := range []bool{false, true} {
		t.Run(map[bool]string{false: "nil", true: "empty"}[empty], func(t *testing.T) {
			calls := 0
			inspect := func(info semantic.Info) semantic.Slots {
				p := info.Props.(result.Props)
				calls++
				if p.Status != result.Info || p.PrefixCls != "" || p.ID != "" || p.Title.IsSet() {
					t.Error("only status should be normalized", p)
				}
				if (p.ClassNames != nil) != empty || (p.Style != nil) != empty || (p.Styles != nil) != empty {
					t.Error("nil/empty map changed")
				}
				if len(p.ClassNames) > 0 || len(p.Style) > 0 {
					t.Error("prior resolver mutation leaked")
				}
				if empty {
					if p.Styles["body"] != nil {
						t.Error("inner nil changed")
					}
					p.ClassNames["root"] = "mutated"
					p.Style["color"] = "red"
					p.Styles["body"] = semantic.Style{"color": "red"}
				}
				return semantic.Slots{}
			}
			registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:result-test@1", Component: "Result", Resolve: inspect})
			if err != nil {
				t.Fatal(err)
			}
			ref, err := registry.Ref("go:result-test@1")
			if err != nil {
				t.Fatal(err)
			}
			app, err := antgo.New(antgo.Options{Semantics: registry})
			if err != nil {
				t.Fatal(err)
			}
			p := result.Props{ResolveSemantic: inspect}
			if empty {
				p.ClassNames = semantic.ClassNames{}
				p.Style = semantic.Style{}
				p.Styles = semantic.Styles{"body": nil}
			}
			if _, err = app.Prepare(t.Context(), antgo.PageProps{}, config.Provider(config.Props{Result: &semantic.Config{Resolve: ref}}, result.New(p))); err != nil {
				t.Fatal(err)
			}
			if calls != 2 {
				t.Fatal(calls)
			}
		})
	}
	ref := result.NewRef("actual-result")
	s, err := render(t, config.Provider(config.Props{Result: &semantic.Config{Class: "outer", Style: semantic.Style{"padding": "8px"}}}, result.New(result.Props{Ref: ref, Style: semantic.Style{"padding": "3px"}}), config.Provider(config.Props{Result: &semantic.Config{}}, result.New(result.Props{ID: "reset-result"}))))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(s, `id="actual-result"`) || !strings.Contains(s, "outer") {
		t.Fatal(s)
	}
	reset := s[strings.Index(s, `id="reset-result"`):]
	if strings.Contains(reset, "outer") {
		t.Fatal("Provider.Result did not replace")
	}
}
func TestInvalidInputsFailBeforeContent(t *testing.T) {
	count := 0
	node := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { count++; return nil }))
	for _, p := range []result.Props{{Status: "unknown"}, {HasBody: option.Null[bool]()}, {ID: "a", Ref: result.NewRef("b")}, {Attrs: templ.Attributes{"onclick": "bad"}}, {Attrs: templ.Attributes{"data-antgo-forged": "true"}}, {Styles: semantic.Styles{"subtitle": {"color": "red"}}}, {Style: semantic.Style{"color": "red;display:none"}}} {
		p.Title = node
		if _, err := render(t, result.New(p)); err == nil {
			t.Fatal("accepted invalid result", p)
		}
	}
	if count != 0 {
		t.Fatal("invalid contract ran user content", count)
	}
}
func TestBreakingWarningUTF16AndSuccessfulPublication(t *testing.T) {
	for _, development := range []bool{false, true} {
		for _, icon := range []string{"ab", "😀", "😀a", "abc"} {
			count := 0
			app, err := antgo.New(antgo.Options{Development: development, WarningHandler: func(w antgo.Warning) {
				count++
				if w.Level != "error" || w.Component != "Result" {
					t.Error(w)
				}
			}})
			if err != nil {
				t.Fatal(err)
			}
			c := config.Provider(config.Props{Warning: &config.WarningConfig{Strict: option.Some(false)}}, result.New(result.Props{Status: result.Forbidden, Icon: content.Text(icon)}))
			if _, err = app.Prepare(t.Context(), antgo.PageProps{}, c); err != nil {
				t.Fatal(err)
			}
			want := 0
			if development && (icon == "😀a" || icon == "abc") {
				want = 1
			}
			if count != want {
				t.Fatal(icon, development, count, want)
			}
			count = 0
			failure := errors.New("late")
			_, err = app.Prepare(t.Context(), antgo.PageProps{}, antgo.Group(c, templ.ComponentFunc(func(context.Context, io.Writer) error { return failure })))
			if !errors.Is(err, failure) || count != 0 {
				t.Fatal("failed render published warning", err, count)
			}
		}
	}
}

func TestSemanticPropsKeepRawRefAttrsAndChosenSlotOrder(t *testing.T) {
	calls := []string{}
	makeNode := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls = append(calls, name)
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	p := result.Props{Ref: result.NewRef("ref-root"), Attrs: templ.Attributes{"aria-label": "raw"}, Icon: makeNode("icon"), Title: makeNode("title"), SubTitle: makeNode("subtitle"), Extra: makeNode("extra"), Body: makeNode("body"), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		raw := info.Props.(result.Props)
		if raw.ID != "" || raw.Ref.ID() != "ref-root" || raw.Attrs["aria-label"] != "raw" || raw.Status != result.Info {
			t.Error("raw caller snapshot changed", raw)
		}
		raw.Attrs["aria-label"] = "mutated"
		return semantic.Slots{}
	}}
	s, err := render(t, result.New(p))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(calls, ",") != "icon,title,subtitle,extra,body" || !strings.Contains(s, `aria-label="raw"`) {
		t.Fatal(calls, s)
	}
}
