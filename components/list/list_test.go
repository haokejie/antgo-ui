package list

import (
	"bytes"
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"reflect"
	"strings"
	"testing"
)

func prepareBody(t *testing.T, body templ.Component) (string, string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: true, WarningHandler: func(antgo.Warning) {}})
	if err != nil {
		return "", "", err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, body)
	if err != nil {
		return "", "", err
	}
	var out, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &out); err != nil {
		return "", "", err
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		return "", "", err
	}
	return out.String(), head.String(), nil
}
func TestGojaUsesNativePageIndicesAndColumnCSS(t *testing.T) {
	result, err := evaluate(t.Context(), map[string]any{"length": 23, "pagination": map[string]any{"current": 3, "pageSize": 4}, "paginationCurrent": 1, "paginationSize": 10, "grid": map[string]any{"column": 4}, "style": map[string]any{"part": "root", "properties": map[string]string{}}, "loading": false})
	if err != nil {
		t.Fatal(err)
	}
	if result.Current != 3 || result.PageSize != 4 || !reflect.DeepEqual(result.Indices, []int{8, 9, 10, 11}) {
		t.Fatalf("page indices changed: %+v", result)
	}
	if len(result.Styles) != 2 || result.Styles[1].Properties["max-width"] != "25%" {
		t.Fatal("column CSS did not use shared program")
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err = evaluate(ctx, nil); !errors.Is(err, context.Canceled) {
		t.Fatal("cancelled SSR started", err)
	}
}

func TestRendererRequestUsesBoundCurrentAndPageSize(t *testing.T) {
	current := state.New("list-request-current", 1.0)
	size := state.New("list-request-size", 3.0)
	visited := [][2]int{}
	r, err := NewRenderer("/queries/list-bound", Props[int]{
		Ref: NewRef("list-request"), DataSource: []int{0, 1, 2, 3, 4, 5},
		Pagination: &PaginationConfig{Props: pagination.Props{Bind: state.Bind(current), PageSizeBind: state.Bind(size), ShowSizeChanger: false}},
		RenderItem: func(value, index int) templ.Component {
			visited = append(visited, [2]int{value, index})
			return Item(ItemProps{}, Value(content.Text("row")))
		},
	}, RendererConfig[int]{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	props := r.props
	source := *r.source
	source.request = &rendererRequest{Version: "v1", Current: 2, PageSize: 2}
	props.renderer = &source
	if _, _, err = prepareBody(t, New(props)); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(visited, [][2]int{{2, 0}, {3, 1}}) {
		t.Fatal("renderer used the Go model's initial value instead of its request", visited)
	}
}
func TestGoSourcesRenderOnceAndPaginationUsesSliceLocalIndex(t *testing.T) {
	calls := map[string]int{}
	view := func(name string) content.Node {
		return content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			calls[name]++
			_, err := io.WriteString(w, name)
			return err
		}))
	}
	visited := [][2]int{}
	p := Props[int]{ID: "list-once", DataSource: []int{0, 1, 2, 3, 4}, Pagination: &PaginationConfig{Props: pagination.Props{Current: option.Some(2.0), PageSize: option.Some(2.0), ShowSizeChanger: false}}, Header: view("header"), Footer: view("footer"), RenderItem: func(item, index int) templ.Component {
		visited = append(visited, [2]int{item, index})
		return Item(ItemProps{Actions: []content.Node{view("action-" + string(rune('0'+item)))}, Extra: view("extra-" + string(rune('0'+item)))}, Meta(MetaProps{Title: view("title-" + string(rune('0'+item)))}))
	}}
	body, _, err := prepareBody(t, New(p))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(visited, [][2]int{{2, 0}, {3, 1}}) {
		t.Fatal("RenderItem did not use page-local index", visited)
	}
	for _, name := range []string{"header", "footer", "action-2", "extra-2", "title-2", "action-3", "extra-3", "title-3"} {
		if calls[name] != 1 {
			t.Fatalf("%s rendered %d times", name, calls[name])
		}
	}
	if strings.Contains(body, "</li> ") || strings.Contains(body, "</h4> ") {
		t.Fatal("library template introduced whitespace")
	}
}
func TestLocalGoRenderRequiresRendererAndDoesNotExecuteRejectedSource(t *testing.T) {
	calls := 0
	p := Props[int]{Ref: NewRef("list-renderer"), DataSource: []int{1, 2, 3}, Pagination: &PaginationConfig{}, RenderItem: func(n, index int) templ.Component { calls++; return Value(content.Number(float64(n))) }}
	if _, _, err := prepareBody(t, New(p)); err == nil || !strings.Contains(err.Error(), "NewRenderer") || calls != 0 {
		t.Fatal("unregistered dynamic Go callback reached content", err, calls)
	}
	r, err := NewRenderer("/test/list", p, RendererConfig[int]{Version: "one"})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = prepareBody(t, r.List()); err != nil || calls != 3 {
		t.Fatal("registered source did not render selected page once", err, calls)
	}
}
func TestItemMetaNativePresenceGridAndPrefix(t *testing.T) {
	child := New(Props[int]{ID: "list-layout", PrefixCls: "custom-list", ItemLayout: Vertical, Grid: &GridConfig{Column: 2}, Style: semantic.Style{"color": "red"}}, Item(ItemProps{Extra: content.Number(0), Style: semantic.Style{"background": "pink"}, Styles: semantic.Styles{"actions": {"color": "blue"}}, Actions: []content.Node{content.Text("A"), content.Text("B")}}, Value(content.Text("text")), Meta(MetaProps{Title: content.Number(0), Description: content.Bool(false)})))
	body, head, err := prepareBody(t, child)
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{`ant-col`, `ant-list-item-main`, `ant-list-item-meta-title">0</h4>`, `ant-list-item-extra`, `ant-list-item-action-split`} {
		if !strings.Contains(body, part) {
			t.Fatal("native item structure missing", part)
		}
	}
	if strings.Contains(body, `custom-list-item`) {
		t.Fatal("local List prefix incorrectly inherited by Item/Meta")
	}
	if !strings.Contains(head, "background:pink") || !strings.Contains(head, "color:blue") {
		t.Fatal("item style omitted")
	}
	body, _, err = prepareBody(t, New(Props[int]{ID: "fragment-empty"}, Fragment()))
	if err != nil || strings.Contains(body, "ant-list-empty-text") {
		t.Fatal("truthy empty fragment incorrectly rendered Empty", err)
	}
	body, _, err = prepareBody(t, New(Props[int]{ID: "zero-child"}, Value(content.Number(0))))
	if err != nil || !strings.Contains(body, "ant-list-empty-text") {
		t.Fatal("falsey zero should retain Empty and its scalar child", err)
	}
}

