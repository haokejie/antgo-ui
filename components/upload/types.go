// Package upload provides browser File uploads through explicit multipart HTTP endpoints.
package upload

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Status string

const (
	Uploading Status = "uploading"
	Done      Status = "done"
	Error     Status = "error"
	Removed   Status = "removed"
)

type Method string

const (
	POST  Method = "POST"
	PUT   Method = "PUT"
	PATCH Method = "PATCH"
)

type ListType string

const (
	Text          ListType = "text"
	Picture       ListType = "picture"
	PictureCard   ListType = "picture-card"
	PictureCircle ListType = "picture-circle"
)

// ListConfig enables the standard list actions. Unspecified flags retain the
// source defaults; it is mutually exclusive with ShowUploadList.
type ListConfig struct {
	ShowRemoveIcon, ShowPreviewIcon, ShowDownloadIcon option.Value[bool]
	// Resolve reads the current File metadata. A flag and its expression are exclusive.
	ShowRemoveIconResolve, ShowPreviewIconResolve, ShowDownloadIconResolve expr.Expression
	Extra, PreviewIcon                                                     content.Node
	RemoveIcon, DownloadIcon                                               ActionIcon
	ExtraRender, PreviewIconRender                                         func(context.Context, File) (content.Node, error)
	RemoveIconRender, DownloadIconRender                                   func(context.Context, File) (ActionIcon, error)
}

// ActionIcon supplies an element's root click prop. The Upload action runs first.
// OnClick requires a Go element; a scalar or null Node cannot own this callback.
type ActionIcon struct {
	Node    content.Node
	OnClick event.Binding[IconClick]
}
type IconClick struct {
	File  File           `json:"file"`
	Event event.DOMEvent `json:"event"`
}
type IconRenderInfo struct {
	File     File
	ListType ListType
}
type ItemActions struct{ Preview, Download, Remove event.Action }
type ItemRenderInfo struct {
	// Origin may be rendered once. It is the real default item, including its Tooltip.
	Origin   templ.Component
	File     File
	FileList []File
	Actions  ItemActions
}

// Role identifies one physical Go list-content source, without changing its Region.
type Role struct {
	Owner, PhysicalOwner, Part string
	File                       File
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type BeforeDecision string

const (
	Upload BeforeDecision = "upload"
	Keep   BeforeDecision = "keep"
	Ignore BeforeDecision = "ignore"
)

// BeforeRule resolves to upload, keep (list only), or ignore (neither list nor request).
// Value is the metadata object {file, fileList}; expressions never receive bytes.
type BeforeRule struct {
	Decision BeforeDecision
	Resolve  expr.Expression
}

// BeforeInput contains metadata only. Later batch members may not yet own a uid
// when the source invokes this callback; FileList preserves that absence.
type BeforeInput struct {
	File     File
	FileList []value.Value
}

// FileTransform selects an explicit binary HTTP endpoint. The browser sends the
// original File there; the endpoint's response bytes become the transformed Blob.
type FileTransform struct {
	URL             string
	Headers         map[string]string
	WithCredentials bool
	// File controls the actual File constructor. Nil keeps a Blob result so the
	// source processFile constructs a File using the original name and type.
	File *TransformFileInfo
}
type TransformFileInfo struct {
	Name, Type   string
	LastModified option.Value[float64]
}

// RequestInput describes the original post options after file conversion and
// Action/Data resolution. File is metadata for the real parsed browser File.
type RequestInput struct {
	File                     File
	Action, Filename, Method string
	Data, Headers            value.Value
	WithCredentials          option.Value[bool]
}
type RequestMode string

const (
	DefaultRequest RequestMode = "default"
	StreamRequest  RequestMode = "stream"
)

type RequestPlan struct {
	Mode           RequestMode
	Source         *RequestStreamSource
	DefaultOptions *DefaultRequestOptions
}
type RequestStreamSource struct {
	URL             string
	Headers         map[string]string
	WithCredentials bool
}

// PreviewFileSource posts the real origin File/Blob as multipart file. Its HTTP
// endpoint returns a JSON string used by the original thumbnail Promise.
type PreviewFileSource struct {
	URL             string
	Headers         map[string]string
	WithCredentials bool
}

// RemoveRule resolves against one File metadata object. Only false vetoes removal.
type RemoveRule struct {
	Allow   option.Value[bool]
	Resolve expr.Expression
}

type AcceptConfig = config.UploadAcceptConfig
type Change struct {
	File     File           `json:"file"`
	FileList []File         `json:"fileList"`
	Event    *ProgressEvent `json:"event,omitempty"`
}
type ProgressEvent struct {
	Percent value.Value `json:"percent,omitempty"`
}
type Drop struct {
	Event event.DOMEvent `json:"event"`
}
type FileEvent struct {
	File File `json:"file"`
}

type Props struct {
	ID, PrefixCls, Class, RootClass string
	Key                             key.Value
	Ref                             Ref
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	FileList, DefaultFileList       option.Value[[]File]
	Bind                            state.Binding[[]File]
	Action                          string
	// Resolve expressions read original File metadata after BeforeUpload. Their
	// results are a request URL and a plain data object, respectively.
	ActionResolve, DataResolve expr.Expression
	Name                       option.Value[string]
	Method                     Method
	// Headers values are strings; nil explicitly suppresses a header.
	Headers                                                                      map[string]*string
	Data                                                                         any
	Accept                                                                       any // string, option.Value[string], AcceptConfig or *AcceptConfig
	Capture                                                                      any // bool or string; true is an empty attribute and false is omitted
	Multiple, Disabled, WithCredentials, OpenFileDialogOnClick, HasControlInside option.Value[bool]
	Directory, Pastable                                                          option.Value[bool]
	DisabledWhen                                                                 state.Condition
	MaxCount                                                                     option.Value[float64]
	ShowUploadList                                                               option.Value[bool]
	ShowUploadListConfig                                                         *ListConfig
	ListType                                                                     ListType
	BeforeUpload                                                                 BeforeRule
	OnRemove                                                                     RemoveRule
	// Processor supplies explicit HTTP metadata decisions for configured roles.
	Processor   *Processor
	PreviewFile *PreviewFileSource
	// IsImageURL reads current File metadata synchronously for the original icon
	// and thumbnail branches; leaving it unset retains the source predicate.
	IsImageURL            expr.Expression
	OnChange              event.Binding[Change]
	OnDrop                event.Binding[Drop]
	OnPreview, OnDownload event.Binding[FileEvent]
	Locale                map[string]string
	Style                 semantic.Style
	ClassNames            semantic.ClassNames
	Styles                semantic.Styles
	ResolveSemantic       semantic.Resolver
	Progress              *progress.Props
	IconRender            func(context.Context, IconRenderInfo) (content.Node, error)
	ItemRender            func(context.Context, ItemRenderInfo) (content.Node, error)
	renderer              *rendererState
	progressResolved      map[string]progress.ParentResult
}
type DraggerProps struct {
	Props
	Height option.Value[float64]
}
