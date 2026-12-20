package cascader

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/selectfamily"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"strconv"
	"strings"
)

func element(tag string, attrs templ.Attributes, body templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, e := io.WriteString(w, "<"+tag); e != nil {
			return e
		}
		if e := templ.RenderAttributes(ctx, w, attrs); e != nil {
			return e
		}
		if _, e := io.WriteString(w, ">"); e != nil {
			return e
		}
		if body != nil {
			if e := body.Render(ctx, w); e != nil {
				return e
			}
		}
		_, e := io.WriteString(w, "</"+tag+">")
		return e
	})
}
func group(nodes ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		for _, node := range nodes {
			if node != nil {
				if e := node.Render(ctx, w); e != nil {
					return e
				}
			}
		}
		return nil
	})
}
func text(s string) templ.Component { return templ.Raw(html.EscapeString(s)) }
func scalar(raw json.RawMessage) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if len(raw) == 0 {
			return nil
		}
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.UseNumber()
		var v any
		if e := decoder.Decode(&v); e != nil {
			return e
		}
		return group(jsonNode(v)).Render(ctx, w)
	})
}
func jsonNode(v any) templ.Component { return nativeNode(v, nil) }
func nativeNode(v any, resolve func(map[string]any) templ.Component) templ.Component {
	switch v := v.(type) {
	case nil, bool:
		return nil
	case string:
		return text(v)
	case json.Number:
		return text(string(v))
	case float64:
		return text(strconv.FormatFloat(v, 'f', -1, 64))
	case []any:
		children := []templ.Component{}
		for _, x := range v {
			children = append(children, nativeNode(x, resolve))
		}
		return group(children...)
	case map[string]any:
		if resolve != nil {
			if node := resolve(v); node != nil {
				return node
			}
		}
		if v["__cascaderNode"] == true {
			tag, ok := v["type"].(string)
			if !ok {
				return errorComponent("cascader: invalid source node")
			}
			props, ok := v["props"].(map[string]any)
			if !ok {
				return errorComponent("cascader: invalid source props")
			}
			if tag == "fragment" {
				return nativeNode(props["children"], resolve)
			}
			if tag != "span" {
				return errorComponent("cascader: unsupported source element " + tag)
			}
			attrs := templ.Attributes{}
			if class, ok := props["className"].(string); ok {
				attrs["class"] = class
			}
			return element(tag, attrs, nativeNode(props["children"], resolve))
		}
	}
	return errorComponent("cascader: object labels require explicit Go content")
}

