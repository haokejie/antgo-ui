package event

import "github.com/haokejie/antgo-ui/value"

// DOMEvent is a snapshot, not a live DOM event. Properties preserve available
// primitive fields, touch lists and transferable metadata without losing zeros
// or missing values. DOM methods and File/Blob bytes do not cross this boundary.
type DOMEvent struct {
	Type            string                 `json:"type"`
	TargetID        string                 `json:"targetID"`
	CurrentTargetID string                 `json:"currentTargetID"`
	RelatedTargetID string                 `json:"relatedTargetID"`
	Properties      map[string]value.Value `json:"properties"`
}
type DOMType string

const (
	KeyDown       DOMType = "keydown"
	KeyUp         DOMType = "keyup"
	Focus         DOMType = "focus"
	Blur          DOMType = "blur"
	MouseDown     DOMType = "mousedown"
	MouseUp       DOMType = "mouseup"
	MouseEnter    DOMType = "mouseenter"
	MouseLeave    DOMType = "mouseleave"
	PointerDown   DOMType = "pointerdown"
	PointerUp     DOMType = "pointerup"
	PointerCancel DOMType = "pointercancel"
	TouchStart    DOMType = "touchstart"
	TouchEnd      DOMType = "touchend"
	TouchCancel   DOMType = "touchcancel"
)

// DOMListener applies synchronous browser options before emitting the snapshot.
// Capture and bubble listeners may coexist; Passive and PreventDefault conflict.
type DOMListener struct {
	Type            DOMType
	Binding         Binding[DOMEvent]
	Capture         bool
	Passive         bool
	PreventDefault  bool
	StopPropagation bool
}
type DOMEvents []DOMListener
