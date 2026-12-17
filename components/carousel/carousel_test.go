package carousel

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"regexp"
	"strings"
	"testing"
)

func direct(t *testing.T, p Props) (string, map[string]any, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var b bytes.Buffer
	err = New(p).Render(ctx, &b)
	if err != nil {
		return b.String(), nil, err
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing controller descriptor")
	}
	var wire map[string]any
	err = json.Unmarshal([]byte(html.UnescapeString(m[1])), &wire)
	return b.String(), wire, err
}
func TestPhysicalRolesRenderIndependentRealGoControls(t *testing.T) {
	calls := map[string]int{}
	p := Props{ID: "carousel-roles"}
	for i := 0; i < 3; i++ {
		p.Slides = append(p.Slides, Slide{ContentFor: func(role Role, index int) templ.Component {
			calls[fmt.Sprintf("%s:%d", role, index)]++
			return input.New(input.Props{DefaultValue: option.Some("draft")})
		}})
	}
	body, wire, err := direct(t, p)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"pre:2", "original:0", "original:1", "original:2", "post:0"}
	if len(calls) != len(want) {
		t.Fatal(calls)
	}
	for _, key := range want {
		if calls[key] != 1 {
			t.Fatal(key, calls)
		}
	}
	if strings.Count(body, `data-antgo-component="input"`) != 5 || strings.Count(body, `data-antgo-carousel-child=`) != 5 {
		t.Fatal("physical content instances differ")
	}
	ids := map[string]bool{}
	for _, match := range regexp.MustCompile(`\bid="([^"]+)"`).FindAllStringSubmatch(body, -1) {
		if ids[match[1]] {
			t.Fatal("duplicate physical id", match[1])
		}
		ids[match[1]] = true
	}
	s := wire["settings"].(map[string]any)
	if s["draggable"] != false || s["waitForAnimate"] != false || wire["dots"] != true || s["arrows"] != false {
		t.Fatal("wrapper defaults differ", s)
	}
}
func TestExplicitChildIDsStillRejectCloneDuplicates(t *testing.T) {
	p := Props{Slides: []Slide{{Content: input.New(input.Props{ID: "duplicate-child"})}, {Content: input.New(input.Props{})}}}
	if _, _, err := direct(t, p); err == nil {
		t.Fatal("accepted duplicate original/clone explicit child id")
	}
}
func TestVariableWidthSSRAcceptsEmptyAndFadeSlides(t *testing.T) {
	empty, _, err := direct(t, Props{VariableWidth: option.Some(true), CenterMode: option.Some(true)})
	if err != nil || strings.Contains(empty, "data-antgo-carousel-slide=") {
		t.Fatal("empty variable-width Carousel", err)
	}
	fade, _, err := direct(t, Props{VariableWidth: option.Some(true), Effect: Fade, Slides: []Slide{
		{Width: option.Some(120.0)}, {Width: option.Some(160.0)},
	}})
	if err != nil || strings.Count(fade, "data-antgo-carousel-slide=") != 2 {
		t.Fatal("variable-width fade Carousel", err)
	}
}

func TestDotPlacementAndExplicitFalseVerticalFollowWrapper(t *testing.T) {
	for _, tc := range []struct {
		p             Props
		vertical, rtl bool
	}{{Props{DotPlacement: Start}, true, false}, {Props{DotPosition: "right", Vertical: option.Some(false), RTL: option.Some(true)}, false, true}} {
		_, wire, err := direct(t, tc.p)
		if err != nil {
			t.Fatal(err)
		}
		s := wire["settings"].(map[string]any)
		if s["vertical"] != tc.vertical || s["rtl"] != tc.rtl || s["verticalSwiping"] != tc.vertical {
			t.Fatal(s)
		}
	}
}
func TestBoundPlacementRetainsHorizontalRTLWithVerticalFirstRender(t *testing.T) {
	pos := state.New("carousel-placement", Start)
	body, wire, err := direct(t, Props{BindDotPlacement: state.Bind(pos), RTL: option.Some(true), Arrows: true, Slides: []Slide{{}, {}, {}}})
	if err != nil {
		t.Fatal(err)
	}
	settings := wire["settings"].(map[string]any)
	if settings["rtl"] != true || wire["dotPlacement"] != "start" || wire["dotPlacementBinding"] == nil {
		t.Fatal("horizontal direction or placement was lost", wire)
	}
	if !strings.Contains(body, "ant-carousel-vertical") || strings.Contains(body, "ant-carousel-rtl") {
		t.Fatal("vertical SSR should suppress horizontal RTL")
	}
	if _, _, err = direct(t, Props{BindDotPlacement: state.Bind(pos), Vertical: option.Some(false)}); err == nil {
		t.Fatal("explicit axis and bound placement were both accepted")
	}
}

func TestSlideChangeDTOsPreserveSourceFractionalNumbers(t *testing.T) {
	var before BeforeChange
	var after AfterChange
	if err := json.Unmarshal([]byte(`{"current":0.5,"next":1.5}`), &before); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(`{"current":1.5}`), &after); err != nil {
		t.Fatal(err)
	}
	if before.Current != 0.5 || before.Next != 1.5 || after.Current != 1.5 {
		t.Fatal(before, after)
	}
}

