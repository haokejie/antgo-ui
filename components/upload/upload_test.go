package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	htmlnode "golang.org/x/net/html"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func findHTML(node *htmlnode.Node, attribute, value string) *htmlnode.Node {
	if node == nil {
		return nil
	}
	if node.Type == htmlnode.ElementNode {
		for _, own := range node.Attr {
			if own.Key == attribute && own.Val == value {
				return node
			}
		}
	}
	for child := node.FirstChild; child != nil; child = child.NextSibling {
		if found := findHTML(child, attribute, value); found != nil {
			return found
		}
	}
	return nil
}
func htmlAttribute(node *htmlnode.Node, name string) string {
	for _, own := range node.Attr {
		if own.Key == name {
			return own.Val
		}
	}
	return ""
}

func TestSSRPictureListsUseNativeThumbnailActionsAndTriggerPlacement(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "image", Name: "photo.png", Status: option.Some(Done), URL: option.Some("/photo.png"), ThumbURL: option.Some("/thumb.png"), Type: option.Some("image/png"), CrossOrigin: option.Some("anonymous")})
	if err != nil {
		t.Fatal(err)
	}
	for _, kind := range []ListType{Picture, PictureCard, PictureCircle} {
		t.Run(string(kind), func(t *testing.T) {
			calls := 0
			config := &ListConfig{ShowDownloadIcon: option.Some(true)}
			component := New(Props{ID: "images", ListType: kind, DefaultFileList: option.Some([]File{file}), ShowUploadListConfig: config}, templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "Choose"); return err }))
			config.ShowDownloadIcon = option.Some(false)
			body, _, err := renderUpload(t, component)
			if err != nil {
				t.Fatal(err)
			}
			if calls != 1 {
				t.Fatalf("trigger content rendered %d times", calls)
			}
			document, err := htmlnode.Parse(strings.NewReader(body))
			if err != nil {
				t.Fatal(err)
			}
			root := findHTML(document, "id", "images-root")
			list := findHTML(root, "data-antgo-upload-list", "")
			trigger := findHTML(root, "data-antgo-upload-trigger", "")
			if root == nil || list == nil || trigger == nil {
				t.Fatal("native list/trigger missing")
			}
			if kind == Picture {
				if trigger.Parent != root {
					t.Fatal("picture trigger moved into the list")
				}
			} else if trigger.Parent != list || list.LastChild != trigger {
				t.Fatal("card trigger is not the native list append action")
			}
			row := findHTML(list, "data-antgo-upload-uid", "image")
			if row == nil {
				t.Fatal("missing image row")
			}
			icon := findHTML(row, "data-antgo-upload-part", "icon")
			image := findHTML(row, "data-antgo-upload-part", "thumbnail")
			if icon == nil || icon.Data != "a" || htmlAttribute(icon, "href") != "/photo.png" || image == nil || image.Data != "img" || htmlAttribute(image, "src") != "/thumb.png" || htmlAttribute(image, "alt") != "photo.png" || htmlAttribute(image, "crossorigin") != "anonymous" {
				t.Fatal("native thumbnail/link properties changed")
			}
			actions := findHTML(row, "data-antgo-upload-part", "actions")
			if actions == nil {
				t.Fatal("source action container missing")
			}
			order := []string{}
			for node := actions.FirstChild; node != nil; node = node.NextSibling {
				role := htmlAttribute(node, "data-antgo-upload-control")
				if role != "" {
					order = append(order, role)
					if role == "preview" && htmlAttribute(node, "data-antgo-upload-part") != "preview" {
						t.Fatal("preview link lost its shared presentation slot")
					}
					if role == "preview" && node.Data != "a" || role != "preview" && node.Data != "button" {
						t.Fatal("source action element was replaced")
					}
				}
			}
			expected := "download,remove"
			if kind != Picture {
				expected = "preview," + expected
			}
			if strings.Join(order, ",") != expected {
				t.Fatalf("native action order changed: %v", order)
			}
		})
	}
}