func errorComponent(message string) templ.Component {
	return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("%s", message) })
}
func source(v view, part, key string) templ.Component {
	body, ok := v.ByKey[part+":"+key]
	if !ok {
		return nil
	}
	return templ.Raw(body.HTML)
}
func sourcesTemplate(v view) templ.Component {
	nodes := []templ.Component{}
	for _, s := range v.Sources {
		nodes = append(nodes, element("template", templ.Attributes{"data-antgo-cascader-source": s.Name, "data-antgo-content-owner": s.Name}, templ.Raw(s.HTML)))
	}
	return group(nodes...)
}
func controllerTemplate(v view) templ.Component {
	return element("template", templ.Attributes{"id": v.ID, "data-antgo-component": "cascader", "data-antgo-render-mode": v.Mode, "data-antgo-prefix": v.Prefix, "data-antgo-theme": v.Theme, "data-antgo-state-key": v.StateKey, "data-antgo-props": v.Config, "data-antgo-token-consumer": "Cascader", "data-antgo-css-var": v.CSSVar, "data-antgo-cascader-rendered": strconv.FormatBool(v.Rendered)}, sourcesTemplate(v))
}
func panelTemplate(v view) templ.Component {
	attrs := templ.Attributes{"id": v.ID, "class": v.Classes, "data-antgo-component": "cascader", "data-antgo-render-mode": v.Mode, "data-antgo-prefix": v.Prefix, "data-antgo-theme": v.Theme, "data-antgo-css-var": v.CSSVar, "data-antgo-state-key": v.StateKey, "data-antgo-props": v.Config, "data-antgo-token-consumer": "Cascader", "data-antgo-cascader-style": "", "data-antgo-reset": "false", "data-antgo-semantic-owner": v.ID, "data-antgo-semantic-state": v.Semantic.Key}
	for k, x := range v.FieldRoot {
		attrs[k] = x
	}
	for k, x := range v.Attrs {
		attrs[k] = x
	}
	body := menus(v)
	if v.Initial.Presentation.Empty {
		body = source(v, "empty", "")
	}
	return element("div", attrs, group(body, sourcesTemplate(v)))
}
func menus(v view) templ.Component {
	columns := []templ.Component{}
	for column, col := range v.Initial.Presentation.Columns {
		rows := []templ.Component{}
		for index, row := range col.Rows {
			itemClass, states, _ := strings.Cut(row.ClassName, " ")
			attrs := templ.Attributes{"class": templ.Classes(itemClass, v.Semantic.ClassNames["popup.listItem"], states).String(), "role": "menuitemcheckbox", "aria-checked": strconv.FormatBool(row.Checked), "data-path-key": row.PathKey, "data-antgo-cascader-row": strconv.Itoa(index), "data-antgo-cascader-column": strconv.Itoa(column), "data-antgo-semantic-part": "popup.listItem", "data-antgo-semantic-part-owner": v.ID, "data-antgo-semantic-state": v.Semantic.Key}
			for k, x := range row.Aria {
				if strings.HasPrefix(k, "aria-") || strings.HasPrefix(k, "data-") && !strings.HasPrefix(k, "data-antgo-") {
					if x != nil {
						attrs[k] = fmt.Sprint(x)
					}
				}
			}
			if row.Title != nil {
				attrs["title"] = *row.Title
			}
			parts := []templ.Component{}
			if v.Multiple && !v.Initial.Presentation.Empty {
				classes := []string{v.Prefix + "-checkbox"}
				if row.Checked {
					classes = append(classes, v.Prefix+"-checkbox-checked")
				} else if row.HalfChecked {
					classes = append(classes, v.Prefix+"-checkbox-indeterminate")
				}
				off := row.Disabled
				if b, ok := row.DisableCheckbox.(bool); ok {
					off = off || b
				}
				if off {
					classes = append(classes, v.Prefix+"-checkbox-disabled")
				}
				parts = append(parts, element("span", templ.Attributes{"class": strings.Join(classes, " "), "data-antgo-cascader-checkbox": ""}, element("span", templ.Attributes{"class": v.Prefix + "-checkbox-inner"}, nil)))
			}
			searchKey, _ := json.Marshal([]string{row.PathKey, v.Initial.SearchValue})
			entry, found := v.ByKey["search:"+string(searchKey)]
			if !found {
				entry, found = v.ByKey["option:"+row.PathKey]
			}
			var original map[string]json.RawMessage
			if len(row.Option) > 0 {
				if e := json.Unmarshal(row.Option, &original); e != nil {
					return errorComponent(e.Error())
				}
			}
			if _, search := original["__rc_cascader_search_mark__"]; !search && !found {
				entry, found = v.ByKey["label:"+row.PathKey]
			}
			if v.Initial.Presentation.Empty {
				entry, found = v.ByKey["empty:"]
			}
			contentAttrs := templ.Attributes{"class": v.Prefix + "-menu-item-content", "data-antgo-cascader-content": ""}
			var content templ.Component
			if found {
				contentAttrs["data-antgo-cascader-live-source"] = entry.Name
				content = templ.Raw(entry.HTML)
			} else {
				content = sourceProjectedNode(row.Content, v, row.PathKey)
			}
			parts = append(parts, element("div", contentAttrs, content))
			if row.Loading && v.Loading.Truthy() {
				parts = append(parts, element("div", templ.Attributes{"class": v.Prefix + "-menu-item-loading-icon"}, source(v, "loading", "")))
			} else if !row.Loading && !row.Leaf && v.Expand.Truthy() {
				parts = append(parts, element("div", templ.Attributes{"class": v.Prefix + "-menu-item-expand-icon"}, source(v, "expand", "")))
			}
			rows = append(rows, element("li", attrs, group(parts...)))
		}
		columns = append(columns, element("ul", templ.Attributes{"class": strings.TrimSpace(col.ClassName + " " + v.Semantic.ClassNames["popup.list"]), "role": "menu", "data-antgo-semantic-part": "popup.list", "data-antgo-semantic-part-owner": v.ID, "data-antgo-semantic-state": v.Semantic.Key}, group(rows...)))
	}
	return element("div", templ.Attributes{"class": v.Initial.Presentation.MenusClassName, "data-antgo-cascader-menus": v.ID}, group(columns...))
}
func defaultDisplay(owner string, route []int, multiple bool, labels map[string]content.Node, options []json.RawMessage, fields protocol.CascaderFieldNames) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		current := options
		nodes := []templ.Component{}
		start := 0
		if multiple {
			start = len(route) - 1
		}
		for i, index := range route {
			if index < 0 || index >= len(current) {
				return fmt.Errorf("cascader: invalid display source path")
			}
			record := map[string]json.RawMessage{}
			if e := json.Unmarshal(current[index], &record); e != nil {
				return e
			}
			if i >= start {
				if i > start {
					nodes = append(nodes, text(" / "))
				}
				if node, ok := labels[routeKey(route[:i+1])]; ok && !node.IsNullish() {
					nodes = append(nodes, contents.Render(node, nil))
				} else {
					raw := record[fields.Label]
					if len(raw) == 0 || string(raw) == "null" {
						raw = record[fields.Value]
					}
					nodes = append(nodes, scalar(raw))
				}
			}
			if raw, ok := record[fields.Children]; ok {
				var children []json.RawMessage
				if e := json.Unmarshal(raw, &children); e != nil {
					return e
				}
				current = children
			} else {
				current = nil
			}
		}
		return group(nodes...).Render(ctx, w)
	})
}
func displayComponent(ctx context.Context, v view, raw json.RawMessage, index int) (selectfamily.DisplayContent, error) {
	var item value.Value
	if e := json.Unmarshal(raw, &item); e != nil {
		return selectfamily.DisplayContent{}, e
	}
	key, present, e := item.Lookup("value")
	if e != nil || !present {
		return selectfamily.DisplayContent{}, fmt.Errorf("cascader: display item missing value")
	}
	var k string
	if e = key.Decode(&k); e != nil {
		return selectfamily.DisplayContent{}, e
	}
	for i := len(v.Sources) - 1; i >= 0; i-- {
		s := v.Sources[i]
		if (s.Part == "display" || s.Part == "tag") && s.Key == k {
			return selectfamily.DisplayContent{ID: s.Name, Body: templ.Raw(s.HTML), Tag: s.Part == "tag"}, nil
		}
	}
	return selectfamily.DisplayContent{}, nil
}

