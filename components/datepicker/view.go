package datepicker

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"strings"
)

type nativeCell struct {
	Key, ContentKey, Text, Type                                             string
	Title                                                                   *string
	Value                                                                   json.RawMessage
	InView, Selected, Today, Disabled, Hover, InRange, RangeStart, RangeEnd bool
}
type nativeRow struct {
	Key, ClassName string
	Cells          []nativeCell
	Week           *nativeWeek
}
type nativeWeek struct {
	Value           json.RawMessage
	Text, ClassName string
	Disabled        bool
}
type nativeHeaderCell struct {
	Key, Text  string
	LabelStyle map[string]any
}
type nativeHeaderAction struct {
	Key              string
	Label            *string
	Disabled, Hidden bool
	Value            json.RawMessage
}
type nativeHeaderView struct {
	Key, Text string
	Label     *string
	Mode      *string
	Value     json.RawMessage
}
type nativePanel struct {
	Type, ClassName string
	HeaderCells     []nativeHeaderCell
	Rows            []nativeRow
	Header          struct {
		Actions []nativeHeaderAction
		Views   []nativeHeaderView
	}
}
type initialView struct {
	ShowNow, NowDisabled, OKDisabled bool
	Panels                           []nativePanel
	Inputs                           [2]nativeRangeInput
	Panel                            nativePanel
	TimePanel                        *nativeTimePanel
	Text, Classes, CSS               string
	Size                             int
	State                            protocol.SemanticState
	ClearVisible                     bool
	Tags, TagItems                   []nativeTag
	TagRest                          *string
	TagRestHidden                    bool
	TagCSS                           string
}
type nativeTag struct {
	Key, ContentKey, Label     string
	Value                      date.Value
	Disabled, Closable, Hidden bool
}
type tagView struct {
	nativeTag
	Owner, Prefix string
	Content       templ.Component
}
type nativeTimeUnit struct {
	Label              string
	Value              json.RawMessage
	Disabled, Selected bool
}
type nativeTimeColumn struct {
	Type  string
	Units []nativeTimeUnit
}
type nativeTimePanel struct {
	HeaderText string
	Columns    []nativeTimeColumn
}
type timeUnitView struct {
	nativeTimeUnit
	Key     string
	Content templ.Component
}
type timeColumnView struct {
	Type  string
	Units []timeUnitView
}
type timePanelView struct {
	HeaderText string
	Columns    []timeColumnView
}
type sourceView struct {
	Name    string
	Content templ.Component
}
type cellView struct {
	nativeCell
	Owner, Prefix string
	State         protocol.SemanticState
	Content       templ.Component
}
type rowView struct {
	Key, ClassName string
	Cells          []cellView
	Week           *weekView
}
type weekView struct {
	nativeWeek
	Key string
}
type headerCellView struct {
	Key, Text, LabelMarker string
}
type panelView struct {
	Navigation                map[string]templ.Component
	Component                 element.Renderer
	PanelIndex                int
	Owner, Prefix, Type       string
	ClassName                 string
	State                     protocol.SemanticState
	Actions                   []nativeHeaderAction
	Views                     []nativeHeaderView
	HeaderCells               []headerCellView
	Rows                      []rowView
	Footer, OK, NowButton     templ.Component
	Presets                   []templ.Component
	ShowNow, NeedConfirm, RTL bool

	Time     *timePanelView
	TimeOnly bool
	ShowTime bool
}
type nativeRangeInput struct {
	Text                                        string
	Size                                        int
	Active, Helped, Disabled, Invalid, ReadOnly bool
}

type view struct {
	ClearTabIndex                                                                           *int
	InputComponent                                                                          element.Renderer
	Range                                                                                   bool
	Separator                                                                               templ.Component
	InputIDs, RangePlaceholders                                                             [2]string
	RangeInputs                                                                             [2]nativeRangeInput
	RangeAttrs                                                                              [2]templ.Attributes
	ID, Root, Prefix, Theme, CSSVar, Caller, Classes, StateKey, Config, Text, ClearLabel    string
	State                                                                                   protocol.SemanticState
	Disabled, ReadOnly, AutoFocus, Required, HasPrefix, HasSuffix, AllowClear, ClearVisible bool
	Size                                                                                    int
	PrefixNode, SuffixNode, ClearIcon, Feedback                                             templ.Component
	RemoveIcon                                                                              templ.Component
	Attrs, RootAttrs                                                                        templ.Attributes
	Sources                                                                                 []sourceView
	Multiple                                                                                bool
	Tags                                                                                    []tagView
	TagRest                                                                                 *string
	TagRestHidden                                                                           bool
	Placeholder                                                                             string
}

func (v view) customInput(attrs templ.Attributes) templ.Component {
	return contents.NativeSlot("datepicker: Components.Input", "div", []string{"input"}, v.InputComponent, attrs, nil)
}

func (v view) multipleInputAttrs() templ.Attributes {
	return templ.Attributes{"class": v.Prefix + "-multiple-input", "value": v.Text, "readonly": true, "autofocus": v.AutoFocus, "data-antgo-datepicker-multiple-input": ""}
}

func (v panelView) nativeAttrs() templ.Attributes {
	return templ.Attributes{"class": templ.Classes(v.Prefix+"-panel", templ.KV(v.Prefix+"-panel-rtl", v.RTL)).String(), "tabindex": "0", "data-antgo-datepicker-panel": "", "data-antgo-datepicker-panel-index": fmt.Sprint(v.PanelIndex)}
}

