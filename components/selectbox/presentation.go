package selectbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"reflect"
	"strings"
	"unicode/utf16"
)

// Responsive measures available width using the pinned rc-overflow algorithm.
type TagCount string

const Responsive TagCount = "responsive"

// ClearOptions is the native boolean/object alternative to AllowClear.
// An empty object enables clearing and inherits the provider's fields.
type ClearOptions = config.SelectClearOptions
type clearValue struct {
	enabled  bool
	icon     content.Node
	label    string
	tabIndex *int
}

func clearOptions(value any) (*ClearOptions, bool, error) {
	switch v := value.(type) {
	case nil:
		return nil, false, nil
	case bool:
		return nil, v, nil
	case ClearOptions:
		if v.Disabled.IsNull() || v.TabIndex.IsNull() {
			return nil, false, fmt.Errorf("selectbox: clear disabled and tabIndex cannot be null")
		}
		return &v, true, nil
	case *ClearOptions:
		if v == nil {
			return nil, false, nil
		}
		return clearOptions(*v)
	default:
		return nil, false, fmt.Errorf("selectbox: AllowClear requires bool or ClearOptions")
	}
}

// Select, Cascader and TreeSelect share the same BaseSelect button. Each
// component supplies its own defaults, including the two legacy icon props.
func normalizeClear(local, provider any, legacy, providerIcon content.Node, label string) (clearValue, error) {
	own, enabled, err := clearOptions(local)
	if err != nil {
		return clearValue{}, err
	}
	base, inherited, err := clearOptions(provider)
	if err != nil {
		return clearValue{}, err
	}
	if pointer, ok := local.(*ClearOptions); local == nil || ok && pointer == nil {
		enabled = inherited
	}
	out := clearValue{enabled: enabled, label: label, icon: providerIcon}
	disabled := false
	for _, cfg := range []*ClearOptions{base, own} {
		if cfg == nil {
			continue
		}
		if cfg.ClearIcon.IsSet() {
			out.icon = cfg.ClearIcon
		}
		if v, ok := cfg.TabIndex.Get(); ok {
			out.tabIndex = &v
		}
		disabled = cfg.Disabled.Or(disabled)
		out.label = cfg.Label.Or(out.label)
	}
	out.enabled = enabled && !disabled
	if legacy.IsSet() && (own == nil || !own.ClearIcon.IsSet()) {
		out.icon = legacy
	}
	if !out.icon.IsSet() {
		out.icon = content.View(icons.Builtin("close-circle", nil))
	}
	if !out.icon.Renderable() {
		out.icon = content.Text("×")
	}
	return out, out.icon.Validate()
}

func finiteNumber(value any) (json.RawMessage, error) {
	r := reflect.ValueOf(value)
	if !r.IsValid() {
		return nil, fmt.Errorf("selectbox: missing numeric value")
	}
	var n float64
	switch r.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(r.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(r.Uint())
	case reflect.Float32, reflect.Float64:
		n = r.Float()
	default:
		return nil, fmt.Errorf("selectbox: expected a number, got %T", value)
	}
	if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
		return nil, fmt.Errorf("selectbox: number must be finite and safe")
	}
	return json.Marshal(n)
}
func normalizePopupWidth(value any) (json.RawMessage, bool, error) {
	return configuration.SelectPopupWidth(value)
}
func normalizeTagCount(value any) (json.RawMessage, error) {
	if value == nil {
		return nil, nil
	}
	switch v := value.(type) {
	case TagCount:
		if v == Responsive {
			return json.RawMessage(`"responsive"`), nil
		}
	case string:
		if v == string(Responsive) {
			return json.RawMessage(`"responsive"`), nil
		}
	case option.Value[int]:
		if n, ok := v.Get(); ok {
			return finiteNumber(n)
		}
		return nil, nil
	case option.Value[float64]:
		if n, ok := v.Get(); ok {
			return finiteNumber(n)
		}
		return nil, nil
	}
	return finiteNumber(value)
}

type presentationSource struct {
	Key, ID string
	Body    templ.Component
}
type presentationValue struct {
	Slots       map[string]protocol.SelectSlot
	Bodies      map[string]templ.Component
	Sources     []presentationSource
	OwnsContent bool
}

func normalizePlaceholder(value any) (content.Node, error) {
	switch v := value.(type) {
	case nil:
		return content.Node{}, nil
	case string:
		return content.Text(v), nil
	case content.Node:
		return v, nil
	default:
		return content.Node{}, fmt.Errorf("selectbox: Placeholder requires nil, string or content.Node")
	}
}

