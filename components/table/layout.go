package table

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"sort"
	"strings"
)

type nativeIcon struct {
	ClassNames   []string
	AriaLabel    string
	AriaExpanded bool
}
type nativeFlatRow struct {
	nativeRow
	Indent, Index, RenderIndex                             int
	Expanded, Expandable, HasNestChildren, ExpandedMounted bool
	ExpandIconColumnIndex                                  int
	PaddingLeft                                            string
	Icon                                                   *nativeIcon
}
type nativeColPlan struct {
	Index            int
	Style, ClassName string
}
type nativeCellLayout struct {
	Style   string
	Classes map[string]bool
}
type nativeLayout struct {
	FixHeader, IsSticky, HorizonScroll, FixColumn, MeasureColumnWidth                    bool
	TableLayout, ScrollXStyle, ScrollYStyle, ScrollTableStyle, ExpandedStyle, EmptyStyle string
	HeaderHolderClass, HeaderHolderStyle, SectionStyle                                   string
	Classes                                                                              map[string]bool
	BodyColGroup, HeaderColGroup                                                         []nativeColPlan
	HeaderRows                                                                           [][]nativeHeader
	BodyFixed                                                                            []nativeCellLayout
	HeaderFixed                                                                          [][]nativeCellLayout
	HeaderScrollbar, HeaderUseBodyColGroup                                               bool
}

func layoutClasses(classes map[string]bool) string {
	keys := []string{}
	for name, yes := range classes {
		if yes {
			keys = append(keys, name)
		}
	}
	sort.Strings(keys)
	return strings.Join(keys, " ")
}
func geometryCSS(id string, l nativeLayout) string {
	root := "[id=\"" + semanticstyles.Quote(id) + "\"]"
	owner := "[data-antgo-table-geometry-owner=\"" + semanticstyles.Quote(id) + "\"]"
	var css strings.Builder
	rule := func(selector, declarations string) {
		if declarations != "" {
			css.WriteString(root + " " + selector + "{" + declarations + "}")
		}
	}
	rule("[data-antgo-table-scroll-body]"+owner, l.ScrollXStyle+l.ScrollYStyle)
	rule("[data-antgo-table-content]"+owner, l.ScrollXStyle+l.ScrollYStyle)
	rule("[data-antgo-table-body-table]"+owner, l.ScrollTableStyle+"table-layout:"+l.TableLayout+";")
	rule("[data-antgo-table-header-holder]"+owner, l.HeaderHolderStyle)
	rule("[data-antgo-table-section]"+owner, l.SectionStyle)
	rule("[data-antgo-table-header-table]"+owner, l.ScrollTableStyle+"min-width:100%;table-layout:"+l.TableLayout+";")
	for _, col := range l.BodyColGroup {
		rule(fmt.Sprintf("[data-antgo-table-body-col=\"%d\"]%s", col.Index, owner), col.Style)
	}
	for _, col := range l.HeaderColGroup {
		rule(fmt.Sprintf("[data-antgo-table-header-col=\"%d\"]%s", col.Index, owner), col.Style)
	}

	rule("[data-antgo-table-expanded-open=\"false\"]", "display:none;")
	rule("[data-antgo-table-expanded-fixed]"+owner, l.ExpandedStyle)
	rule("[data-antgo-table-empty-fixed]"+owner, l.EmptyStyle)
	if l.MeasureColumnWidth {
		measureScope := strings.Repeat(root, 8) + " "
		css.WriteString(measureScope + "[data-antgo-table-measure]" + owner + "{height:0;visibility:hidden;}")
		css.WriteString(measureScope + "[data-antgo-table-measure-cell]" + owner + "{padding-top:0;padding-bottom:0;border-top:0;border-bottom:0;height:0;}")
		css.WriteString(measureScope + "[data-antgo-table-measure-inner]" + owner + "{height:0;overflow:hidden;font-weight:bold;}")
	}
	return css.String()
}

func summaryGeometryCSS(id string, s nativeSummary) string {
	root := "[id=\"" + semanticstyles.Quote(id) + "\"] "
	owner := "[data-antgo-table-geometry-owner=\"" + semanticstyles.Quote(id) + "\"]"
	var css strings.Builder
	rule := func(selector, style string) {
		if style != "" {
			css.WriteString(root + selector + owner + "{" + style + "}")
		}
	}
	rule("[data-antgo-table-summary-holder]", s.HolderStyle)
	rule("[data-antgo-table-summary-table]", s.TableStyle)
	for _, col := range s.ColGroup {
		rule(fmt.Sprintf("[data-antgo-table-summary-col=\"%d\"]", col.Index), col.Style)
	}
	for rowIndex, row := range s.Rows {
		for cellIndex, cell := range row.Cells {
			if cell.Visible {
				rule(fmt.Sprintf("[data-antgo-table-summary-position=\"%d-%d\"]", rowIndex, cellIndex), cell.Style)
			}
		}
	}
	return css.String()
}