func computedNode(v value.Value, labels map[string]content.Node) content.Node {
	raw, e := v.JSON()
	if e != nil {
		return content.View(errorComponent(e.Error()))
	}
	return content.View(projectedNode(raw, labels))
}
func dataComponent(raw json.RawMessage, resolve func(map[string]any) templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if len(raw) == 0 {
			return nil
		}
		var data any
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.UseNumber()
		if e := decoder.Decode(&data); e != nil {
			return e
		}
		return group(nativeNode(data, resolve)).Render(ctx, w)
	})
}
func projectedNode(raw json.RawMessage, labels map[string]content.Node) templ.Component {
	return dataComponent(raw, func(node map[string]any) templ.Component {
		source, ok := node["content"].(string)
		if !ok || !strings.HasPrefix(source, "label:") {
			return nil
		}
		label, exists := labels[strings.TrimPrefix(source, "label:")]
		if !exists {
			return errorComponent("cascader: unregistered Go label source")
		}
		return contents.Render(label, nil)
	})
}
func sourceProjectedNode(raw json.RawMessage, v view, pathKey string) templ.Component {
	return dataComponent(raw, func(node map[string]any) templ.Component {
		name, ok := node["content"].(string)
		if !ok || !strings.HasPrefix(name, "label:") {
			return nil
		}
		body, ok := v.ByKey["searchLabel:"+pathKey+":"+strings.TrimPrefix(name, "label:")]
		if !ok {
			return errorComponent("cascader: missing physical search-label source")
		}
		return templ.Raw(body.HTML)
	})
}

type popupOrigin struct {
	component templ.Component
	used      bool
}

func (p *popupOrigin) source() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if p.used {
			return fmt.Errorf("cascader: PopupRender Origin may only render once")
		}
		p.used = true
		return p.component.Render(ctx, w)
	})
}