func TestGroupSlidesUseSlickRowsAndOriginalSourceIndexes(t *testing.T) {
	calls := map[string]int{}
	p := Props{ID: "grid", Rows: option.Some(2), SlidesPerRow: option.Some(2), Arrows: true, PrevArrow: templ.Raw("PREV"), NextArrow: templ.Raw("NEXT")}
	for i := 0; i < 9; i++ {
		p.Slides = append(p.Slides, Slide{ContentFor: func(role Role, index int) templ.Component {
			key := fmt.Sprintf("%s:%d", role, index)
			calls[key]++
			return templ.Raw(key)
		}})
	}
	body, wire, err := direct(t, p)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(body, "data-antgo-carousel-slide=") != 5 || strings.Count(body, "data-antgo-carousel-child=") != 14 || strings.Count(body, "data-antgo-carousel-dot=") != 3 {
		t.Fatal("unexpected groups", body)
	}
	for i := 0; i < 9; i++ {
		if calls[fmt.Sprintf("original:%d", i)] != 1 {
			t.Fatal(calls)
		}
	}
	for _, key := range []string{"pre:8", "post:0", "post:1", "post:2", "post:3"} {
		if calls[key] != 1 {
			t.Fatal(calls)
		}
	}
	if len(calls) != 14 || !strings.Contains(body, ">PREV</button>") || !strings.Contains(body, ">NEXT</button>") {
		t.Error("invalid custom arrow or clone count", calls)
	}
	if wire["settings"].(map[string]any)["rows"] != float64(2) {
		t.Error("lost grouping settings")
	}
}

func TestGroupedWidthAndUnslickBoundaries(t *testing.T) {
	p := Props{ID: "responsive", Rows: option.Some(2), SlidesPerRow: option.Some(2), VariableWidth: option.Some(true), Slides: make([]Slide, 6), NextArrow: templ.Raw("NEXT"), Responsive: []Breakpoint{{MaxWidth: 480, Unslick: true}, {MaxWidth: 850, Arrows: option.Some(true)}}}
	body, wire, err := direct(t, p)
	if err != nil {
		t.Fatal(err)
	}
	if wire["settings"].(map[string]any)["variableWidth"] != false || !strings.Contains(body, `data-antgo-carousel-arrow-source="next"`) || wire["responsive"].([]any)[0].(map[string]any)["unslick"] != true {
		t.Error("responsive configuration missing")
	}
	for _, invalid := range []Props{
		{Rows: option.Some(0)}, {Rows: option.Null[int]()}, {SlidesPerRow: option.Some(-1)},
		{Responsive: []Breakpoint{{MaxWidth: 480, Unslick: true, Dots: option.Some(true)}}},
		{Arrows: true, NextArrow: 123, Slides: make([]Slide, 2)},
	} {
		if _, _, err := direct(t, invalid); err == nil {
			t.Error("invalid settings accepted")
		}
	}
}

func TestCustomPagingPreparesBreakpointUnionOnce(t *testing.T) {
	titles := map[int]int{}
	wrappers := 0
	p := Props{
		ID: "custom-paging", Slides: make([]Slide, 6), Infinite: option.Some(false),
		SlidesToScroll: option.Some(2.0),
		Responsive:     []Breakpoint{{MaxWidth: 480, Dots: option.Some(false)}, {MaxWidth: 800, SlidesToScroll: option.Some(1.0)}},
		CustomPaging: func(i int) element.Renderer {
			titles[i]++
			return func(a templ.Attributes, _ templ.Component) templ.Component {
				a["aria-label"] = fmt.Sprintf("Page %d", i+1)
				return element.HTML("button")(a, nil)
			}
		},
		AppendDots: func(a templ.Attributes, c templ.Component) templ.Component {
			wrappers++
			return element.HTML("nav")(a, element.HTML("ol")(nil, c))
		},
	}
	html, _, err := direct(t, p)
	if err != nil {
		t.Fatal(err)
	}
	if wrappers != 1 || len(titles) != 6 || strings.Count(html, "data-antgo-carousel-dot=") != 6 || !strings.Contains(html, "<nav ") {
		t.Fatalf("paging=%v wrappers=%d %s", titles, wrappers, html)
	}
	for i := range 6 {
		if titles[i] != 1 {
			t.Fatalf("page %d rendered %d times", i, titles[i])
		}
	}
	p.Dots = false
	p.Responsive = nil
	if _, _, err = direct(t, p); err != nil || wrappers != 1 {
		t.Fatalf("inactive controls: %v, wrappers=%d", err, wrappers)
	}
	p.Responsive = []Breakpoint{{MaxWidth: 800, Dots: option.Some(true)}}
	html, _, err = direct(t, p)
	if err != nil || !strings.Contains(html, "<template data-antgo-carousel-dots-source><nav ") {
		t.Fatalf("deferred wrapper: %v %s", err, html)
	}
}
func TestPagingRejectsLostControls(t *testing.T) {
	p := Props{Slides: make([]Slide, 3), AppendDots: func(a templ.Attributes, _ templ.Component) templ.Component { return element.HTML("ul")(a, nil) }}
	if _, _, err := direct(t, p); err == nil || !strings.Contains(err.Error(), "rendered once") {
		t.Fatalf("missing list items: %v", err)
	}
	p.AppendDots = nil
	p.CustomPaging = func(i int) element.Renderer {
		return func(templ.Attributes, templ.Component) templ.Component { return element.HTML("button")(nil, nil) }
	}
	if _, _, err := direct(t, p); err == nil || !strings.Contains(err.Error(), "must forward") {
		t.Fatalf("missing page attribute: %v", err)
	}
}
