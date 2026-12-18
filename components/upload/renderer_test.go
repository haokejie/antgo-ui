package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	htmlnode "golang.org/x/net/html"
	"io"
	"reflect"
	"strings"
	"testing"
)

func TestSSRRendererUsesOriginalCallbackGatesAndOrder(t *testing.T) {
	for _, status := range []Status{Done, Uploading} {
		calls := []string{}
		node := func(part string) func(context.Context, File) (content.Node, error) {
			return func(context.Context, File) (content.Node, error) {
				calls = append(calls, part)
				return content.Bool(false), nil
			}
		}
		file, err := NewFile(FileInfo{UID: "order", Name: "file.txt", Status: option.Some(status), URL: option.Some("/file.txt")})
		if err != nil {
			t.Fatal(err)
		}
		r, err := NewRenderer("/source-order", Props{ID: "source-order", DefaultFileList: option.Some([]File{file}), ListType: PictureCard,
			ShowUploadListConfig: &ListConfig{
				ShowRemoveIconResolve: expr.Literal(false), ShowDownloadIcon: option.Some(true),
				RemoveIconRender: func(context.Context, File) (ActionIcon, error) {
					t.Error("hidden remove factory executed")
					return ActionIcon{}, nil
				},
				DownloadIconRender: func(context.Context, File) (ActionIcon, error) {
					calls = append(calls, "downloadIcon")
					return ActionIcon{Node: content.Bool(false)}, nil
				},
				ExtraRender: node("extra"), PreviewIconRender: node("previewIcon"),
			},
			IconRender: func(context.Context, IconRenderInfo) (content.Node, error) {
				calls = append(calls, "icon")
				return content.Text("icon"), nil
			},
			ItemRender: func(_ context.Context, info ItemRenderInfo) (content.Node, error) {
				calls = append(calls, "item")
				return content.View(info.Origin), nil
			},
		}, RendererConfig{Version: "v1"})
		if err != nil {
			t.Fatal(err)
		}
		body, _, err := renderUpload(t, r.Upload())
		if err != nil {
			t.Fatal(err)
		}
		want := []string{"icon", "downloadIcon", "extra", "previewIcon", "item"}
		if status == Uploading {
			want = []string{"icon", "extra", "previewIcon", "item"}
		}
		if !reflect.DeepEqual(calls, want) {
			t.Fatalf("%s callback order=%v, want %v", status, calls, want)
		}
		doc, err := htmlnode.Parse(strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		row := findHTML(doc, "data-antgo-upload-uid", "order")
		preview := findHTML(row, "data-antgo-upload-part", "preview")
		if status == Done && (preview == nil || preview.FirstChild != nil) {
			t.Fatal("preview function's false result fell back to Eye")
		}
		if status == Done && findHTML(row, "data-antgo-upload-control", "download") == nil {
			t.Fatal("false download icon did not preserve the original default action")
		}
	}
}

func TestRendererRequiresExplicitGoSourceAndPreservesStaticScalarPresence(t *testing.T) {
	_, _, err := renderUpload(t, New(Props{ID: "implicit-content", IconRender: func(context.Context, IconRenderInfo) (content.Node, error) { return content.Text("file"), nil }}))
	if err == nil || !strings.Contains(err.Error(), "NewRenderer") {
		t.Fatal("Plain New accepted a continuous Go callback", err)
	}
	_, err = NewRenderer("/invalid-content", Props{ID: "content", ShowUploadListConfig: &ListConfig{Extra: content.Text("a"), ExtraRender: func(context.Context, File) (content.Node, error) { return content.Text("b"), nil }}}, RendererConfig{Version: "v1"})
	if err == nil {
		t.Fatal("ambiguous static and dynamic content accepted")
	}
	click, err := event.NewEndpoint("/content-click", func(context.Context, IconClick) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		t.Fatal(err)
	}
	_, err = NewRenderer("/invalid-icon", Props{ID: "content", ShowUploadListConfig: &ListConfig{RemoveIcon: ActionIcon{Node: content.Text("remove"), OnClick: click.Binding()}}}, RendererConfig{Version: "v1"})
	if err == nil || !strings.Contains(err.Error(), "element") {
		t.Fatal("a scalar acquired an element click prop", err)
	}
	for _, version := range []string{"", strings.Repeat("a", 513), "a\x00b"} {
		if _, err = NewRenderer("/invalid-version", Props{ID: "content"}, RendererConfig{Version: version}); err == nil {
			t.Fatal("invalid Renderer version accepted")
		}
	}
	declared, err := rawProps(Props{ShowUploadListConfig: &ListConfig{Extra: content.Number(0), PreviewIcon: content.Bool(false), RemoveIcon: ActionIcon{Node: content.Text("")}}})
	if err != nil {
		t.Fatal(err)
	}
	v, err := encodeValue(declared)
	if err != nil {
		t.Fatal(err)
	}
	list, _, _ := v.Lookup("showUploadList")
	for name, kind := range map[string]string{"extra": "number", "previewIcon": "boolean", "removeIcon": "string"} {
		field, ok, err := list.Lookup(name)
		if err != nil || !ok || field.Kind() != kind {
			t.Fatalf("%s lost scalar presence: %s %v", name, field.Kind(), err)
		}
	}
}

func TestSSRRendererAdoptsRealOriginAndRunsPhysicalGoContentOnce(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "remote", Name: "report.txt", Status: option.Some(Done)})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	r, err := NewRenderer("/render-items", Props{ID: "render-items", DefaultFileList: option.Some([]File{file}), ItemRender: func(ctx context.Context, info ItemRenderInfo) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Part != "item" || role.PhysicalOwner != ContentOwner("render-items", "remote", "item") {
			return content.Node{}, fmt.Errorf("missing physical role")
		}
		if len(info.FileList) != 1 || info.Actions.Remove == nil {
			return content.Node{}, fmt.Errorf("missing real item inputs")
		}
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls++
			if err := input.New(input.Props{ID: role.PhysicalOwner + "-draft", Bind: state.Bind(state.New("upload-content-draft", "seed"))}).Render(ctx, w); err != nil {
				return err
			}
			return info.Origin.Render(ctx, w)
		})), nil
	}}, RendererConfig{Version: "items-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, scope, err := renderUpload(t, r.Upload(plainText("choose")))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || len(scope.Models()) != 1 {
		t.Fatalf("Go content ran %d times, models=%d", calls, len(scope.Models()))
	}
	doc, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	row := findHTML(doc, "data-antgo-upload-uid", "remote")
	if row == nil || findHTML(row, "data-antgo-upload-part", "item") == nil || findHTML(row, "id", ContentOwner("render-items", "remote", "item")+"-draft") == nil {
		t.Fatal("custom item did not adopt the actual default subtree")
	}
	owner := ContentOwner("render-items", "remote", "item")
	host := findHTML(row, "data-antgo-upload-content-owner", owner)
	if host == nil || host.Data != "span" || findHTML(host, "id", owner) == nil || findHTML(host, "data-antgo-upload-part", "item") == nil {
		t.Fatal("item content lacks its own transparent host around the adopted Origin")
	}
	wire := uploadConfig(t, body)
	if wire.Renderer == nil || len(wire.Contents) != 1 || !wire.Contents[0].Rich || wire.Contents[0].Prepared != nil {
		t.Fatal("initial content did not remain an SSR source")
	}
	if !strings.Contains(body, `data-antgo-upload-source="`+wire.Contents[0].Source+`"`) || strings.Count(body, `data-antgo-upload-origin="`+owner+`"`) != 1 {
		t.Fatal("inert source/outlet missing")
	}
	if strings.Count(body, `data-antgo-upload-content-owner="`+owner+`"`) != 2 || strings.Contains(body, ` style="`) {
		t.Fatal("role host was not reused in the inert template or added inline styles")
	}
}

