package modal

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
)

type MethodType string

const (
	InfoType    MethodType = "info"
	SuccessType MethodType = "success"
	ErrorType   MethodType = "error"
	WarningType MethodType = "warning"
	ConfirmType MethodType = "confirm"
)

// MethodProps uses the normal Modal appearance and content options. The service
// owns Open and Bind. OnOk/OnCancel complete through real event requests: success
// closes the dialog, while a rejected request keeps it open and clears loading.
type MethodProps struct {
	Props
	static          bool
	Key             key.Value
	Type            MethodType
	Content, Icon   content.Node
	OkCancel        option.Value[bool]
	AutoFocusButton option.Value[string]
	OnOk, OnCancel  event.Binding[MethodAction]
	AfterClose      event.Binding[MethodClose]
}

type MethodAction struct {
	Key   value.Value    `json:"key"`
	Event event.DOMEvent `json:"event"`
}
type MethodClose struct {
	Key value.Value `json:"key"`
}

type HolderProps struct {
	ID       string
	Ref      Ref
	Key      key.Value
	Sources  []MethodProps
	renderer *methodRendererState
}
