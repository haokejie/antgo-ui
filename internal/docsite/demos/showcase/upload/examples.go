package uploaddemo

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/upload"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"
	"strconv"
)

// 本地示例读取 multipart 文件后即丢弃，不向第三方发送文件。
func receiver(mux *http.ServeMux, id string) string {
	path := "/examples/upload/" + id
	mux.HandleFunc("POST "+path, func(w http.ResponseWriter, r *http.Request) {
		const limit = 8 << 20
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		if err := r.ParseMultipartForm(limit); err != nil {
			http.Error(w, "Invalid multipart request or request over 8 MiB", http.StatusBadRequest)
			return
		}
		defer r.MultipartForm.RemoveAll()
		file, info, err := r.FormFile("file")
		if err != nil {
			http.Error(w, "Missing file", http.StatusBadRequest)
			return
		}
		defer file.Close()
		size, err := io.Copy(io.Discard, file)
		if err != nil {
			http.Error(w, "Cannot read file", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if id == "thumbnail" {
			json.NewEncoder(w).Encode("/upload-samples/scenery.png")
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"name": info.Filename, "size": size})
	})
	return path
}
func picker(p upload.Props, label string) templ.Component {
	return upload.New(p, button.New(button.Props{Icon: uploadIcon()}, antgo.Text(label)))
}
func file(index int, name string, status upload.Status) upload.File {
	images := []string{
		"/upload-samples/scenery.png",
		"/static/docs/samples/landscape.svg",
		"/static/docs/samples/avatar.svg",
		"/static/card-cover.svg",
	}
	info := upload.FileInfo{
		UID:    strconv.Itoa(-index),
		Name:   name,
		Status: option.Some(status),
		Size:   option.Some(1048576.0 * float64(index)),
	}
	if status == upload.Done {
		info.URL = option.Some(images[(index-1)%len(images)])
		info.ThumbURL = info.URL
	}
	if status == upload.Uploading {
		info.Percent = option.Some(50.0)
	}
	item, err := upload.NewFile(info)
	if err != nil {
		panic(err)
	}
	return item
}
func sample() []upload.File {
	return []upload.File{file(1, "xxx.png", upload.Uploading), file(2, "yyy.png", upload.Done), file(3, "zzz.png", upload.Error)}
}
func gallery(path string, kind upload.ListType, count int) templ.Component {
	var items []upload.File
	for i := 1; i <= count; i++ {
		items = append(items, file(i, "image.png", upload.Done))
	}
	items = append(items, file(count+1, "image.png", upload.Uploading), file(count+2, "image.png", upload.Error))
	return upload.New(
		upload.Props{
			Action:          path,
			ListType:        kind,
			MaxCount:        option.Some(8.0),
			DefaultFileList: option.Some(items),
			Class:           "showcase-upload-gallery",
		},
		column(plusIcon(), antgo.Text("Upload")),
	)
}

// Demo: basic
func Basic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return picker(upload.Props{Action: receiver(mux, "basic")}, "Click to Upload"), nil
}

// Demo: avatar
func Avatar(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	path := receiver(mux, "avatar")
	file := expr.Get(expr.Value(), expr.Literal("file"))
	mime := expr.Get(file, expr.Literal("type"))
	allowed := expr.Call("includes", expr.Array(expr.Literal("image/png"), expr.Literal("image/jpeg")), mime)
	small := expr.Call("less", expr.Get(file, expr.Literal("size")), expr.Literal(2<<20))
	rule := expr.If(expr.Call("and", allowed, small), expr.Literal(string(upload.Upload)), expr.Literal(string(upload.Ignore)))
	image := func(kind upload.ListType) templ.Component {
		return upload.New(
			upload.Props{
				Action:       path,
				Class:        "showcase-upload-avatar",
				BeforeUpload: upload.BeforeRule{Resolve: rule},
				ListType:     kind,
				Accept:       "image/png,image/jpeg",
				MaxCount:     option.Some(1.0),
			},
			column(plusIcon(), antgo.Text("Upload")),
		)
	}
	return row(image(upload.PictureCard), image(upload.PictureCircle)), nil
}

// Demo: defaultFileList
func DefaultFileList(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return picker(upload.Props{Action: receiver(mux, "default"), DefaultFileList: option.Some(sample())}, "Upload"), nil
}

