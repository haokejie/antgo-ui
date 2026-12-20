package docsite_test

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRoutesAndNotFound(t *testing.T) {
	options, err := docsite.AppOptions()
	if err != nil {
		t.Fatal(err)
	}
	a, err := antgo.New(options)
	if err != nil {
		t.Fatal(err)
	}
	handler, err := docsite.New(a, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, url := range []string{"/", "/getting-started", "/rendering", "/components/button", "/components/slider", "/components/image", "/components/image?audit=image&profile=presentation", "/components/image?audit=image&profile=preview", "/components/image?audit=image&profile=group", "/fixtures/image-audit/blue120x80.svg", "/components/typography", "/components/typography?audit=typography&profile=presentation", "/components/typography?audit=typography&profile=edit-copy", "/components/typography?audit=typography&profile=ellipsis", "/components/masonry", "/components/masonry?audit=masonry&profile=layout", "/components/masonry?audit=masonry&profile=responsive", "/components/masonry?audit=masonry&profile=renderer", "/components/list", "/components/list?audit=list&profile=content", "/components/list?audit=list&profile=grid", "/components/list?audit=list&profile=renderer", "/components/tree", "/components/tree?audit=tree&profile=interaction", "/components/tree?audit=tree&profile=check", "/components/tree?audit=tree&profile=model", "/components/slider?audit=slider&profile=interaction", "/components/slider?audit=slider&profile=range", "/components/slider?audit=slider&profile=model", "/components/input-number", "/components/input-number?audit=inputnumber&profile=numeric", "/components/input-number?audit=inputnumber&profile=presentation", "/components/input-number?audit=inputnumber&profile=model", "/components/modal", "/components/modal?audit=modal&profile=basic", "/components/modal?audit=modal&profile=semantic", "/components/modal?audit=modal&profile=lifecycle", "/components/modal?audit=modal&profile=responsive", "/components/pagination", "/components/pagination?audit=pagination&profile=basic", "/components/pagination?audit=pagination&profile=model", "/components/pagination?audit=pagination&profile=keyboard", "/components/pagination?audit=pagination&profile=renderer", "/components/drawer", "/components/drawer?audit=drawer&profile=basic", "/components/drawer?audit=drawer&profile=nested", "/components/drawer?audit=drawer&profile=resize", "/components/drawer?audit=drawer&profile=model", "/components/splitter", "/components/splitter?audit=splitter&profile=basic", "/components/splitter?audit=splitter&profile=lazy", "/components/splitter?audit=splitter&profile=collapse", "/components/splitter?audit=splitter&profile=model", "/components/popconfirm", "/components/popconfirm?audit=popconfirm&profile=basic", "/components/popconfirm?audit=popconfirm&profile=model", "/components/popconfirm?audit=popconfirm&profile=async", "/components/breadcrumb", "/components/breadcrumb?audit=breadcrumb&profile=modern", "/components/breadcrumb?audit=breadcrumb&profile=legacy", "/components/breadcrumb?audit=breadcrumb&profile=menu", "/components/dropdown", "/components/dropdown?audit=dropdown&profile=normal", "/components/dropdown?audit=dropdown&profile=context", "/components/dropdown?audit=dropdown&profile=controlled", "/components/dropdown?audit=dropdown&profile=destroy", "/components/back-top", "/components/back-top?audit=backtop&profile=window", "/components/back-top?audit=backtop&profile=container", "/components/back-top?audit=backtop&profile=content", "/components/menu", "/components/menu?audit=menu&profile=inline", "/components/menu?audit=menu&profile=horizontal", "/components/menu?audit=menu&profile=popup", "/components/menu?audit=menu&profile=collapsed", "/components/rate", "/components/rate?audit=rate&profile=pointer", "/components/rate?audit=rate&profile=keyboard", "/components/rate?audit=rate&profile=model", "/components/anchor", "/components/anchor?audit=anchor&profile=scroll", "/components/anchor?audit=anchor&profile=horizontal", "/components/anchor?audit=anchor&profile=legacy", "/components/collapse", "/components/collapse?audit=collapse&profile=layout", "/components/collapse?audit=collapse&profile=interaction", "/components/collapse?audit=collapse&profile=region", "/components/border-beam", "/components/border-beam?audit=borderbeam&profile=values", "/components/border-beam?audit=borderbeam&profile=region", "/components/qr-code", "/components/qr-code?audit=qrcode&profile=render", "/components/qr-code?audit=qrcode&profile=status", "/components/qr-code?audit=qrcode&profile=region", "/components/select?fixtures=1", "/components/select?fixture=presentation", "/components/select?fixture=integration&profile=provider-default", "/components/select?fixture=integration&profile=semantics", "/components/select?fixture=integration&profile=form", "/components/select?fixture=integration&profile=compact", "/components/select?fixture=integration&profile=ref", "/components/card?fixtures=1", "/components/tabs?fixtures=1", "/components/checkbox", "/components/divider", "/components/flex", "/components/empty", "/components/space", "/components/skeleton", "/components/grid", "/components/progress", "/components/progress?audit=default-line", "/components/progress?audit=circle20-format-zero", "/components/avatar", "/components/avatar?audit=group-max--1", "/components/spin", "/components/spin/defaults", "/components/spin?audit=default-case-0", "/components/radio", "/components/radio?context=selection-undefined-default-a", "/conformance", "/themes/go", "/configuration", "/configuration/components", "/static/docs.css", "/static/empty-illustration.svg"} {
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, httptest.NewRequest("GET", url, nil))
		if rr.Code != 200 || rr.Body.Len() == 0 {
			t.Fatalf("%s: %d %s", url, rr.Code, rr.Body.String())
		}

		if url == "/components/select?fixtures=1" {
			for _, markup := range []string{`<h1>Select <span`, `id="select83-basic"`, `id="select83-search"`, `id="select83-multiple"`, `id="select83-tags"`, `id="select83-virtual"`, `data-antgo-component="selectbox"`, `id="select-example"`, `id="select90-placeholder-single"`, `id="select90-placeholder-multiple"`, `id="select-placeholder-content"`, `aria-label="Select 参数"`, `"resources":["base","empty","selectbox","flex","checkbox","grid","space","button","form","element","input","message"]`, `id="select85-adornments"`, `id="select85-numeric"`, `id="select85-responsive"`, `id="select85-empty"`, `id="select85-styled"`, `id="select86-provider-default"`, `id="select86-form"`, `id="select86-compact-first"`, `id="select86-ref"`} {
				if !strings.Contains(rr.Body.String(), markup) {
					t.Fatalf("Select route omitted its real SSR content %q", markup)
				}
			}
			if strings.Contains(rr.Body.String(), `>DOWN</div>`) || strings.Contains(rr.Body.String(), `>CLR</button>`) {
				t.Fatal("ordinary Provider icon slots must fit one glyph")
			}
			for _, id := range []string{"select86-form-set", "select86-form-error", "select86-form-reset", "select86-ref-focus", "select86-ref-blur", "select86-ref-index", "select86-ref-refresh"} {
				if !strings.Contains(rr.Body.String(), `id="`+id+`"`) {
					t.Fatalf("ordinary Select demo omitted its usable action %s", id)
				}
			}
			for _, id := range []string{"select86-form-validating", "select86-ref-visible-false", "select86-ref-prevent", "select86-ref-rollback"} {
				if strings.Contains(rr.Body.String(), `id="`+id+`"`) {
					t.Fatalf("ordinary Select demo included audit driver %s", id)
				}
			}
			if strings.Contains(rr.Body.String(), `<h1>兼容性覆盖`) {
				t.Fatal("Select fell through to conformance")
			}
		}
		if url == "/components/spin/defaults" {
			for _, part := range []string{`id="spin-default-app"`, `data-spin-default-source="a"`, `id="spin-default-kept"`, `id="spin-default-example"`, `id="spin-default-api"`} {
				if !strings.Contains(rr.Body.String(), part) {
					t.Fatalf("Spin App defaults demo omitted %s", part)
				}
			}

		}
		if url == "/components/select?fixture=integration&profile=form" {
			for _, id := range []string{"select86-form-warning", "select86-form-validating", "select86-form-success", "select86-form-variant", "select86-form-inherit"} {
				if !strings.Contains(rr.Body.String(), `id="`+id+`"`) {
					t.Fatalf("Form audit omitted its complete driver %s", id)
				}
			}
		}
		if url == "/components/select?fixture=integration&profile=ref" {
			for _, id := range []string{"select86-ref-visible-false", "select86-ref-visible-true", "select86-ref-prevent", "select86-ref-key", "select86-ref-top", "select86-ref-bottom", "select86-ref-closed", "select86-ref-rollback"} {
				if !strings.Contains(rr.Body.String(), `id="`+id+`"`) {
					t.Fatalf("Ref audit omitted its complete driver %s", id)
				}
			}
		}
		if url == "/configuration/components" {
			for _, markup := range []string{`class="root-config-docs"`, `<h1>根组件配置</h1>`, `id="root-inherited-radio"`, `id="root-inherited-tag"`, `id="root-inherited-alert"`, `id="root-inherited-result"`, `id="root-config-version"`, `id="root-config-editor"`, `id="root-config-example"`, `aria-label="根组件配置参数"`} {
				if !strings.Contains(rr.Body.String(), markup) {
					t.Fatalf("root configuration route omitted actual demo %q", markup)
				}
			}
		}
		if url == "/components/card?fixtures=1" {
			for _, markup := range []string{`id="card-tabs-basic-tabs"`, `id="card-tabs-controlled-tabs"`, `id="card-tabs-loading-tabs"`, `id="card-tabs-region-target"`, `id="card-tabs-example"`, `id="card-tabs-api"`, `TabList: []card.TabItem`, `event.Binding[card.TabChange]`, `六项 Tabs API 和旧 Tab 入口已接入`} {
				if !strings.Contains(rr.Body.String(), markup) {
					t.Fatalf("Card route omitted actual Tabs integration %q", markup)
				}
			}
			if strings.Contains(rr.Body.String(), "六项保留缺口") {
				t.Fatal("stale Card Tabs pending documentation")
			}
		}
		if url == "/components/tabs?fixtures=1" {
			for _, markup := range []string{`id="tabs-basic"`, `id="tabs-theme-demo"`, `id="tabs-example"`, `tabs.New(tabs.Props{Items: []tabs.Item{`, `id="tabs-api"`, `aria-label="Tabs 参数"`, `ActiveKey / DefaultActiveKey / BindActiveKey`, `Extra.Left / Extra.Right`, `Item.BodySource`, `More.PopupRenderWithInfo`, `惯性滚动`, `href="/conformance"`} {
				if !strings.Contains(rr.Body.String(), markup) {
					t.Fatalf("Tabs route omitted its actual documentation %q", markup)
				}
			}
			if strings.Contains(rr.Body.String(), "完整状态保持 partial") {
				t.Fatal("stale Tabs verification status in component guide")
			}
			if strings.Contains(rr.Body.String(), `button.New(button.Props{Type: button.Primary}`) || strings.Contains(rr.Body.String(), `<td>HTMLType</td>`) {
				t.Fatal("Tabs route rendered Button documentation")
			}
		}
		if url == "/components/button" && !strings.Contains(rr.Body.String(), "<button") {
			t.Fatal("component demo did not SSR")
		}
	}
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, httptest.NewRequest("GET", "/unknown", nil))
	if rr.Code != 404 {
		t.Fatal("unknown page should return 404")
	}
}

func TestCapabilityRoutes(t *testing.T) {
	options, err := docsite.AppOptions()
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(options)
	if err != nil {
		t.Fatal(err)
	}
	handler, err := docsite.New(app, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		route, marker string
	}{
		{"/components/table", `data-demo-native="select-root"`},
		{"/components/date-picker", `data-demo-native="custom-date-input"`},
		{"/components/form", `data-antgo-form-control-adapter=`},
		{"/components/transfer", `第 1 页`},
		{"/components/image", `id="cap-image-live-preview"`},
		{"/configuration", `id="cap-popup-host"`},
	} {
		t.Run(test.route, func(t *testing.T) {
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, httptest.NewRequest("GET", test.route+"?capabilities=1&csp=strict", nil))
			if response.Code != 200 {
				t.Fatalf("route returned %d: %s", response.Code, response.Body.String())
			}
			if !strings.Contains(response.Body.String(), test.marker) || !strings.Contains(response.Header().Get("Content-Security-Policy"), "style-src-attr 'none'") {
				t.Fatalf("demo is missing %q or strict CSP", test.marker)
			}
		})
	}
}
