package image

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
	"strings"
)

var parts = []string{"root", "image", "cover", "placeholder.progress.root", "placeholder.progress.content", "placeholder.progress.rail", "placeholder.progress.indicator", "popup.root", "popup.mask", "popup.body", "popup.footer", "popup.actions", "popup.close"}
var normalParts = parts[:7]
var previewParts = []string{"root", "mask", "body", "footer", "actions", "close"}

func semantics(ctx context.Context, raw any, defaults *config.ImageConfig, classes semantic.ClassNames, styles semantic.Styles, resolver semantic.Resolver, preview Preview, group, progress bool, ordinary, wrapper semantic.Style, width, height string) ([]protocol.SemanticState, []protocol.SemanticState, error) {
	normal, popup := []protocol.SemanticState{}, []protocol.SemanticState{}
	for _, open := range []bool{false, true} {
		props := raw
		if p, ok := raw.(Props); ok {
			p = cloneProps(p)
			if preview.Bind.IsSet() {
				v, _ := p.Preview.(Preview)
				v.Open = option.Some(open)
				p.Preview = v
			}
			props = p
		}
		if p, ok := raw.(GroupProps); ok {
			p = cloneGroup(p)
			if preview.Bind.IsSet() {
				v, err := groupPreview(p.Preview)
				if err != nil {
					return nil, nil, err
				}
				v.Open = option.Some(open)
				p.Preview = v
			}
			props = p
		}
		inherited, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: props})
			if err != nil {
				return nil, nil, err
			}
			inherited = v
		}
		if resolver != nil {
			local = semantic.Clone(resolver(semantic.Info{Props: props}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: classes, Styles: styles}
		for _, slot := range []semantic.Slots{base, inherited, own, local} {
			if err := semanticstyles.ValidateSlots(slot, parts...); err != nil {
				return nil, nil, err
			}
		}
		merged := semanticstyles.MergeClasses(base.ClassNames, inherited.ClassNames, own.ClassNames, local.ClassNames)
		merged["cover"] = strings.TrimSpace(merged["cover"] + " " + preview.MaskClass)
		merged["popup.root"] = strings.TrimSpace(merged["popup.root"] + " " + preview.RootClass)
		n := protocol.SemanticState{Key: strconv.FormatBool(open), ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}
		q := protocol.SemanticState{Key: n.Key, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}
		imageDisplay := ""
		for _, part := range parts {
			layers := []semantic.Style{base.Styles[part], inherited.Styles[part]}
			if part == "root" && !group {
				if progress {
					layers = append(layers, defaults.Style)
				}
				layers = append(layers, wrapper)
			}
			if part == "image" && !group && !progress {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, own.Styles[part], local.Styles[part])
			if (part == "root" && progress) || (part == "image" && !group && !progress) {
				layers = append(layers, ordinary)
			}
			if part == "root" && progress {
				layers = append(layers, base.Styles["placeholder.progress.root"], inherited.Styles["placeholder.progress.root"], own.Styles["placeholder.progress.root"], local.Styles["placeholder.progress.root"])
			}
			initial := semantic.Style{}
			if part == "root" {
				if width != "" {
					initial["width"] = width
				}
				if height != "" {
					initial["height"] = height
				}
			}
			if part == "image" && height != "" {
				initial["height"] = height
			}
			if part == "cover" && imageDisplay == "none" {
				initial["display"] = "none"
			}
			layers = append([]semantic.Style{initial}, layers...)
			entry := semanticstyles.OrderedStyle(part, layers...)
			if part == "image" {
				imageDisplay = entry.Properties["display"]
			}
			if strings.HasPrefix(part, "popup.") {
				name := strings.TrimPrefix(part, "popup.")
				q.ClassNames[name] = merged[part]
				entry.Part = name
				q.Styles = append(q.Styles, entry)
			} else {
				n.ClassNames[part] = merged[part]
				if strings.HasPrefix(part, "placeholder.progress.") {
					delete(n.ClassNames, part)
				}
				n.Styles = append(n.Styles, entry)
			}
		}
		normal = append(normal, n)
		popup = append(popup, q)
	}
	return normal, popup, nil
}

// A declared Items collection bounds the Current values that Go resolvers can
// observe. Prepare their open and closed states once, without per-swipe queries.
func groupSemantics(ctx context.Context, p GroupProps, defaults *config.ImageConfig, q GroupPreview) ([]protocol.SemanticState, []protocol.SemanticState, error) {
	if !q.BindCurrent.IsSet() || p.ResolveSemantic == nil && !defaults.Resolve.IsSet() {
		return semantics(ctx, p, defaults, p.ClassNames, p.Styles, p.ResolveSemantic, q.Preview, true, false, nil, nil, "", "")
	}
	if len(p.Items) == 0 {
		return nil, nil, fmt.Errorf("image: Go semantic resolvers with changing group current require an explicit dynamic source: declare non-empty Items")
	}
	var normal []protocol.SemanticState
	popup := make([]protocol.SemanticState, 0, 2*len(p.Items))
	for i := range p.Items {
		q.Current = option.Some(float64(i))
		p.Preview = q
		base, states, err := semantics(ctx, p, defaults, p.ClassNames, p.Styles, p.ResolveSemantic, q.Preview, true, false, nil, nil, "", "")
		if err != nil {
			return nil, nil, err
		}
		if i == 0 {
			normal = base
		}
		for _, state := range states {
			state.Key += ":" + strconv.Itoa(i)
			popup = append(popup, state)
		}
	}
	return normal, popup, nil
}
