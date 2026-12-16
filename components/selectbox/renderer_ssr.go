package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

type rendererInitial struct {
	Selection                []selectedLabel
	ShowRest, ResponsiveRest bool
	Omitted                  int
	Banks, Rest              templ.Component
	RestLabel                content.Node
}

func (s *rendererState) initialSlot(item selectedLabel, index int, disabled bool) rendererSlot {
	return rendererSlot{Key: "selection:" + strconv.Itoa(index), Kind: "label", Index: pointer(index), Path: append([]int(nil), item.SourcePath...), Value: item.ValueComputed, Label: item.LabelComputed, Disabled: item.Disabled, Closable: !disabled && !item.Disabled, Omitted: []rendererSlot{}}
}

func renderRendererNode(ctx context.Context, node content.Node) (templ.Component, error) {
	var body bytes.Buffer
	if err := contents.Render(node, nil).Render(rendererContext(ctx), &body); err != nil {
		return nil, err
	}
	return templ.Raw(body.String()), nil
}

func setRendererLabel(item *selectedLabel, label content.Node) {
	item.Text = ""
	item.Content = nil
	item.Truncatable = label.Kind() == "text" || label.Kind() == "number"
	if text, ok := rendererTextValue(label); ok {
		item.Truncatable = true
		item.Text = text
		item.HasValue = rendererHasText(text)
		return
	}
	switch label.Kind() {
	case "text", "number":
		item.Text = slotTitle(label)
		item.HasValue = rendererHasText(item.Text)
	case "", "null":
		item.HasValue = false
	case "bool":
		item.HasValue = true
	default:
		item.HasValue = true
		if array, ok := label.Component().(*rendererArray); ok {
			item.Text = rendererArrayText(array.value, false)
			item.HasValue = rendererHasText(rendererArrayText(array.value, true))
		}
	}
}

func rendererHasText(text string) bool {
	return strings.Trim(text, "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff") != ""
}