// Only inspect start-tag attributes. Attribute values, comments and other tag
// forms cannot contribute an ID. This is a finite admission check for repeated
// prepared content, not an HTML tree parser or a replacement for browser checks.
func presentationHasID(body string) bool {
	space := func(c byte) bool { return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f' }
	alpha := func(c byte) bool { return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' }
	isID := func(name string) bool {
		return len(name) == 2 && (name[0] == 'i' || name[0] == 'I') && (name[1] == 'd' || name[1] == 'D')
	}
	skipTag := func(at int) int {
		var quote byte
		for at < len(body) {
			c := body[at]
			at++
			if quote != 0 {
				if c == quote {
					quote = 0
				}
			} else if c == '\'' || c == '"' {
				quote = c
			} else if c == '>' {
				break
			}
		}
		return at
	}
	for at := 0; at < len(body); {
		if body[at] != '<' {
			at++
			continue
		}
		if strings.HasPrefix(body[at:], "<!--") {
			at += 4
			if strings.HasPrefix(body[at:], ">") {
				at++
				continue
			}
			if strings.HasPrefix(body[at:], "->") {
				at += 2
				continue
			}
			end, size := strings.Index(body[at:], "-->"), 3
			if alternate := strings.Index(body[at:], "--!>"); alternate >= 0 && (end < 0 || alternate < end) {
				end, size = alternate, 4
			}
			if end < 0 {
				return false
			}
			at += end + size
			continue
		}
		if at+1 == len(body) {
			break
		}
		next := body[at+1]
		if next == '/' || next == '!' || next == '?' {
			at = skipTag(at + 2)
			continue
		}
		if !alpha(next) {
			at++
			continue
		}
		at += 2
		for at < len(body) && !space(body[at]) && body[at] != '/' && body[at] != '>' {
			at++
		}
		hasID, seenID := false, false
		for at < len(body) {
			for at < len(body) && space(body[at]) {
				at++
			}
			if at == len(body) {
				return false
			}
			if body[at] == '>' {
				at++
				if hasID {
					return true
				}
				break
			}
			if body[at] == '/' {
				at++
				continue
			}
			start := at
			// An unexpected leading '=' belongs to that attribute's name;
			// it must not turn a following literal "id" into a separate name.
			if body[at] == '=' {
				at++
			}
			for at < len(body) && !space(body[at]) && body[at] != '=' && body[at] != '/' && body[at] != '>' {
				at++
			}
			name := body[start:at]
			for at < len(body) && space(body[at]) {
				at++
			}
			nonempty := false
			if at < len(body) && body[at] == '=' {
				at++
				for at < len(body) && space(body[at]) {
					at++
				}
				if at < len(body) && (body[at] == '\'' || body[at] == '"') {
					quote := body[at]
					at++
					start = at
					for at < len(body) && body[at] != quote {
						at++
					}
					nonempty = at > start
					if at < len(body) {
						at++
					}
				} else {
					start = at
					for at < len(body) && !space(body[at]) && body[at] != '>' {
						at++
					}
					nonempty = at > start
				}
			}
			// HTML keeps the first duplicate attribute, even when its value
			// is empty. A later ID spelling cannot replace that empty value.
			if !seenID && isID(name) {
				seenID, hasID = true, nonempty
			}
		}
	}
	return false
}

func preparePresentation(ctx context.Context, scope *render.Scope, owner string, nodes map[string]content.Node, active map[string]int, extraSlots []string) (presentationValue, error) {
	result := presentationValue{Slots: map[string]protocol.SelectSlot{}, Bodies: map[string]templ.Component{}}
	// A stable order also keeps automatic child IDs deterministic.
	keys := []string{"prefix", "suffix", "loading", "search", "clear", "remove", "selected", "empty", "rest", "down", "placeholder"}
	for _, key := range append(keys, extraSlots...) {
		node := nodes[key]
		if err := node.Validate(); err != nil {
			return result, err
		}
		kind := node.Kind()
		if kind == "" {
			kind = "undefined"
		}
		wire := protocol.SelectSlot{Kind: kind}
		switch node.Kind() {
		case "text":
			v := node.TextValue()
			wire.Text = &v
		case "number":
			v := node.NumberValue()
			wire.Number = &v
		case "bool":
			v := node.BoolValue()
			wire.Boolean = &v
		case "view", "ref", "builtin":
			wire.Kind = "element"
			id := owner + "-slot-" + key
			wire.Content = &id
		}
		var body bytes.Buffer
		restore := func() {}
		if active[key] == 0 {
			restore = scope.DeferStyles()
		}
		err := contents.Render(node, nil).Render(ctx, &body)
		restore()
		if err != nil {
			return result, err
		}
		if active[key] > 1 && presentationHasID(body.String()) {
			return result, fmt.Errorf("selectbox: repeated active %s content contains an ID; use ID-free content", key)
		}
		view := templ.Raw(body.String())
		result.Bodies[key] = view
		result.Slots[key] = wire
		if wire.Kind == "element" {
			result.Sources = append(result.Sources, presentationSource{Key: key, ID: *wire.Content, Body: view})
			if strings.Contains(strings.ToLower(body.String()), "data-antgo-component") {
				result.OwnsContent = true
			}
		}
	}
	return result, nil
}
func defaultPresentation(ctx context.Context, prefix, suffix, loading, search, remove, selected, notFound, rest content.Node, multiple bool) (map[string]content.Node, error) {
	if !loading.IsSet() {
		loading = content.View(icons.Icon("loading", templ.Attributes{"aria-hidden": "true"}, icons.Loading(nil)))
	}
	if !search.IsSet() {
		search = content.View(icons.Builtin("search", templ.Attributes{"aria-hidden": "true"}))
	}
	if !remove.IsSet() {
		remove = content.View(icons.Builtin("close", nil))
	}
	if remove.Kind() == "null" {
		remove = content.Text("×")
	}
	if !selected.IsSet() {
		selected = content.Null()
		if multiple {
			selected = content.View(icons.Builtin("check", nil))
		}
	}
	notFound, err := configuration.EmptyContent(ctx, "Select", notFound)
	if err != nil {
		return nil, err
	}
	if !notFound.IsSet() {
		emptyPrefix, err := config.Prefix(ctx, "empty", "")
		if err != nil {
			return nil, err
		}
		notFound = content.View(empty.New(empty.Props{Image: empty.PresentedImageSimple(), Class: emptyPrefix + "-small"}))
	}
	if rest.IsNullish() {
		rest = content.Node{}
	}
	return map[string]content.Node{"prefix": prefix, "suffix": suffix, "loading": loading, "search": search, "remove": remove, "selected": selected, "empty": notFound, "rest": rest}, nil
}

func (v view) slotAttributes(key string) templ.Attributes {
	if key == v.SuffixKey && !v.SuffixContent {
		return nil
	}
	if id := v.Presentation.Slots[key].Content; id != nil {
		return templ.Attributes{"data-antgo-select-custom-selection": *id}
	}
	return nil
}
func (v view) initialOverflow(kind string) templ.Attributes {
	if v.ResponsiveRest {
		return templ.Attributes{"data-antgo-select-overflow-initial": kind}
	}
	return nil
}
func selectionAttributes(id string) templ.Attributes {
	if id != "" {
		return templ.Attributes{"data-antgo-select-custom-selection": id}
	}
	return nil
}
func (v view) contentAttributes() templ.Attributes {
	if !v.Multiple && len(v.Selection) > 0 && !v.Selection[0].Styled {
		return titleAttributes(v.Selection[0].Title, v.Selection[0].TitleSet)
	}
	return nil
}
func titleAttributes(title string, present bool) templ.Attributes {
	if present {
		return templ.Attributes{"title": title}
	}
	return nil
}
func slotTitle(node content.Node) string {
	switch node.Kind() {
	case "text":
		return node.TextValue()
	case "number":
		return themeengine.NumberString(node.NumberValue())
	}
	return ""
}
func sliceEnd(length int, n float64) int {
	n = math.Trunc(n)
	if n < 0 {
		n = math.Max(float64(length)+n, 0)
	} else {
		n = math.Min(n, float64(length))
	}
	return int(n)
}
func initialTags(selection []selectedLabel, multiple bool, count json.RawMessage, maxText option.Value[float64]) ([]selectedLabel, bool, bool, int) {
	if !multiple {
		return selection, false, false, 0
	}
	shown := append([]selectedLabel{}, selection...)
	showRest, responsive, omitted := false, false, 0
	if string(count) == `"responsive"` {
		responsive = true
		showRest = len(selection) > 0
		shown = shown[:0]
		omitted = max(len(selection)-1, 0)
	} else if len(count) > 0 {
		var n float64
		_ = json.Unmarshal(count, &n) // normalizeTagCount has already validated this descriptor.
		shown = shown[:sliceEnd(len(shown), n)]
		showRest = float64(len(selection)) > n
		omitted = len(selection) - len(shown)
	}
	if n, ok := maxText.Get(); ok {
		for i := range shown {
			if !shown[i].Truncatable {
				continue
			}
			units := utf16.Encode([]rune(shown[i].Text))
			if float64(len(units)) > n {
				// JS slices UTF-16, including a possible lone surrogate. Go/HTML
				// emit Unicode scalar values, so that boundary is encoded as U+FFFD.
				shown[i].Text = string(utf16.Decode(units[:sliceEnd(len(units), n)])) + "..."
			}
		}
	}
	return shown, showRest, responsive, omitted
}