func TestSSRPictureCardUsesUploadingCaptionAndShowListPresence(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "pending", Name: "pending.png", Status: option.Some(Uploading), Type: option.Some("image/png")})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, New(Props{ID: "pending-images", ListType: PictureCard, DefaultFileList: option.Some([]File{file})}, templ.Raw("Choose")))
	if err != nil {
		t.Fatal(err)
	}
	document, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	row := findHTML(document, "data-antgo-upload-uid", "pending")
	if row == nil {
		t.Fatal("missing uploading row")
	}
	if findHTML(row, "data-antgo-upload-part", "actions") != nil || findHTML(row, "data-antgo-upload-part", "progress") != nil {
		t.Fatal("uploading card invented actions or an immediate progress bar")
	}
	icon := findHTML(row, "data-antgo-upload-part", "icon")
	if icon == nil || icon.FirstChild == nil || icon.FirstChild.Type != htmlnode.TextNode || icon.FirstChild.Data != "Uploading..." {
		t.Fatal("card uploading caption was replaced with another icon")
	}
	body, _, err = renderUpload(t, New(Props{ID: "hidden-images", ListType: PictureCircle, ShowUploadList: option.Some(false)}, templ.Raw("Choose")))
	if err != nil {
		t.Fatal(err)
	}
	document, err = htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	root := findHTML(document, "id", "hidden-images-root")
	trigger := findHTML(root, "data-antgo-upload-trigger", "")
	if findHTML(root, "data-antgo-upload-list", "") != nil || trigger == nil || trigger.Parent != root {
		t.Fatal("hidden card list did not return the native trigger")
	}
	if _, _, err = renderUpload(t, New(Props{ShowUploadList: option.Some(false), ShowUploadListConfig: &ListConfig{}})); err == nil {
		t.Fatal("two list visibility declarations were accepted")
	}
}

func renderUpload(t *testing.T, node templ.Component) (string, *render.Scope, error) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		return "", scope, err
	}
	var out bytes.Buffer
	err = node.Render(ctx, &out)
	return out.String(), scope, err
}
func uploadConfig(t *testing.T, body string) protocol.UploadConfig {
	t.Helper()
	match := regexp.MustCompile(`data-antgo-component="upload"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatal("missing Upload controller")
	}
	wire, err := protocol.Decode[protocol.UploadConfig]("UploadConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	return wire
}
func TestSSRUploadPreparesNativeInputAndRealComponentPrototypesOnce(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "remote", Name: "remote.txt", Status: option.Some(Done)})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	choose := templ.ComponentFunc(func(_ context.Context, w io.Writer) error { calls++; _, err := io.WriteString(w, "Choose"); return err })
	body, scope, err := renderUpload(t, New(Props{ID: "files", DefaultFileList: option.Some([]File{file})}, choose))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 {
		t.Fatalf("trigger children rendered %d times", calls)
	}
	for _, part := range []string{`id="files-root"`, `data-antgo-upload-input`, `id="files"`, `type="file"`, `data-antgo-upload-uid="remote"`, `data-antgo-upload-prototype="remove"`, `data-antgo-upload-prototype="error"`, `data-antgo-upload-prototype="progress"`, `data-antgo-component="button"`, `data-antgo-component="tooltip"`, `data-antgo-component="progress"`, `data-antgo-upload-icon="PaperClipOutlined"`} {
		if !strings.Contains(body, part) {
			t.Fatalf("missing %s", part)
		}
	}
	if strings.Contains(body, ` style="`) {
		t.Fatal("Upload bypassed nonce style ownership")
	}
	if !strings.Contains(strings.Join(scope.Resources(), ","), "upload") {
		t.Fatal("missing Upload resource")
	}
	wire := uploadConfig(t, body)
	if wire.Controlled || wire.ValueCodec.Items == nil || wire.ValueCodec.Items.Kind != "value" {
		t.Fatal("uncontrolled FileList codec changed")
	}
	inputStyle := false
	for _, style := range wire.InitialStyles {
		if style.Part == "input" && style.Properties["display"] == "none" {
			inputStyle = true
		}
	}
	css, err := semanticstyles.OwnedCSSPriority("files-root", []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: wire.InitialStyles}}, 8)
	if err != nil {
		t.Fatal(err)
	}
	if !inputStyle || css == "" || !strings.Contains(string(scope.StyleElements("")), css) {
		t.Fatal("wire initial styles do not describe the actual registered SSR stylesheet")
	}
}
func TestSSRUploadBindAndFormOwnOneFileList(t *testing.T) {
	bound := state.New("upload-files", []File{})
	body, scope, err := renderUpload(t, New(Props{ID: "bound", Bind: state.Bind(bound)}))
	if err != nil {
		t.Fatal(err)
	}
	wire := uploadConfig(t, body)
	if wire.Binding == nil || !wire.Controlled || len(scope.Models()) != 1 {
		t.Fatal("Bind did not own one FileList model")
	}
	type values struct {
		Files []File `json:"files"`
	}
	ref := form.NewRef("upload-form", option.Some(values{Files: []File{}}))
	inner := input.New(input.Props{ID: "upload-comment", DefaultValue: option.Some("draft")})
	body, scope, err = renderUpload(t, form.New(form.Props[values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("files"), Label: "Files"}, New(Props{ID: "field"}, inner))))
	if err != nil {
		t.Fatal(err)
	}
	wire = uploadConfig(t, body)
	models := scope.Models()
	if wire.Binding == nil || len(models) != 1 || wire.Binding.Model != models[0].Name || !strings.Contains(body, `for="field"`) {
		t.Fatal("Form and native input lost their unique field owner")
	}
}

