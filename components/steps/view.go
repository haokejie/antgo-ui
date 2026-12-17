package steps

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"maps"
	"strconv"
)

type itemView struct {
	Item                                Item
	Source, EllipsisSlot                int
	Index                               float64
	PreviousIndex, NextIndex            float64
	Active, Last, CustomIcon, Clickable bool
	Status, NextStatus                  string
	Icon                                content.Node
	SubTitle                            *string
}

type view struct {
	ID, Prefix, RootPrefix, Theme, CSSVar, Hash, StateKey, Config string
	BaseClass, CallerClass                                        string
	RootTag, ItemTag, Component                                   string
	Type, Orientation, TitlePlacement                             string
	Attrs                                                         templ.Attributes
	Items                                                         []itemView
	Display, Hidden                                               []int
	Semantics                                                     protocol.SemanticState
	SemanticStates                                                []protocol.SemanticState
	Percent                                                       *float64
	RailFollowPrevStatus                                          bool
}

func (v view) partClass(source int, part string) string {
	return v.Semantics.ClassNames[itemPart(source, part)]
}

func (v view) partAttrs(source int, part string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": itemPart(source, part), "data-antgo-semantic-part-owner": v.ID, "data-antgo-steps-baseclass": v.Prefix + "-item-" + part}
}

func (v view) rootAttrs() templ.Attributes {
	attrs := maps.Clone(v.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	attrs["id"] = v.ID
	attrs["class"] = templ.Classes(v.BaseClass, v.Semantics.ClassNames["root"], v.Hash, v.CSSVar).String()
	attrs["data-antgo-component"] = v.Component
	attrs["data-antgo-prefix"] = v.Prefix
	attrs["data-antgo-props"] = v.Config
	attrs["data-antgo-state-key"] = v.StateKey
	attrs["data-antgo-theme"] = v.Theme
	attrs["data-antgo-semantic-owner"] = v.ID
	attrs["data-antgo-semantic-state"] = v.Orientation
	attrs["data-antgo-steps-baseclass"] = v.BaseClass
	attrs["data-antgo-css-var"] = v.CSSVar
	attrs["data-antgo-css-var-user"] = templ.Classes(v.BaseClass, v.Semantics.ClassNames["root"]).String()
	attrs["data-antgo-css-var-caller"] = v.CallerClass
	attrs["data-antgo-reset"] = "false"
	if v.Component == "timeline" {
		attrs["data-antgo-steps-family"] = "timeline"
	}
	return attrs
}

func (v view) itemAttrs(slot int, forward templ.Attributes) templ.Attributes {
	i := v.Items[slot]
	attrs := maps.Clone(i.Item.Attrs)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	maps.Copy(attrs, forward)
	extra, _ := attrs["class"].(string)
	base := templ.Classes(v.Prefix+"-item", i.Item.Class).String()
	attrs["class"] = templ.Classes(base, v.Prefix+"-item-"+i.Status, templ.KV(v.Prefix+"-item-custom", i.Item.Icon.Renderable()), templ.KV(v.Prefix+"-item-active", i.Active), templ.KV(v.Prefix+"-item-disabled", i.Item.Disabled), templ.KV(v.Prefix+"-item-empty-header", i.Item.Title.IsNullish() && i.Item.SubTitle.IsNullish()), v.partClass(i.Source, "root"), extra).String()
	attrs["data-antgo-steps-baseclass"] = base
	attrs["data-antgo-steps-last"] = strconv.FormatBool(len(v.Display) > 0 && v.Display[len(v.Display)-1] == slot)
	attrs["data-antgo-steps-source-index"] = strconv.Itoa(max(i.Source, -1))
	if i.Source < 0 {
		attrs["data-antgo-steps-ellipsis-slot"] = strconv.Itoa(i.EllipsisSlot)
		attrs["data-antgo-steps-previous-index"] = themeengine.NumberString(i.PreviousIndex)
		attrs["data-antgo-steps-next-index"] = themeengine.NumberString(i.NextIndex)
	}
	attrs["data-antgo-steps-custom-icon"] = strconv.FormatBool(i.CustomIcon)
	if i.Clickable {
		attrs["role"] = "button"
		attrs["tabindex"] = "0"
	}
	attrs["data-antgo-semantic-part"] = itemPart(i.Source, "root")
	attrs["data-antgo-semantic-part-owner"] = v.ID
	return attrs
}

func (v view) renderItem(slot int, hidden bool) templ.Component {
	item := v.Items[slot]
	renderItem := func(attrs templ.Attributes, body templ.Component) templ.Component {
		return element.HTML(v.ItemTag)(v.itemAttrs(slot, attrs), body)
	}
	body := itemBody(v, slot)
	var result templ.Component = renderItem(nil, body)
	if v.Type == string(Inline) && itemContent(item.Item).Truthy() {
		result = tooltip.New(tooltip.Props{ID: fmt.Sprintf("%s-tooltip-%d", v.ID, slot), Title: itemContent(item.Item), DestroyOnHidden: option.Some(true), RenderTrigger: renderItem}, body)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if hidden {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			defer scope.DeferStyles()()
		}
		return result.Render(ctx, w)
	})
}

func template(v view) templ.Component {
	return element.HTML(v.RootTag)(v.rootAttrs(), bodyTemplate(v))
}

func (v view) number(slot int) string { return themeengine.NumberString(v.Items[slot].Index + 1) }

func (v view) railStatus(slot int) string {
	if v.RailFollowPrevStatus {
		return v.Items[slot].Status
	}
	return v.Items[slot].NextStatus
}

func privateVariable(prefix, name string) string { return "--" + prefix + "-cmp-steps-" + name }