func (s *rendererState) prepareInitial(ctx context.Context, selected []selectedLabel, multiple bool, tagCount json.RawMessage, disabled bool, search string, rootTitle *string) (rendererInitial, error) {
	ctx = render.WithRegion(rendererContext(ctx), s.banks["selection"])
	ctx = context.WithValue(ctx, rendererOwnerKey{}, s.ref.RootID())
	items := append([]selectedLabel{}, selected...)
	infos := make([]LabelRenderInfo, len(items))
	labels := make([]content.Node, len(items))
	inputs := make([]rendererSlot, len(items))
	for i, item := range items {
		inputs[i] = s.initialSlot(item, i, disabled)
		info, err := s.labelInfo(inputs[i])
		if err != nil {
			return rendererInitial{}, err
		}
		labels[i], err = s.renderLabel(ctx, info)
		if err != nil {
			return rendererInitial{}, err
		}
		if err = labels[i].Validate(); err != nil {
			return rendererInitial{}, err
		}
		infos[i] = info
		if s.config.Label != nil {
			setRendererLabel(&items[i], labels[i])
			s.setInitialTitle(&items[i], info, labels[i], !multiple, rootTitle)
		}
	}
	shown, showRest, responsive, omitted := initialTags(items, multiple, tagCount, s.maxText)
	selectionSlots := make([]rendererSlot, 0, len(shown)+1)
	displays := map[string]content.Node{}
	for i := range shown {
		if s.config.Label == nil && s.config.Tag == nil && shown[i].ContentID == "" {
			continue
		}
		slot := inputs[i]
		label := labels[i]
		displays[slot.Key] = label
		displayed := s.renderLabelValue(label)
		if multiple {
			displayed = s.truncate(label)
		}
		label = displayed.Content()
		if s.config.Tag != nil && multiple {
			slot.Kind = "tag"
			var err error
			label, err = s.config.Tag(ctx, TagRenderInfo{LabelRenderInfo: infos[i], Index: option.Some(i), Label: displayed, OnClose: s.ref.remove(slot.Value)})
			if err != nil {
				return rendererInitial{}, err
			}
		}
		body, err := renderRendererNode(ctx, label)
		if err != nil {
			return rendererInitial{}, err
		}
		shown[i].RenderKey = slot.Key
		if slot.Kind == "tag" {
			shown[i].TagContent = body
		} else {
			shown[i].Content = body
		}
		selectionSlots = append(selectionSlots, slot)
	}
	var rest templ.Component
	var restLabel content.Node
	if showRest && len(items) > 0 && (s.config.Tag != nil || s.config.MaxTagPlaceholder != nil) {
		slot := rendererSlot{Key: "rest", Kind: "rest", IsMaxTag: true, Omitted: []rendererSlot{}}
		omittedInfos := make([]LabelRenderInfo, 0, omitted)
		for i := len(items) - omitted; i < len(items); i++ {
			input := inputs[i]
			input.Closable = false
			slot.Omitted = append(slot.Omitted, input)
			info := infos[i]
			info.Closable = false
			info.DefaultLabel = labels[i]
			omittedInfos = append(omittedInfos, info)
		}
		label := s.rest
		if label.IsNullish() {
			label = content.Text("+ " + strconv.Itoa(omitted) + " ...")
		}
		var err error
		slot.Label, err = s.restInput(label)
		if err != nil {
			return rendererInitial{}, err
		}
		if s.config.MaxTagPlaceholder != nil {
			label, err = s.config.MaxTagPlaceholder(ctx, RestRenderInfo{Omitted: omittedInfos, DefaultLabel: label, IsMaxTag: true})
			if err != nil {
				return rendererInitial{}, err
			}
		}
		restLabel = label
		displays[slot.Key] = label
		if s.config.Tag != nil {
			label, err = s.config.Tag(ctx, TagRenderInfo{Label: s.renderLabelValue(label), IsMaxTag: true})
			if err != nil {
				return rendererInitial{}, err
			}
		}
		rest, err = renderRendererNode(ctx, label)
		if err != nil {
			return rendererInitial{}, err
		}
		selectionSlots = append(selectionSlots, slot)
	}
	requests := map[string]rendererRequest{}
	for _, role := range []string{"window", "selection", "popup"} {
		requests[role] = rendererRequest{Version: s.config.Version, Role: role, Search: search, Slots: []rendererSlot{}}
	}
	request := requests["selection"]
	request.Slots = selectionSlots
	requests["selection"] = request
	banks := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = rendererContext(ctx)
		if _, err := io.WriteString(w, `<div hidden data-antgo-select-render-banks>`); err != nil {
			return err
		}
		for _, role := range []string{"window", "selection", "popup"} {
			if err := render.Region(s.banks[role], s.frame(requests[role], true, displays)).Render(ctx, w); err != nil {
				return err
			}
		}
		_, err := io.WriteString(w, `</div>`)
		return err
	})
	return rendererInitial{Selection: shown, ShowRest: showRest, ResponsiveRest: responsive, Omitted: omitted, Banks: banks, Rest: rest, RestLabel: restLabel}, nil
}

func rendererTitle(n content.Node) (string, bool) {
	if text, ok := rendererTextValue(n); ok {
		return text, true
	}
	return slotTitle(n), n.Kind() == "text" || n.Kind() == "number"
}

func (s *rendererState) setInitialTitle(item *selectedLabel, info LabelRenderInfo, label content.Node, single bool, rootTitle *string) {
	text, present := rendererTitle(label)
	if info.Title.Kind() == "string" || info.Title.Kind() == "number" {
		title, err := rendererNode(info.Title)
		if err == nil {
			text, present = rendererTitle(title)
		}
	}
	if single {
		if source, exists, err := s.source(rendererSlot{Value: item.ValueComputed, Path: item.SourcePath}, false); err == nil && exists {
			for _, field := range []string{"title", "label"} {
				v, err := rendererJSONValue(source.record[field])
				if err != nil || v.Kind() != "string" && v.Kind() != "number" {
					continue
				}
				n, err := rendererNode(v)
				if err == nil {
					if candidate, ok := rendererTitle(n); ok && candidate != "" {
						text, present = candidate, true
					}
				}
				break
			}
		}
		if rootTitle != nil {
			text, present = *rootTitle, true
		}
	}
	item.Title, item.TitleSet = text, present
}