func (v panelView) customPanel() templ.Component {
	return contents.NativeSlot("datepicker: Components.Panels", "div", nil, v.Component, v.nativeAttrs(), panelBody(v))
}

func (v view) rootAttrs() templ.Attributes {
	a := templ.Attributes{"id": v.Root, "class": v.Classes, "data-antgo-component": "datepicker", "data-antgo-prefix": v.Prefix, "data-antgo-theme": v.Theme, "data-antgo-css-var": v.CSSVar, "data-antgo-css-var-user": v.Caller, "data-antgo-datepicker-style": "", "data-antgo-props": v.Config, "data-antgo-state-key": v.StateKey, "data-antgo-semantic-owner": v.Root, "data-antgo-semantic-state": v.State.Key, "data-antgo-reset": "false"}
	for k, x := range v.RootAttrs {
		a[k] = x
	}
	return a
}
func (v view) nativeAttrs() templ.Attributes {
	a := templ.Attributes{"id": v.ID, "value": v.Text, "aria-invalid": "false", "size": v.Size, "data-antgo-part": "datepicker-input", "data-antgo-semantic-part": "input", "data-antgo-semantic-part-owner": v.Root, "class": v.State.ClassNames["input"]}
	if v.Disabled {
		a["disabled"] = true
	}
	if v.ReadOnly {
		a["readonly"] = true
	}
	if v.AutoFocus {
		a["autofocus"] = true
	}
	if v.Required {
		a["required"] = true
	}
	for k, x := range v.Attrs {
		a[k] = x
	}
	return a
}
func (c cellView) attrs() templ.Attributes {
	a := templ.Attributes{"class": templ.Classes(c.Prefix+"-cell", c.State.ClassNames["popup.item"], templ.KV(c.Prefix+"-cell-in-view", c.InView), templ.KV(c.Prefix+"-cell-selected", c.Selected), templ.KV(c.Prefix+"-cell-today", c.Today), templ.KV(c.Prefix+"-cell-disabled", c.Disabled), templ.KV(c.Prefix+"-cell-hover", c.Hover)).String(), "data-antgo-datepicker-cell": c.ContentKey, "data-antgo-datepicker-value": string(c.Value), "data-antgo-semantic-part": "popup.item", "data-antgo-semantic-part-owner": c.Owner}
	if c.Title != nil {
		a["title"] = *c.Title
	}
	return a
}
func contentComponent(n content.Node) templ.Component { return contents.Render(n, nil) }
func registerStyleAttributes(id string, attrs templ.Attributes) error {
	for k := range attrs {
		if k == "id" || k == "style" || k == "class" || k == "value" || strings.HasPrefix(k, "data-antgo-") {
			return fmt.Errorf("datepicker: reserved input attribute %s", k)
		}
	}
	return nil
}
func quote(id string) string { return semanticstyles.Quote(id) }
func actionName(name string) string {
	switch name {
	case "superPrev":
		return "super-prev"
	case "superNext":
		return "super-next"
	default:
		return name
	}
}

func headerViewAttrs(h nativeHeaderView) templ.Attributes {
	a := templ.Attributes{}
	if h.Label != nil {
		a["aria-label"] = *h.Label
	}
	return a
}

func headerActionAttrs(a nativeHeaderAction) templ.Attributes {
	attrs := templ.Attributes{}
	if a.Label != nil {
		attrs["aria-label"] = *a.Label
	}
	if a.Hidden {
		attrs["data-antgo-datepicker-header-hidden"] = "true"
	}
	return attrs
}

func timeValueText(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	return string(raw)
}

func tagValue(value date.Value) string { raw, _ := json.Marshal(value); return string(raw) }

func (t tagView) overflowAttrs() templ.Attributes {
	a := templ.Attributes{"class": t.Prefix + "-selection-overflow-item", "data-antgo-datepicker-overflow-slot": t.ContentKey}
	if t.Hidden {
		a["aria-hidden"] = "true"
	}
	return a
}
func (v view) restAttrs() templ.Attributes {
	a := templ.Attributes{"class": v.Prefix + "-selection-overflow-item " + v.Prefix + "-selection-overflow-item-rest", "data-antgo-datepicker-overflow-slot": "rest"}
	if v.TagRestHidden {
		a["aria-hidden"] = "true"
	}
	return a
}

func (v view) rangeInputAttrs(i int) templ.Attributes {
	a := maps.Clone(v.RangeAttrs[i])
	if a == nil {
		a = templ.Attributes{}
	}
	r := v.RangeInputs[i]
	a["id"] = v.InputIDs[i]
	a["value"] = r.Text
	a["size"] = r.Size
	a["placeholder"] = v.RangePlaceholders[i]
	a["autocomplete"] = "off"
	a["date-range"] = []string{"start", "end"}[i]
	a["aria-invalid"] = fmt.Sprint(r.Invalid)
	a["data-antgo-datepicker-range-input"] = fmt.Sprint(i)
	a["data-antgo-semantic-part"] = "input"
	a["data-antgo-semantic-part-owner"] = v.Root
	a["class"] = v.State.ClassNames["input"]
	if r.Disabled {
		a["disabled"] = true
	}
	if r.ReadOnly {
		a["readonly"] = true
	}
	if v.AutoFocus && !r.Disabled && (i == 0 || v.RangeInputs[0].Disabled) {
		a["autofocus"] = true
	}
	return a
}
