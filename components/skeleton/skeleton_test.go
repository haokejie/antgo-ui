package skeleton_test

import (
	"bytes"
	"context"
	"errors"
	"io"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func prepare(t *testing.T, defaults config.Props, node templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(context.Background(), antgo.PageProps{Config: defaults}, node)
	if err != nil {
		return "", "", err
	}
	var body, head bytes.Buffer
	if err = page.Body().Render(context.Background(), &body); err == nil {
		err = page.Head().Render(context.Background(), &head)
	}
	return body.String(), head.String(), err
}
func TestLoadingPresenceSingleExecutionAndNoHiddenRootIdentity(t *testing.T) {
	for _, row := range []struct {
		loading  option.Value[bool]
		skeleton bool
	}{{option.Value[bool]{}, true}, {option.Some(true), true}, {option.Some(false), false}, {option.Null[bool](), false}} {
		calls := 0
		child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls++
			return input.New(input.Props{ID: "shared-root"}).Render(ctx, w)
		})
		body, head, err := prepare(t, config.Props{}, skeleton.New(skeleton.Props{ID: "shared-root", Loading: row.loading}, child))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(body, `data-antgo-component="skeleton"`) != row.skeleton || (calls == 0) != row.skeleton {
			t.Fatal(row.skeleton, calls, body)
		}
		if !strings.Contains(head, "skeleton-") || strings.Contains(body, `data-antgo-component="input"`) == row.skeleton {
			t.Fatal(body, head)
		}
	}
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return errors.New("selected child failed") })
	_, _, err := prepare(t, config.Props{}, skeleton.New(skeleton.Props{Loading: option.Some(false)}, child))
	if err == nil || !strings.Contains(err.Error(), "selected child failed") || calls != 1 {
		t.Fatal(err, calls)
	}
}
func TestMergedDefaultsAndRawPresenceAreIndependentSnapshots(t *testing.T) {
	widths := []any{"20%", "40%"}
	p := skeleton.Props{Paragraph: skeleton.ParagraphConfig{Width: widths}, Styles: semantic.Styles{"title": {"height": "18px"}}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(skeleton.Props)
		if p.ID != "" || p.PrefixCls != "" || p.Loading.IsSet() || p.Avatar != false || p.Title != true {
			t.Fatal(p)
		}
		para := p.Paragraph.(skeleton.ParagraphConfig)
		para.Width.([]any)[0] = "99%"
		p.Styles["title"]["height"] = "999px"
		return semantic.Slots{Styles: semantic.Styles{"title": {"width": "75%"}}}
	}}
	body, head, err := prepare(t, config.Props{}, skeleton.New(p))
	if err != nil || widths[0] != "20%" || p.Styles["title"]["height"] != "18px" || !strings.Contains(head, "width:20%") || strings.Contains(head, "999px") {
		t.Fatal(err, body, head)
	}
}
func TestMainSlotDefaultsWidthsRowsAndIgnoredObjectStyles(t *testing.T) {
	for _, row := range []struct {
		avatar, title, paragraph bool
		rows                     int
		titleWidth, tail         string
		shape                    string
	}{{false, true, true, 3, "38%", "61%", ""}, {true, true, true, 2, "50%", "", "circle"}, {true, true, false, 0, "", "", "square"}, {true, false, true, 2, "", "61%", "circle"}, {false, false, false, 0, "", "", ""}} {
		body, head, err := prepare(t, config.Props{}, skeleton.New(skeleton.Props{ID: "main", Avatar: row.avatar, Title: row.title, Paragraph: row.paragraph}))
		if err != nil || strings.Count(body, `data-antgo-skeleton-part="row"`) != row.rows {
			t.Fatal(err, body)
		}
		if row.titleWidth != "" && !strings.Contains(head, "width:"+row.titleWidth) {
			t.Fatal(head)
		}
		if row.tail != "" && !strings.Contains(head, "width:"+row.tail) {
			t.Fatal(head)
		}
		if row.avatar && !strings.Contains(body, `ant-skeleton-avatar-`+row.shape) {
			t.Fatal(body)
		}
	}
	body, head, err := prepare(t, config.Props{}, skeleton.New(skeleton.Props{ID: "zero", Avatar: skeleton.AvatarConfig{Size: 0, Style: semantic.Style{"width": "999px"}}, Title: skeleton.TitleConfig{Width: 0, Style: semantic.Style{"height": "999px"}, Class: option.Some("")}, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(0), Style: semantic.Style{"height": "999px"}}, Styles: semantic.Styles{"title": {"height": "17px"}}}))
	if err != nil || strings.Contains(head, "999px") || !strings.Contains(head, "width:0px") || strings.Contains(body, `data-antgo-skeleton-part="row"`) || !strings.Contains(head, "height:17px") {
		t.Fatal(err, body, head)
	}
}
func TestElementSizeStyleProviderIsolationAndNativeTags(t *testing.T) {
	defaults := config.Props{ComponentSize: config.Large, Skeleton: &semantic.Config{Class: "provider-only-main", Styles: semantic.Styles{"root": {"height": "99px"}}}}
	body, head, err := prepare(t, defaults, antgo.Group(skeleton.New(skeleton.Props{ID: "main"}), skeleton.Avatar(skeleton.ElementProps{ID: "a", Size: 0, Styles: semantic.Styles{"root": {"height": "21px"}, "content": {"width": "22px"}}, Style: semantic.Style{"width": "23px"}}), skeleton.Button(skeleton.ElementProps{ID: "b", Shape: "square"}), skeleton.Input(skeleton.ElementProps{ID: "i", Block: true}), skeleton.Node(skeleton.ElementProps{ID: "n"}), skeleton.Image(skeleton.ElementProps{ID: "img"})))
	if err != nil || classCount(body, "provider-only-main") != 1 || strings.Contains(body, "<button") || strings.Contains(body, "<input") || strings.Count(body, "<svg") != 1 {
		t.Fatal(err, body)
	}
	for _, s := range []string{`data-antgo-skeleton-size="large"`, `data-antgo-skeleton-block="true"`, `Image placeholder`, `viewBox="0 0 1098 1024"`} {
		if !strings.Contains(body, s) {
			t.Fatal(s, body)
		}
	}
	for _, s := range []string{"height:21px", "width:23px", "height:0px", "line-height:0px"} {
		if !strings.Contains(head, s) {
			t.Fatal(s, head)
		}
	}
}
func TestProviderWholeObjectAndLoadedCompactContext(t *testing.T) {
	body, _, err := prepare(t, config.Props{Skeleton: &semantic.Config{Class: "inherited"}}, antgo.Group(skeleton.New(skeleton.Props{}), config.Provider(config.Props{Skeleton: &semantic.Config{}}, skeleton.New(skeleton.Props{})), space.Compact(space.CompactProps{Size: config.Small}, skeleton.New(skeleton.Props{Loading: option.Some(false)}, input.New(input.Props{ID: "inside"})))))
	if err != nil || classCount(body, "inherited") != 1 || !strings.Contains(body, `data-antgo-input-size="small"`) || !strings.Contains(body, `data-antgo-compact-first="true"`) {
		t.Fatal(err, body)
	}
}
func TestOwnedNestedStylesAndSelectedBodiesOnly(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return skeleton.Node(skeleton.ElementProps{ID: "inner"}).Render(ctx, w)
	})
	body, head, err := prepare(t, config.Props{}, skeleton.Node(skeleton.ElementProps{ID: "outer", Styles: semantic.Styles{"content": {"width": "180px"}}}, child))
	if err != nil || calls != 1 || !strings.Contains(head, `[data-antgo-semantic-part-owner="outer"]`) || strings.Count(body, `data-antgo-component="skeleton"`) != 2 {
		t.Fatal(err, calls, body, head)
	}
	calls = 0
	_, _, err = prepare(t, config.Props{}, skeleton.Image(skeleton.ElementProps{}))
	if err != nil || calls != 0 {
		t.Fatal(err, calls)
	}
}
func TestInvalidPropsAndStylesFailBeforeNodeBody(t *testing.T) {
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	for _, node := range []templ.Component{skeleton.New(skeleton.Props{Avatar: "bad"}, child),
		skeleton.New(skeleton.Props{Avatar: skeleton.AvatarConfig{PrefixCls: " "}}, child),
		skeleton.New(skeleton.Props{Title: skeleton.TitleConfig{PrefixCls: "two classes"}}, child),
		skeleton.New(skeleton.Props{Paragraph: skeleton.ParagraphConfig{PrefixCls: "bad\nname"}}, child), skeleton.New(skeleton.Props{Title: skeleton.TitleConfig{Width: true}}, child), skeleton.Avatar(skeleton.ElementProps{Size: "huge"}), skeleton.Button(skeleton.ElementProps{Size: 30}), skeleton.Input(skeleton.ElementProps{Shape: "circle"}), skeleton.Node(skeleton.ElementProps{Style: semantic.Style{"color": "red;display:none"}}, child), skeleton.New(skeleton.Props{Paragraph: skeleton.ParagraphConfig{Width: []any{true}}}, child)} {
		if _, _, err := prepare(t, config.Props{}, node); err == nil {
			t.Fatal("invalid accepted")
		}
	}
	if calls != 0 {
		t.Fatal(calls)
	}
}