// Demo: picture-card
func PictureCard(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return gallery(receiver(mux, "card"), upload.PictureCard, 4), nil
}

// Demo: picture-circle
func PictureCircle(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return gallery(receiver(mux, "circle"), upload.PictureCircle, 1), nil
}

// Demo: fileList
func FileList(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	files := state.New("upload-files", []upload.File{file(1, "xxx.png", upload.Done)})
	return picker(
		upload.Props{
			Action:   receiver(mux, "controlled"),
			Bind:     state.Bind(files),
			MaxCount: option.Some(2.0),
			Multiple: option.Some(true),
		},
		"Upload",
	), nil
}

// Demo: drag
func Drag(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return upload.NewDragger(upload.DraggerProps{Props: upload.Props{Action: receiver(mux, "drag"), Multiple: option.Some(true)}},
		element.New(
			"p",
			element.Props{Class: "ant-upload-drag-icon", Style: semantic.Style{"font-size": "38px", "color": "#1677ff"}},
			inboxIcon(),
		),
		element.New("p", element.Props{Class: "ant-upload-text"}, antgo.Text("Click or drag file to this area to upload")),
		element.New(
			"p",
			element.Props{Class: "ant-upload-hint"},
			antgo.Text("Support for a single or bulk upload. Strictly prohibited from uploading company data or other banned files."),
		)), nil
}

// Demo: paste
func Paste(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return picker(
		upload.Props{Action: receiver(mux, "paste"), Pastable: option.Some(true), Multiple: option.Some(true)},
		"Paste or click to upload",
	), nil
}

// Demo: directory
func Directory(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return picker(upload.Props{Action: receiver(mux, "directory"), Directory: option.Some(true)}, "Upload Directory"), nil
}

// Demo: upload-manually
func UploadManually(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	files := state.New("upload-queued", "")
	return column(picker(
		upload.Props{Action: receiver(mux, "manual"), Class: "showcase-upload-manual", Multiple: option.Some(true)},
		"Select File",
	),
		input.New(input.Props{ID: "upload-waiting-files", Style: semantic.Style{"display": "none"}, Bind: state.Bind(files)}), input.New(input.Props{
			ReadOnly:    true,
			Variant:     config.Borderless,
			Placeholder: "No files selected",
			Bind:        state.Bind(files),
			Attrs:       templ.Attributes{"aria-label": "Selected files", "aria-live": "polite"},
		}),
		button.New(
			button.Props{ID: "upload-start", Type: button.Primary, DisabledWhen: state.Is(files, "")},
			antgo.Text("Start Upload"),
		)), nil
}

// Demo: upload-png-only
func UploadPngOnly(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	mime := expr.Get(expr.Get(expr.Value(), expr.Literal("file")), expr.Literal("type"))
	rule := expr.If(
		expr.Call("equal", mime, expr.Literal("image/png")),
		expr.Literal(string(upload.Upload)),
		expr.Literal(string(upload.Ignore)),
	)
	return picker(
		upload.Props{
			Action:       receiver(mux, "only-png"),
			Accept:       "image/png",
			Multiple:     option.Some(true),
			BeforeUpload: upload.BeforeRule{Resolve: rule},
		},
		"Upload png only",
	), nil
}

// Demo: picture-style
func PictureStyle(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return upload.New(
		upload.Props{Action: receiver(mux, "picture-style"), ListType: upload.Picture, DefaultFileList: option.Some(sample())},
		button.New(button.Props{Type: button.Primary, Icon: uploadIcon()}, antgo.Text("Upload")),
	), nil
}

// Demo: preview-file
func PreviewFile(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	preview := &upload.PreviewFileSource{URL: receiver(mux, "thumbnail")}
	return picker(upload.Props{Action: receiver(mux, "preview"), ListType: upload.Picture, PreviewFile: preview}, "Upload"), nil
}

// Demo: max-count
func MaxCount(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	path := receiver(mux, "max")
	return stack(
		picker(upload.Props{Action: path, ListType: upload.Picture, MaxCount: option.Some(1.0)}, "Upload (Max: 1)"),
		picker(
			upload.Props{Action: path, ListType: upload.Picture, MaxCount: option.Some(3.0), Multiple: option.Some(true)},
			"Upload (Max: 3)",
		),
	), nil
}

