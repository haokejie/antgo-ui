package table

import (
	"encoding/json"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"
)

type nativeRow = protocol.TableRow

type nativeLeaf struct {
	Key   string
	Kind  string
	Width any
	Align string
}
type nativeHeader struct {
	Scrollbar        bool
	ColumnKey        string
	ColSpan, RowSpan int
	IsLeaf           bool
}
type nativeChoiceControl struct {
	Type      string
	Attrs     templ.Attributes
	ClassName string
	Style     map[string]any
}
type nativeSelectionRender struct {
	Checked bool
	Index   int
	Origin  nativeChoiceControl
}
type nativeChoice struct {
	Control *nativeChoiceControl

	Key                              json.RawMessage
	Checked, Indeterminate, Disabled bool
	AriaLabel                        string
}
type nativeSelection struct {
	RawKeys json.RawMessage
	Keys    []json.RawMessage
	Header  struct {
		Checked, Indeterminate, Disabled, Hidden bool
		Control                                  *nativeChoiceControl
		OriginControl                            *nativeChoiceControl
	}
	Rows []nativeChoice
}
type nativeSortState struct {
	Key       string
	SortOrder *string
}
type expandAllIcon struct {
	nativeIcon
	Expandable bool
}

type nativePlan struct {
	FlatRows  []nativeFlatRow
	Expansion struct {
		All              *expandAllIcon
		Type             any
		Keys             []json.RawMessage
		IndentSize       float64
		ExpandRowByClick bool
	}
	SortStates  []nativeSortState
	PageRows    []nativeRow
	LeafColumns []nativeLeaf
	HeaderRows  [][]nativeHeader
	Pagination  struct {
		Enabled                  bool
		Current, PageSize, Total float64
	}
	Selection       *nativeSelection
	FilterDropdowns []nativeFilterDropdown
}
type plannedCell struct {
	Row    json.RawMessage
	Column string
	Value  value.Value
	Text   string
}
type initialView struct {
	VirtualBody      bool
	Virtual          *nativeVirtual
	Presentation     nativePresentation
	State            json.RawMessage
	Plan             nativePlan
	Classes          []string
	StateKey         string
	Cells            []plannedCell
	SerializedLayout nativeLayout
	SorterTips       map[string]sorterTip
}
type sourceView struct {
	Name    string
	Content templ.Component
}
type headerView struct {
	PresentationPosition string
	Native               nativePresentedCell
	SortIconKey          string
	SortIcon             templ.Component
	Key, SortOrder       string
	Content, Filter      templ.Component
	Sortable             bool
	ShowUp, ShowDown     bool
	Sorter               templ.Component
	Position             string
}
type cellView struct {
	Native                  nativePresentedCell
	Column, Text            string
	Content                 templ.Component
	Selection, Expand, Nest bool
	Index                   int
	PaddingLeft             string
	Icon                    *nativeIcon
}
type rowView struct {
	Native                     nativePresentedRow
	Indent, Index, RenderIndex int
	Expanded, ExpandedMounted  bool
	Icon                       *nativeIcon
	Detail                     templ.Component
	IconContent                templ.Component
	DetailClass                string
	Key, Canonical             string
	Cells                      []cellView
}
type view struct {
	Browser                                                                  bool
	Components                                                               Components
	Virtual                                                                  *virtualView
	VirtualEnabled                                                           bool
	Spin                                                                     spin.Props
	ExpandRowByClick                                                         bool
	Presentation                                                             nativePresentation
	Summary                                                                  summaryView
	Layout                                                                   nativeLayout
	MeasureTitles                                                            []templ.Component
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, Caller, Classes, Size string
	Consumer, Bordered, RTL, ShowHeader, HasTitle, HasFooter                 bool
	State                                                                    protocol.SemanticState
	Attrs                                                                    templ.Attributes
	Headers                                                                  [][]headerView
	Rows                                                                     []rowView
	Leaves                                                                   []nativeLeaf
	Title, Footer, Empty, TopPagination, Pagination                          templ.Component
	Sources                                                                  []sourceView
}