func TestZeroTotalAndZeroPageSizeKeepFiniteTransportAndNativeProjection(t *testing.T) {
	seen := []int{}
	body, _, err := prepareBody(t, New(Props[int]{
		ID: "zero-list", DataSource: []int{12, 23},
		Pagination: &PaginationConfig{Total: option.Some(0.0), Props: pagination.Props{
			Current: option.Some(2.0), PageSize: option.Some(0.0), Simple: true, ShowSizeChanger: false,
		}},
		RenderItem: func(value, index int) templ.Component {
			seen = append(seen, value)
			return Item(ItemProps{}, Value(content.Text("visible")))
		},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(seen, []int{12, 23}) || !strings.Contains(body, `value="NaN"`) || !strings.Contains(body, `title="NaN/-Infinity"`) {
		t.Fatalf("incorrect native page, rows %v", seen)
	}
	plan, err := evaluate(t.Context(), map[string]any{"length": 2, "pagination": map[string]any{"current": 2, "pageSize": 0, "total": 0}, "paginationCurrent": 1, "paginationSize": 10, "style": map[string]any{"part": "root", "properties": map[string]string{}}, "loading": false})
	if err != nil || plan.Current != 2 || plan.PageSize != 0 || !reflect.DeepEqual(plan.Indices, []int{0, 1}) {
		t.Fatalf("finite projection: %+v %v", plan, err)
	}
}
