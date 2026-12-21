// Package table provides typed records, native table markup and source-backed table state.
package table

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type SortOrder string

const (
	NoSort  SortOrder = ""
	Ascend  SortOrder = "ascend"
	Descend SortOrder = "descend"
)

type Filter struct {
	Text     string       `json:"text"`
	Value    any          `json:"value"`
	Children []Filter     `json:"children,omitempty"`
	Label    content.Node `json:"-"`
}
type EllipsisOptions struct {
	ShowTitle option.Value[bool]
}
type SorterTooltipOptions struct {
	Target string
	Props  tooltip.Props
}

// Components replaces native table elements while preserving their attributes
// and children. Virtual body slots use div elements.
type Components struct {
	Table, HeaderWrapper, HeaderRow, HeaderCell element.Renderer
	BodyWrapper, BodyRow, BodyCell              element.Renderer
	// ExpandIcon supplies the contents of row and expand-all controls. Record is nil for the latter.
	ExpandIcon func(context.Context, ExpandIconInfo[any]) (content.Node, error)
}

func (c Components) custom() bool {
	return c.Table != nil || c.HeaderWrapper != nil || c.HeaderRow != nil || c.HeaderCell != nil ||
		c.BodyWrapper != nil || c.BodyRow != nil || c.BodyCell != nil || c.ExpandIcon != nil
}

type Column[T any] struct {
	Key string
	// NoDefaults keeps the column's own declaration, including plain zero values.
	NoDefaults       bool
	DataIndex        any
	Title            content.Node
	Children         []Column[T]
	ColSpan, RowSpan option.Value[int]
	Hidden           bool
	RowScope         string
	OnCell           func(context.Context, T, int) (CellProps, error)
	OnHeaderCell     func(context.Context, Column[T]) (CellProps, error)
	// Width accepts a number of pixels or a CSS length string; nil leaves it unspecified.
	Width    any
	MinWidth option.Value[float64]
	// Ellipsis accepts bool or EllipsisOptions.
	Ellipsis   any
	Responsive []grid.Breakpoint
	// Fixed accepts bool or FixStart, FixEnd, FixLeft, or FixRight.
	Fixed  any
	Align  string
	Class  string
	Sorter expr.Expression
	// SortIcon returns content for NoSort, Ascend and Descend. Each state is prepared once per visible header.
	SortIcon                            func(SortOrder) content.Node
	SortMultiple                        option.Value[float64]
	SortOrder, DefaultSortOrder         option.Value[SortOrder]
	SortDirections                      []SortOrder
	ShowSorterTooltip                   any
	Filters                             []Filter
	FilteredValue, DefaultFilteredValue option.Value[[]any]
	OnFilter                            expr.Expression
	FilterMultiple                      option.Value[bool]
	FilterMode                          FilterMode
	// FilterSearch 接受 bool 或纯表达式，Value 为 {input, record}。
	FilterSearch               any
	FilterOnClose, Filtered    option.Value[bool]
	FilterDropdown, FilterIcon content.Node
	FilterDropdownProps        *FilterDropdownConfig
	// 动态筛选面板与图标读取当前筛选状态，须使用 NewRenderer。
	RenderFilterDropdown              func(context.Context, FilterDropdownProps) (content.Node, error)
	RenderFilterIcon                  func(context.Context, bool) (content.Node, error)
	FilterResetToDefaultFilteredValue bool
	Render                            func(context.Context, value.Value, T, int) (content.Node, error)
	// ShouldCellUpdate 是同步布尔表达式，Value 包含 record 和上次实际显示的 prevRecord。
	// 返回 false 时保留同一行键、列键的内容，行属性和事件仍更新。
	ShouldCellUpdate expr.Expression
}
type PaginationConfig struct {
	Current, DefaultCurrent, PageSize, DefaultPageSize option.Value[float64]
	Bind, PageSizeBind                                 state.Binding[float64]
	Total                                              option.Value[float64]
	OnChange, OnShowSizeChange                         event.Binding[pagination.Change]
	// Placement accepts topStart, topCenter, topEnd, bottomStart, bottomCenter, bottomEnd and none.
	// Each edge uses its first entry. An empty slice or only none keeps paging without controls.
	Placement []string
	// Deprecated: use Placement. Position accepts the upstream left/right names when Placement is nil.
	Position         []string
	Components       pagination.Components
	ShowSizeChanger  any
	PageSizeOptions  []any
	HideOnSinglePage bool
}
type SelectionType string

const (
	CheckboxSelection SelectionType = "checkbox"
	RadioSelection    SelectionType = "radio"
)

type SelectionAction string

const (
	SelectionAll    SelectionAction = "all"
	SelectionInvert SelectionAction = "invert"
	SelectionNone   SelectionAction = "none"
)

type SelectionMenuSelect[K any] struct {
	ChangeableRowKeys []K `json:"changeableRowKeys"`
}

type SelectionItem[K any] struct {
	Action   SelectionAction
	Key      string
	Text     content.Node
	OnSelect event.Binding[SelectionMenuSelect[K]]
}

type SelectionSelect struct {
	Record       value.Value    `json:"record"`
	Selected     bool           `json:"selected"`
	SelectedRows value.Value    `json:"selectedRows"`
	NativeEvent  event.DOMEvent `json:"nativeEvent"`
}

type SelectionRows struct {
	Selected     bool        `json:"selected"`
	SelectedRows value.Value `json:"selectedRows"`
	ChangeRows   value.Value `json:"changeRows"`
}