func TestSSRRendererOriginLeavesNestedUploadSourcesInert(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "file", Name: "item.txt"})
	if err != nil {
		t.Fatal(err)
	}
	nestedCalls := 0
	nested, err := NewRenderer("/nested-upload", Props{ID: "nested-upload", DefaultFileList: option.Some([]File{file}), ItemRender: func(_ context.Context, info ItemRenderInfo) (content.Node, error) {
		nestedCalls++
		return content.View(info.Origin), nil
	}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	outer, err := NewRenderer("/outer-upload", Props{ID: "outer-upload", DefaultFileList: option.Some([]File{file}), ItemRender: func(_ context.Context, info ItemRenderInfo) (content.Node, error) {
		return content.View(render.Group(info.Origin, nested.Upload())), nil
	}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, outer.Upload())
	if err != nil {
		t.Fatal(err)
	}
	if nestedCalls != 1 {
		t.Fatalf("nested source rendered %d times", nestedCalls)
	}
	doc, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	outerRow := findHTML(doc, "id", rowOwner("outer-upload", "file"))
	nestedRoot := findHTML(outerRow, "id", "nested-upload-root")
	if outerRow == nil || nestedRoot == nil || findHTML(nestedRoot, "data-antgo-upload-part", "item") == nil {
		t.Fatal("nested live item or outer item was not adopted")
	}
	outerOwner := ContentOwner("outer-upload", "file", "item")
	nestedOwner := ContentOwner("nested-upload", "file", "item")
	if strings.Count(body, `data-antgo-upload-origin="`+outerOwner+`"`) != 1 || strings.Count(body, `data-antgo-upload-origin="`+nestedOwner+`"`) != 2 {
		t.Fatal("SSR consumed a nested inert Origin or duplicated its own adoption")
	}
}

func TestSSRRendererOriginIsOptionalAndSingleUse(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "remote", Name: "report.txt"})
	if err != nil {
		t.Fatal(err)
	}
	for _, twice := range []bool{false, true} {
		r, err := NewRenderer("/custom-item", Props{ID: "custom-item", DefaultFileList: option.Some([]File{file}), ItemRender: func(_ context.Context, info ItemRenderInfo) (content.Node, error) {
			if !twice {
				return content.Text("custom only"), nil
			}
			return content.View(render.Group(info.Origin, info.Origin)), nil
		}}, RendererConfig{Version: "v1"})
		if err != nil {
			t.Fatal(err)
		}
		body, _, err := renderUpload(t, r.Upload())
		if twice {
			if err == nil || !strings.Contains(err.Error(), "once") {
				t.Fatal("Origin duplication accepted", err)
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		doc, err := htmlnode.Parse(strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		row := findHTML(doc, "data-antgo-upload-uid", "remote")
		if row == nil || findHTML(row, "data-antgo-upload-part", "item") != nil {
			t.Fatal("discarded Origin mounted the default item")
		}
	}
}

func TestRendererPreparedCommandRetainsMetadataAndOwnedInput(t *testing.T) {
	calls := 0
	r, err := NewRenderer("/prepare-item", Props{ID: "prepare-item", ShowUploadListConfig: &ListConfig{ExtraRender: func(ctx context.Context, file File) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Part != "extra" {
			return content.Node{}, fmt.Errorf("missing extra role")
		}
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			calls++
			return input.New(input.Props{ID: role.PhysicalOwner + "-input", Bind: state.Bind(state.New("prepared-extra", "draft"))}).Render(ctx, w)
		})), nil
	}}}, RendererConfig{Version: "content-v1"})
	if err != nil {
		t.Fatal(err)
	}
	metadata, err := encodeValue(map[string]any{"fileList": []any{map[string]any{"uid": "new-file", "name": "new.txt", "status": "done", "percent": 0, "response": map[string]any{"accepted": true}, "unknown": nil}}, "listType": "text"})
	if err != nil {
		t.Fatal(err)
	}
	files, listType, err := renderInput(metadata)
	if err != nil {
		t.Fatal(err)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	ctx = render.WithApplication(ctx, render.Application{FragmentThemes: configuration.FragmentThemes})
	raw, err := (renderContentAction{props: r.props, request: "request-2", files: files, listType: listType}).JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	result, err := protocol.Decode[protocol.UploadRender]("UploadRender", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	if command.Type != "upload.render" || command.Target != "prepare-item-root" || result.Request != "request-2" || result.Version != "content-v1" || len(result.Contents) != 1 || calls != 1 {
		t.Fatalf("invalid prepared update: %s, calls=%d", raw, calls)
	}
	prepared := result.Contents[0].Prepared
	if prepared == nil || prepared.Owner != ContentOwner("prepare-item", "new-file", "extra") || len(prepared.Models) != 1 || !strings.Contains(prepared.Html, `data-antgo-upload-role="extra"`) || !strings.Contains(prepared.Html, `data-antgo-component="input"`) {
		t.Fatal("prepared content lost its real component/model ownership")
	}
	doc, err := htmlnode.Parse(strings.NewReader(prepared.Html))
	if err != nil {
		t.Fatal(err)
	}
	host := findHTML(doc, "data-antgo-upload-content-owner", prepared.Owner)
	if host == nil || host.Data != "span" || findHTML(host, "data-antgo-component", "input") == nil {
		t.Fatal("prepared role has no stable physical host for only its Go subtree")
	}
	unknown, exists, err := files[0].Value().Lookup("unknown")
	if err != nil || !exists || !unknown.IsNull() {
		t.Fatal("render context lost unknown metadata")
	}
	encoded, err := json.Marshal(files[0])
	if err != nil || !bytes.Contains(encoded, []byte(`"response"`)) {
		t.Fatal("render context lost the original response")
	}
}

func TestSSRCustomActionInsideErrorTooltip(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "failed", Name: "failed.txt", Status: option.Some(Error)})
	if err != nil {
		t.Fatal(err)
	}
	r, err := NewRenderer("/failed", Props{ID: "failed-upload", DefaultFileList: option.Some([]File{file}), ShowUploadListConfig: &ListConfig{RemoveIcon: ActionIcon{Node: content.View(icons.StarOutlined())}}}, RendererConfig{Version: "1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, r.Upload())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-icon="star"`) || !strings.Contains(body, "failed.txt") {
		t.Fatal("missing custom action or filename")
	}
}
