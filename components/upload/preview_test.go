package upload

import (
	"bytes"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	htmlnode "golang.org/x/net/html"
	"strings"
	"testing"
)

func TestPreviewFileDeclarationIsImmutableAndKeepsHTTPDescriptor(t *testing.T) {
	for _, renderer := range []bool{false, true} {
		source := &PreviewFileSource{URL: "/preview-file", Headers: map[string]string{"X-Preview": "declared"}, WithCredentials: true}
		props := Props{ID: "preview-config", PreviewFile: source}
		component := New(props)
		if renderer {
			r, err := NewRenderer("/preview-config-render", props, RendererConfig{Version: "v1"})
			if err != nil {
				t.Fatal(err)
			}
			source.URL = "/changed-before-renderer-use"
			source.Headers["X-Preview"] = "changed-before-renderer-use"
			component = r.Upload()
		}
		source.URL = "/changed"
		source.Headers["X-Preview"] = "changed"
		source.WithCredentials = false
		body, _, err := renderUpload(t, component)
		if err != nil {
			t.Fatal(err)
		}
		wire := uploadConfig(t, body)
		if wire.PreviewFile == nil || wire.PreviewFile.Url != "/preview-file" || wire.PreviewFile.Headers["X-Preview"] != "declared" || !wire.PreviewFile.WithCredentials {
			t.Fatal("PreviewFile observed mutations after construction")
		}
	}
	body, _, err := renderUpload(t, New(Props{ID: "preview-default"}))
	if err != nil {
		t.Fatal(err)
	}
	if uploadConfig(t, body).PreviewFile != nil {
		t.Fatal("omitted PreviewFile manufactured an HTTP source")
	}
}

func TestPreviewFileAndPredicateRejectInvalidDeclarations(t *testing.T) {
	for _, source := range []*PreviewFileSource{{}, {URL: "relative/preview"}, {URL: "//outside.test/preview"}, {URL: "/preview", Headers: map[string]string{"Invalid Header": "yes"}}} {
		if _, _, err := renderUpload(t, New(Props{ID: "invalid-preview", PreviewFile: source})); err == nil {
			t.Fatal("invalid preview HTTP source rendered")
		}
	}
	for _, expression := range []expr.Expression{expr.Call("unknown-image-operator"), expr.Values()} {
		if _, _, err := renderUpload(t, New(Props{ID: "invalid-image-rule", IsImageURL: expression})); err == nil {
			t.Fatal("invalid image expression rendered")
		}
	}
}

func TestSSRIsImageURLUsesNativeIconAndThumbnailBranches(t *testing.T) {
	for _, test := range []struct {
		name, mime, url string
		image, wantIMG  bool
		glyph           string
	}{
		{name: "force-file-image", mime: "text/plain", url: "/document.txt", image: true, wantIMG: true},
		{name: "force-image-file", mime: "image/png", url: "/photo.png", image: false, glyph: "anticon-file"},
		{name: "image-icon", mime: "text/plain", image: true, glyph: "anticon-picture"},
	} {
		t.Run(test.name, func(t *testing.T) {
			fields := map[string]any{"uid": "row", "name": "file", "type": test.mime, "status": "done", "customImage": test.image}
			if test.url != "" {
				fields["url"] = test.url
			}
			metadata, err := encodeValue(fields)
			if err != nil {
				t.Fatal(err)
			}
			file, err := FileFromValue(metadata)
			if err != nil {
				t.Fatal(err)
			}
			body, _, err := renderUpload(t, New(Props{ID: "image-rule", ListType: Picture, DefaultFileList: option.Some([]File{file}), IsImageURL: expr.Get(expr.Value(), expr.Literal("customImage"))}))
			if err != nil {
				t.Fatal(err)
			}
			doc, err := htmlnode.Parse(strings.NewReader(body))
			if err != nil {
				t.Fatal(err)
			}
			row := findHTML(doc, "data-antgo-upload-uid", "row")
			if row == nil {
				t.Fatal("native file row missing")
			}
			image := findHTML(row, "data-antgo-upload-part", "thumbnail")
			if (image != nil) != test.wantIMG {
				t.Fatalf("native img branch=%v, want %v", image != nil, test.wantIMG)
			}
			if test.glyph != "" {
				var html bytes.Buffer
				if err = htmlnode.Render(&html, row); err != nil {
					t.Fatal(err)
				}
				if !strings.Contains(html.String(), test.glyph) {
					t.Fatal("predicate did not reach original iconRender branch")
				}
			}
			wire := uploadConfig(t, body)
			if wire.Props.Object == nil || wire.Props.Object.Fields["isImageUrlResolve"].Kind != "object" {
				t.Fatal("predicate was not declared once in raw props")
			}
		})
	}
}
