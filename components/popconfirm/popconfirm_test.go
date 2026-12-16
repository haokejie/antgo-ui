package popconfirm

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func renderConfirm(t *testing.T, c templ.Component) (string, protocol.TooltipConfig, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", protocol.TooltipConfig{}, err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, c)
	if err != nil {
		return "", protocol.TooltipConfig{}, err
	}
	var out bytes.Buffer
	if err = page.Body().Render(t.Context(), &out); err != nil {
		return "", protocol.TooltipConfig{}, err
	}
	match := regexp.MustCompile(`data-antgo-component="popover"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(out.String())
	if len(match) != 2 {
		t.Fatal("missing Popconfirm Popover source")
	}
	wire, err := protocol.Decode[protocol.TooltipConfig]("TooltipConfig", []byte(html.UnescapeString(match[1])))
	return out.String(), wire, err
}

func TestFiniteContentAndButtonDeclarationsAreCapturedOnce(t *testing.T) {
	calls := map[string]int{}
	view := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	props := Props{ID: "once", Title: view("title-once"), Description: view("description-once"), Icon: view("icon-once"), OkText: view("ok-once"), CancelText: view("cancel-once"), ClassNames: semantic.ClassNames{"icon": "original-icon"}, OkButtonProps: &button.Props{Class: "original-button", Attrs: templ.Attributes{"data-business": "original"}}}
	c := New(props, templ.Raw("trigger-once"))
	props.ClassNames["icon"] = "mutated-icon"
	props.OkButtonProps.Class = "mutated-button"
	props.OkButtonProps.Attrs["data-business"] = "mutated"
	out, wire, err := renderConfirm(t, c)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"title-once", "description-once", "icon-once", "ok-once", "cancel-once"} {
		if calls[name] != 1 || strings.Count(out, name) != 1 {
			t.Fatalf("%s source rendered %d times", name, calls[name])
		}
	}
	if wire.Popconfirm == nil || wire.Overlay == nil || wire.Overlay.TitleRenderable || !wire.Overlay.ContentRenderable || len(wire.Semantics) != 2 {
		t.Fatal("must use one Popover controller with finite overlay")
	}
	if !strings.Contains(out, "original-button") || !strings.Contains(out, "original-icon") || strings.Contains(out, "mutated") {
		t.Fatal("New did not capture button/semantic declarations")
	}
}

func TestNullishSlotsZeroIconAndDisabledControlledOpen(t *testing.T) {
	out, wire, err := renderConfirm(t, New(Props{ID: "zeros", Title: content.Number(0), Description: content.Bool(false), Icon: content.Number(0), Open: option.Some(true), Disabled: option.Some(true), ShowCancel: option.Some(false), OkText: content.Number(0)}, templ.Raw("trigger")))
	if err != nil {
		t.Fatal(err)
	}
	if wire.Popconfirm == nil || !wire.Popconfirm.Disabled || wire.Disabled || !wire.Open || !wire.Controlled {
		t.Fatal("disabled must gate trigger proposals without hiding controlled open")
	}
	if !strings.Contains(out, `data-antgo-semantic-part="confirmTitle"`) || strings.Contains(out, `data-antgo-semantic-part="confirmContent"`) || strings.Contains(out, `data-antgo-semantic-part="confirmIcon"`) || strings.Contains(out, `data-antgo-popconfirm-action="cancel"`) {
		t.Fatal("renderability/zero icon/cancel presence changed")
	}
	if !strings.Contains(out, `-message">0<div`) {
		t.Fatal("native icon && renders numeric zero before message text")
	}
	_, wire, err = renderConfirm(t, New(Props{ID: "empty", Title: content.Text(""), Description: content.Null(), Icon: content.Null(), Open: option.Null[bool](), Trigger: []string{}}, templ.Raw("trigger")))
	if err != nil || wire.Open || !wire.Controlled || wire.Triggers == nil || len(wire.Triggers) != 0 {
		t.Fatal("explicit null open or empty triggers lost", err)
	}
}

func TestLoadingOverrideAndLegacyDanger(t *testing.T) {
	for _, test := range []struct {
		props    Props
		override bool
	}{
		{Props{}, false},
		{Props{OkButtonProps: &button.Props{}}, false},
		{Props{OkButtonProps: &button.Props{Loading: button.LoadingConfig{Active: true}}}, true},
		{Props{OkButtonLoading: &button.LoadingConfig{}}, true},
	} {
		if loadingOverride(test.props) != test.override {
			t.Fatal("loading presence lost")
		}
	}
	_, wire, err := renderConfirm(t, New(Props{ID: "danger", OkType: "danger", OkButtonLoading: &button.LoadingConfig{}}, templ.Raw("trigger")))
	if err != nil || wire.Popconfirm == nil || !wire.Popconfirm.LoadingOverride {
		t.Fatal("explicit loading=false lost", err)
	}
}
