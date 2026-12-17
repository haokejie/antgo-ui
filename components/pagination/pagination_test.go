package pagination

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestTrustedProgramUsesNativeWindowAndCancellation(t *testing.T) {
	e, err := newEvaluator(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	defer e.cancel()
	var plan pagePlan
	if err = e.export("plan", &plan, map[string]any{"total": 500, "boundary": 50, "showPrevNextJumpers": true}, 25, 10); err != nil {
		t.Fatal(err)
	}
	if plan.Current != 25 || plan.AllPages != "50" || len(plan.Items) != 9 || plan.Items[1].Page != "1" || plan.Items[3].Page != "24" || !plan.Changer {
		t.Fatalf("invalid native plan: %#v", plan)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err = newEvaluator(ctx); err == nil {
		t.Fatal("cancelled evaluator started")
	}
}
func TestSSRContentExecutesOnceAndKeepsSizeOmission(t *testing.T) {
	calls := map[string]int{}
	view := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	props := Props{ID: "pagination-once", Current: option.Some(2.0), PageSize: option.Some(10.0), Total: 95, ShowSizeChanger: false, PrevIcon: view("prev"), ShowTotal: func(TotalInfo) content.Node { calls["total-callback"]++; return view("total") }, ItemRender: func(info ItemRenderInfo) content.Node { calls[string(info.Type)+"-callback"]++; return info.Original }}
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(props))
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = page.Body().Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"prev", "total", "total-callback", "prev-callback", "next-callback", "jump-prev-callback", "jump-next-callback"} {
		if calls[name] != 1 {
			t.Fatalf("%s ran %d times", name, calls[name])
		}
	}
	if strings.Contains(out.String(), "ant-pagination-middle") {
		t.Fatal("omitted native size became middle")
	}
	if !regexp.MustCompile(`<a [^>]*aria-current="page"[^>]*rel="nofollow"[^>]*>2</a>`).MatchString(out.String()) {
		t.Fatal("default page label was not rendered")
	}
	if !strings.Contains(out.String(), `data-antgo-pagination-root="pagination-once"`) {
		t.Fatal("missing actual list")
	}
}
func TestInvalidDeclarationAndUnregisteredLocalCallbacksDoNotRunBusinessContent(t *testing.T) {
	calls := 0
	show := func(TotalInfo) content.Node { calls++; return content.Text("total") }
	var out bytes.Buffer
	if err := New(Props{Total: math.NaN(), ShowTotal: show}).Render(t.Context(), &out); err == nil || calls != 0 || out.Len() != 0 {
		t.Fatal("invalid declaration reached business callback", err, calls)
	}
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, New(Props{Total: 95, ShowTotal: show})); err == nil || !strings.Contains(err.Error(), "NewRenderer") || calls != 0 {
		t.Fatal("unregistered callback accepted", err, calls)
	}
}

func TestSizeChangerSubstitutionOwnsValueAndChangeCommand(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	options := []any{10, "25", 50}
	p := Props{ID: "custom", Total: 180, DefaultPageSize: option.Some(25.0), ShowSizeChanger: true, Disabled: true, PageSizeOptions: options,
		Components: Components{SizeChanger: func(info SizeChangerInfo) templ.Component {
			calls++
			if info.Value != 25 || !info.Disabled || info.Class != "ant-pagination-options-size-changer" || len(info.Options) != 3 || info.Options[1] != 25 || info.AriaLabel == "" {
				t.Error("wrong props", info)
			}
			command, err := info.OnChange(50).JSON(t.Context())
			if err != nil || !strings.Contains(string(command), `"type":"pagination.resize"`) || !strings.Contains(string(command), `"target":"custom"`) {
				t.Error(string(command), err)
			}
			if _, err = info.OnChange(math.Inf(1)).JSON(t.Context()); err == nil {
				t.Error("accepted invalid size")
			}
			info.Options[1] = 99
			return info.ValueText()
		}}}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(p))
	if err != nil {
		t.Fatal(err)
	}
	var result bytes.Buffer
	if err = page.Body().Render(t.Context(), &result); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || !strings.Contains(result.String(), `data-antgo-pagination-size-value="custom">25`) || strings.Contains(result.String(), `data-antgo-component="selectbox"`) || options[1] != "25" {
		t.Error("size changer not substituted once")
	}
	p.ShowSizeChanger = false
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, New(p)); err != nil || calls != 1 {
		t.Error("hidden size changer rendered", err)
	}
	p.ShowSizeChanger = true
	p.Components.SizeChanger = func(SizeChangerInfo) templ.Component { return nil }
	if _, err = app.Prepare(t.Context(), antgo.PageProps{}, New(p)); err == nil {
		t.Error("accepted nil size changer")
	}
}
