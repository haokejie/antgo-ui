package button_test

import (
	"context"
	"errors"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestButtonLoadingBranchesUseNativeWrapperAndPresence(t *testing.T) {
	for _, tc := range []struct {
		name, kind string
		props      button.Props
	}{
		{"empty", "", button.Props{}},
		{"delayed-default", "", button.Props{Loading: button.LoadingConfig{Active: true, Delay: 100}}},
		{"default", "default", button.Props{Loading: button.LoadingConfig{Active: true}}},
		{"regular", "regular", button.Props{Icon: antgo.Text("I")}},
		{"delayed-keeps-regular", "regular", button.Props{Icon: antgo.Text("I"), Loading: button.LoadingConfig{Active: true, Delay: 100}}},
		{"default-replaces-regular", "default", button.Props{Icon: antgo.Text("I"), Loading: button.LoadingConfig{Active: true}}},
		{"custom", "custom", button.Props{Loading: button.LoadingConfig{Active: true, Icon: antgo.Text("C")}}},
		{"custom-replaces-regular", "custom", button.Props{Icon: antgo.Text("I"), Loading: button.LoadingConfig{Active: true, Icon: antgo.Text("C")}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, body, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{}, button.New(tc.props, antgo.Text("Load")))
			if err != nil {
				t.Fatal(err)
			}
			live := regexp.MustCompile(`(?s)<template\b[^>]*>.*?</template>`).ReplaceAllString(body, "")
			kinds := regexp.MustCompile(`data-antgo-btn-icon-kind="([^"]*)"`).FindAllStringSubmatch(live, -1)
			if tc.kind == "" {
				if len(kinds) != 0 {
					t.Fatal("inactive loading left a live icon", live)
				}
			} else if len(kinds) != 1 || kinds[0][1] != tc.kind {
				t.Fatal("unexpected active icon branch", live)
			}
			if tc.kind == "custom" && strings.Contains(live, "ant-btn-loading-icon") {
				t.Fatal("custom content received default spinner motion classes", live)
			}
			wrapper := regexp.MustCompile(`<span[^>]*data-antgo-btn-icon-kind[^>]*>`).FindString(live)
			if strings.Contains(wrapper, `hidden`) {
				t.Fatal("icon presence was simulated with hidden content", live)
			}
		})
	}
}

func TestButtonPreparesEachIconOnceAndDefersInactiveStyles(t *testing.T) {
	for _, state := range []struct {
		active bool
		delay  int
	}{{false, 0}, {true, 0}, {true, 100}} {
		regularCalls, customCalls := 0, 0
		prepared := func(id string, calls *int, color string) templ.Component {
			return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				*calls += 1
				return element.New("span", element.Props{ID: id, Style: semantic.Style{"color": color}}, antgo.Text(id)).Render(ctx, w)
			})
		}
		regularColor, customColor := "rgb(12, 34, 56)", "rgb(65, 43, 21)"
		head, body, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{}, button.New(button.Props{Icon: prepared("regular-child", &regularCalls, regularColor), Loading: button.LoadingConfig{Active: state.active, Delay: state.delay, Icon: prepared("custom-child", &customCalls, customColor)}}, antgo.Text("Load")))
		wantRegular, wantCustom := 1, 0
		if state.active {
			wantCustom = 1
			if state.delay == 0 {
				wantRegular = 0
			}
		}
		if err != nil || regularCalls != wantRegular || customCalls != wantCustom {
			t.Fatalf("state=%+v calls=%d/%d err=%v", state, regularCalls, customCalls, err)
		}
		visible := state.active && state.delay == 0
		if strings.Contains(head, regularColor) == visible || strings.Contains(head, customColor) != visible {
			t.Fatal("inactive branch published styles", head)
		}
		if strings.Contains(body, `data-antgo-button-icon-source="regular"`) != (wantRegular == 1) || strings.Contains(body, `data-antgo-button-icon-source="custom"`) != (wantCustom == 1) {
			t.Fatal("unreachable content was prepared", body)
		}
	}
}

func TestButtonInactiveIconPreparationPropagatesErrors(t *testing.T) {
	want := errors.New("invalid bounded icon")
	bad := templ.ComponentFunc(func(context.Context, io.Writer) error { return want })
	_, _, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{}, button.New(button.Props{Loading: button.LoadingConfig{Active: true, Delay: 100, Icon: bad}}, antgo.Text("Load")))
	if !errors.Is(err, want) {
		t.Fatalf("inactive content error lost: %v", err)
	}
}

func TestButtonMutuallyExclusiveImmediateIconsMayReuseIdentity(t *testing.T) {
	for _, active := range []bool{false, true} {
		shared := element.New("span", element.Props{ID: "shared-icon"}, antgo.Text("Icon"))
		_, _, _, err := buttonProviderRender(t, antgo.Options{}, config.Props{}, button.New(button.Props{Icon: shared, Loading: button.LoadingConfig{Active: active, Icon: shared}}, antgo.Text("Load")))
		if err != nil {
			t.Fatalf("unreachable branch claimed the same identity: %v", err)
		}
	}
}