// Demo: transform-file
func TransformFile(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return picker(
		upload.Props{
			Action:   receiver(mux, "transform"),
			Class:    "showcase-upload-watermark",
			ListType: upload.Picture,
			Accept:   "image/png,image/jpeg",
		},
		"Upload",
	), nil
}

// Demo: upload-with-aliyun-oss
func UploadWithAliyunOss(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	objectName := expr.Call("concat", expr.Literal("user-dir/"), expr.Get(expr.Value(), expr.Literal("name")))
	fields := expr.Object(map[string]expr.Expression{
		"key":            objectName,
		"policy":         expr.Literal("local-demo"),
		"OSSAccessKeyId": expr.Literal("example"),
		"Signature":      expr.Literal("example"),
	})
	return picker(upload.Props{Action: receiver(mux, "oss"), DataResolve: fields}, "Click to Upload"), nil
}

// Demo: upload-custom-action-icon
func UploadCustomActionIcon(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	icons := upload.ListConfig{
		ShowDownloadIcon: option.Some(true),
		RemoveIcon:       upload.ActionIcon{Node: content.Text("移除")},
		DownloadIcon:     upload.ActionIcon{Node: content.Text("下载")},
		Extra:            content.Text(" "),
	}
	items := []upload.File{file(1, "xxx.png", upload.Done), file(2, "yyy.png", upload.Done), file(3, "zzz.png", upload.Done)}
	return picker(
		upload.Props{
			Class:                "showcase-upload-details",
			Action:               receiver(mux, "icons"),
			DefaultFileList:      option.Some(items),
			ShowUploadListConfig: &icons,
		},
		"Upload",
	), nil
}

// Demo: drag-sorting
func DragSorting(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var items []upload.File
	for i := 1; i <= 4; i++ {
		items = append(items, file(i, fmt.Sprintf("image%d.png", i), upload.Done))
	}
	items = append(items, file(5, "image.png", upload.Error))
	return picker(
		upload.Props{
			Action:          receiver(mux, "reorder"),
			Class:           "showcase-upload-sort",
			DefaultFileList: option.Some(items),
			Multiple:        option.Some(true),
		},
		"Click to Upload",
	), nil
}

// Demo: crop-image
func CropImage(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return upload.New(
		upload.Props{
			Action:          receiver(mux, "crop"),
			Class:           "showcase-upload-crop",
			ListType:        upload.PictureCard,
			Accept:          "image/png,image/jpeg",
			DefaultFileList: option.Some([]upload.File{file(1, "image.png", upload.Done)}),
		},
		antgo.Text("+ Upload"),
	), nil
}

// Demo: customize-progress-bar
func CustomizeProgressBar(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	bar := progress.Props{
		ShowInfo:    option.Some(true),
		StrokeWidth: option.Some(3.0),
		StrokeColor: progress.Gradient{{Position: "0%", Color: "#108ee9"}, {Position: "100%", Color: "#87d068"}},
	}
	return picker(upload.Props{Action: receiver(mux, "progress"), Progress: &bar}, "Click to Upload"), nil
}

// Demo: style-class
func StyleClass(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	path := receiver(mux, "styles")
	styles := semantic.Styles{
		"item":    {"border-radius": "2px", "background-color": "rgba(5,5,5,0.06)", "height": "30px"},
		"trigger": {"padding": "8px", "border-radius": "4px", "background-color": "rgba(84,89,172,0.1)"},
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(upload.Props).Multiple.Or(false) {
			return semantic.Slots{Styles: semantic.Styles{
				"root":    {"border": "1px solid #5459AC", "border-radius": "6px", "padding": "16px"},
				"trigger": {"background-color": "rgba(84,89,172,0.2)"},
			}}
		}
		return semantic.Slots{}
	}
	return column(
		picker(upload.Props{Action: path, DefaultFileList: option.Some(sample()), Styles: styles}, "Upload"),
		picker(
			upload.Props{
				Action:          path,
				DefaultFileList: option.Some(sample()),
				Styles:          styles,
				Multiple:        option.Some(true),
				ResolveSemantic: resolve,
			},
			"Upload",
		),
	), nil
}

func uploadIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16v5h18v-5M12 16V3m-6 6 6-6 6 6"/></svg></span>`)
}

func inboxIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l3-6h12l3 6v10H3zM3 10h5a4 4 0 0 0 8 0h5"/></svg></span>`)
}

func plusIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18M12 3v18"/></svg></span>`)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}
