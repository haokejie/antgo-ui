package tabs

import (
	"bytes"
	"context"
	"fmt"
	"io"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
)

// PopupRenderInfo prepares the More overlay. Origin and RestTabs share the
// same live listbox. Include at most one of them, once, or replace it entirely.
type PopupRenderInfo struct {
	Owner  string
	Origin templ.Component
	// RestTabs prepares one label per item at SSR or Region render time. Only
	// overflowing items are mounted, in tab order, as the bar scrolls or resizes.
	// A managed label must use a distinct identity from the navigation label.
	RestTabs func(func(Item) content.Node) templ.Component
}

// OnClose wraps a trigger whose click dismisses this More popup without selecting a tab.
func (info PopupRenderInfo) OnClose(trigger templ.Component) templ.Component {
	return element.HTML("span")(templ.Attributes{"data-antgo-tabs-close": info.Owner}, trigger)
}

// Count renders the number of overflowing tabs before search filtering.
func (info PopupRenderInfo) Count() templ.Component {
	return element.HTML("span")(templ.Attributes{"data-antgo-tabs-count": info.Owner}, nil)
}

// Search wraps one text input that filters the displayed overflow labels.
func (info PopupRenderInfo) Search(input templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"data-antgo-tabs-search": info.Owner}, input)
}

// Empty displays child when no overflow label matches the search.
func (info PopupRenderInfo) Empty(child templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"data-antgo-tabs-empty": info.Owner, "hidden": true}, child)
}

func preparePopup(ctx context.Context, scope *render.Scope, owner, prefix string, more *More) (content.Node, func(Item) content.Node, error) {
	if more == nil {
		return content.Node{}, nil, nil
	}
	overlay := more.Overlay
	var label func(Item) content.Node
	if more.PopupRender != nil || more.PopupRenderWithInfo != nil {
		if overlay.IsSet() || (more.PopupRender != nil && more.PopupRenderWithInfo != nil) {
			return content.Node{}, nil, fmt.Errorf("tabs: Overlay, PopupRender and PopupRenderWithInfo are exclusive")
		}
		adopted := false
		menu := element.HTML("ul")(templ.Attributes{
			"id": owner + "-more-popup", "role": "listbox", "tabindex": "-1",
			"class":          prefix + "-dropdown-menu " + prefix + "-dropdown-menu-root " + prefix + "-dropdown-menu-vertical",
			"data-menu-list": "true", "aria-label": "expanded dropdown",
		}, nil)
		list := func(custom func(Item) content.Node) templ.Component {
			return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				if adopted {
					return fmt.Errorf("tabs: PopupRender may use the menu once")
				}
				adopted = true
				label = custom
				return menu.Render(ctx, w)
			})
		}
		if more.PopupRenderWithInfo != nil {
			overlay = more.PopupRenderWithInfo(PopupRenderInfo{Owner: owner, Origin: list(nil), RestTabs: list})
		} else {
			overlay = more.PopupRender(content.View(list(nil)))
		}
	} else if !overlay.IsSet() {
		return content.Node{}, nil, nil
	}
	var output bytes.Buffer
	restore := scope.DeferStyles()
	defer restore()
	if err := contents.Render(overlay, nil).Render(templ.ClearChildren(control.WithoutField(ctx)), &output); err != nil {
		return content.Node{}, nil, err
	}
	return content.View(templ.Raw(output.String())), label, nil
}