func classCount(body, name string) int {
	return len(regexp.MustCompile(` class="[^"]*\b`+name+`\b[^"]*"`).FindAllString(body, -1))
}

func TestParagraphWidthSnapshotsPreserveConcreteTypeAndNil(t *testing.T) {
	for _, width := range []any{[]string(nil), [2]string{"20%", "40%"}, []int{20, 40}} {
		_, _, err := prepare(t, config.Props{}, skeleton.New(skeleton.Props{Paragraph: skeleton.ParagraphConfig{Width: width}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			got := info.Props.(skeleton.Props).Paragraph.(skeleton.ParagraphConfig).Width
			if reflect.TypeOf(got) != reflect.TypeOf(width) {
				t.Fatalf("width type changed: %T -> %T", width, got)
			}
			value := reflect.ValueOf(got)
			if value.Kind() == reflect.Slice && value.IsNil() != reflect.ValueOf(width).IsNil() {
				t.Fatal("nil presence changed")
			}
			if values, ok := got.([]int); ok {
				values[0] = 999
			}
			return semantic.Slots{}
		}}))
		if err != nil {
			t.Fatal(err)
		}
		if values, ok := width.([]int); ok && values[0] != 20 {
			t.Fatal("snapshot mutated caller")
		}
	}
}

func TestSemanticRawMapsPreserveNilAndExplicitEmpty(t *testing.T) {
	for _, present := range []bool{false, true} {
		p := skeleton.Props{}
		if present {
			p.ClassNames = semantic.ClassNames{}
			p.Styles = semantic.Styles{"title": nil}
		}
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			got := info.Props.(skeleton.Props)
			if (got.ClassNames != nil) != present || (got.Styles != nil) != present || got.Style != nil || got.Attrs != nil {
				t.Fatal(got)
			}
			if present && got.Styles["title"] != nil {
				t.Fatal("nil inner style changed")
			}
			return semantic.Slots{}
		}
		if _, _, err := prepare(t, config.Props{}, skeleton.New(p)); err != nil {
			t.Fatal(err)
		}
	}
}