func TestSSRControlledFileListKeepsOriginalArrayDeclaration(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "controlled", Name: "controlled.txt", Status: option.Some(Done)})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, New(Props{ID: "controlled-files", FileList: option.Some([]File{file})}, templ.Raw("Choose")))
	if err != nil {
		t.Fatal(err)
	}
	wire := uploadConfig(t, body)
	if !wire.Controlled || wire.Props.Object == nil {
		t.Fatal("controlled declaration was lost")
	}
	declared, exists := wire.Props.Object.Fields["fileList"]
	if !exists || declared.Kind != "array" || declared.Array == nil || declared.Array.Length != 1 {
		t.Fatalf("fileList became a serialized wire object: %+v", declared)
	}
	item := declared.Array.Items["0"]
	if item.Kind != "object" || item.Object == nil || string(item.Object.Fields["uid"].Scalar) != `"controlled"` {
		t.Fatal("original file metadata was wrapped again")
	}
	if _, err := encodeComputed(protocol.ComputedValue{Kind: "array"}); err == nil {
		t.Fatal("malformed pre-encoded value was accepted")
	}
}

func TestSSRUploadInputPoliciesKeepOriginalPresenceAndExpressionDescriptors(t *testing.T) {
	policy := &AcceptConfig{Format: option.Some(".txt"), Filter: expr.Get(expr.Value(), expr.Literal("uid"))}
	component := New(Props{ID: "input-policy", Accept: policy, Directory: option.Some(true), Pastable: option.Some(true), Capture: "", ActionResolve: expr.Literal("/files"), DataResolve: expr.Object(map[string]expr.Expression{"name": expr.Get(expr.Value(), expr.Literal("name"))})}, templ.Raw("Choose"))
	policy.Format = option.Some(".changed")
	body, _, err := renderUpload(t, component)
	if err != nil {
		t.Fatal(err)
	}
	for _, attribute := range []string{`accept=".txt"`, `directory="directory"`, `webkitdirectory="webkitdirectory"`, `capture=""`} {
		if !strings.Contains(body, attribute) {
			t.Fatalf("missing source input attribute %s", attribute)
		}
	}
	wire := uploadConfig(t, body)
	if wire.AcceptFilter == nil || wire.ActionResolve == nil || wire.DataResolve == nil {
		t.Fatal("browser rule descriptions were lost")
	}
	if wire.Props.Object.Fields["directory"].Kind != "boolean" || wire.Props.Object.Fields["pastable"].Kind != "boolean" {
		t.Fatal("directory/paste were coerced outside props")
	}
	for _, p := range []Props{{Action: "/static", ActionResolve: expr.Literal("/dynamic")}, {Data: map[string]any{}, DataResolve: expr.Object(map[string]expr.Expression{})}} {
		if _, _, err := renderUpload(t, New(p)); err == nil {
			t.Fatal("static and expression request sources were combined")
		}
	}
}

func TestSSRLocalAcceptObjectClearsProviderFilter(t *testing.T) {
	provider := config.Provider(config.Props{ID: "upload-policy-provider", Upload: &config.UploadConfig{AcceptConfig: &config.UploadAcceptConfig{Format: option.Some(".txt"), Filter: expr.Literal(false)}}}, New(Props{ID: "accept-clear", Accept: AcceptConfig{}}, templ.Raw("Choose")))
	body, _, err := renderUpload(t, provider)
	if err != nil {
		t.Fatal(err)
	}
	wire := uploadConfig(t, body)
	accept := wire.Props.Object.Fields["accept"]
	if wire.AcceptFilter != nil || accept.Kind != "object" || len(accept.Object.Fields) != 0 {
		t.Fatal("explicit local accept object inherited Provider filter or format")
	}
}
func TestSSRDraggerAndAbortKeepNativeIdentity(t *testing.T) {
	body, _, err := renderUpload(t, NewDragger(DraggerProps{Props: Props{Ref: NewRef("drop")}, Height: option.Some(180.)}, templ.Raw("Drop")))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `ant-upload-drag-container`) || !strings.Contains(body, `role="button"`) {
		t.Fatal("Dragger did not use native rc wrapper semantics")
	}
	raw, err := NewRef("drop").Abort("").JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	var command protocol.Command
	if err = json.Unmarshal(raw, &command); err != nil {
		t.Fatal(err)
	}
	if command.Target != "drop-root" || !strings.Contains(string(command.Data), `"uid":""`) {
		t.Fatal("Abort lost input/controller identity or explicit empty uid")
	}
}