type SelectionKeys[K any] struct {
	SelectedRowKeys []K `json:"selectedRowKeys"`
}

type SelectionInfo struct {
	Type string `json:"type"`
}
type SelectionChange[K any] struct {
	SelectedRowKeys []K           `json:"selectedRowKeys"`
	SelectedRows    value.Value   `json:"selectedRows"`
	Info            SelectionInfo `json:"info"`
}
type Selection[K any] struct {
	Type          SelectionType
	CheckStrictly option.Value[bool]
	Align         string
	// Selections accepts bool, []SelectionAction, or []SelectionItem[K].
	Selections any
	// GetCheckboxProps is a pure expression returning native checkbox/radio props.
	GetCheckboxProps              expr.Expression
	TitleCheckboxProps            templ.Attributes
	OnSelect                      event.Binding[SelectionSelect]
	OnSelectAll, OnSelectMultiple event.Binding[SelectionRows]
	OnSelectInvert                event.Binding[SelectionKeys[K]]
	OnSelectNone                  event.Binding[struct{}]

	SelectedRowKeys, DefaultSelectedRowKeys option.Value[[]K]
	Bind                                    state.Binding[[]K]
	PreserveSelectedRowKeys                 bool
	Disabled                                expr.Expression
	HideSelectAll                           bool
	ColumnTitle                             content.Node
	// RenderColumnTitle receives the original header Checkbox, or an unset Node for radio.
	// It is exclusive with ColumnTitle and requires an explicit Renderer.
	RenderColumnTitle func(context.Context, content.Node) (content.Node, error)
	// ColumnWidth accepts a number of pixels or a CSS length string.
	ColumnWidth any
	// Fixed accepts bool or FixStart, FixEnd, FixLeft, or FixRight.
	Fixed    any
	OnChange event.Binding[SelectionChange[K]]
}

// RowSelection adds record-typed content and cell props to Selection without
// changing the existing Selection[K] declaration.
type RowSelection[T, K any] struct {
	Selection[K]
	// RenderCell receives the original Checkbox/Radio. Origin may be rendered once.
	// The index is the source renderIndex, including sibling indices in a tree.
	RenderCell func(context.Context, bool, T, int, content.Node) (content.Node, error)
	// OnCell receives the expanded flat-row index, as ordinary Column.OnCell does.
	OnCell func(context.Context, T, int) (CellProps, error)
}

type PaginationState struct {
	Current  float64 `json:"current"`
	PageSize float64 `json:"pageSize"`
	Total    float64 `json:"total"`
}
type SorterResult struct {
	ColumnKey string      `json:"columnKey"`
	Order     value.Value `json:"order"`
	Field     value.Value `json:"field"`
}
type ChangeExtra[T any] struct {
	CurrentDataSource value.Value `json:"currentDataSource"`
	Action            string      `json:"action"`
}

func (e ChangeExtra[T]) Rows() ([]T, error) {
	var rows []T
	err := e.CurrentDataSource.Decode(&rows)
	return rows, err
}

type Change[T any] struct {
	Pagination value.Value            `json:"pagination"`
	Filters    map[string]value.Value `json:"filters"`
	Sorter     value.Value            `json:"sorter"`
	Extra      ChangeExtra[T]         `json:"extra"`
}
type Role struct {
	SortOrder                      SortOrder
	Owner, RowKey, ColumnKey, Part string
	PhysicalOwner                  string
	RowIndex                       int
	CellIndex                      int
	Indent                         int
}
type roleKey struct{}

func ContentRole(ctx context.Context) Role { r, _ := ctx.Value(roleKey{}).(Role); return r }

type RendererConfig[T any] struct {
	Version string
}
type Props[T any] struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                      rendering.Mode
	ID, PrefixCls, Class, RootClass string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	DataSource                      []T
	Columns                         []Column[T]
	// Column supplies defaults recursively. Column keys and children stay local.
	Column *Column[T]
	// RowKey accepts a record field name or func(T) any returning a string or safe number.
	RowKey       any
	Pagination   any
	RowSelection any
	OnRow        func(context.Context, T, int) (RowProps, error)
	OnHeaderRow  func(context.Context, []Column[T], int) (RowProps, error)
	// RowClassName accepts a string or func(context.Context, T, int, int) (string, error).
	RowClassName any
	// Scroll replaces the Provider scroll object; X accepts number|string|bool and Y number|string.
	Scroll      *ScrollConfig
	Sticky      any
	TableLayout option.Value[Layout]
	Expandable  any
	Bordered    bool
	Size        config.Size
	ShowHeader  option.Value[bool]
	Loading     bool
	// LoadingConfig supplies Spin props for the table body.
	LoadingConfig  *spin.Props
	Virtual        bool
	EmptyText      content.Node
	Locale         map[string]string
	PopupContainer string
	RowHoverable   option.Value[bool]
	// SortDirections supplies the sorting cycle for columns that do not
	// declare their own directions. A non-nil empty slice disables cycling.
	SortDirections    []SortOrder
	ShowSorterTooltip any
	Components        Components
	Title, Footer     func(context.Context, []T) (content.Node, error)
	Summary           func(context.Context, []T) (Summary, error)
	Style             semantic.Style
	ClassNames        semantic.ClassNames
	Styles            semantic.Styles
	ResolveSemantic   semantic.Resolver
	OnChange          event.Binding[Change[T]]
	OnScroll          event.Binding[event.DOMEvent]
	renderer          *rendererState[T]
	filterError       error
}

// PaginationProps is the real Pagination primitive reused by Table.
type PaginationProps = pagination.Props
