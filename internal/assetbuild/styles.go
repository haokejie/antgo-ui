package assetbuild

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"

	"github.com/evanw/esbuild/pkg/api"
	"github.com/haokejie/antgo-ui/internal/assetmanifest"
)

var staticIDs = strings.Fields(`flex empty skeleton form upload app divider result button
checkbox switcher tag badge radio layout space card progress
spin avatar alert affix descriptions segmented steps timeline statistic
floatbutton qrcode borderbeam collapse anchor rate menu backtop dropdown
breadcrumb popconfirm splitter drawer pagination modal inputnumber slider tree
list masonry listy cascader treeselect typography image notification message
transfer mentions carousel tour calendar datepicker table colorpicker selectbox
tooltip`)
var prefixes = map[string]string{
	"backtop":     "ant-back-top",
	"button":      "ant-btn",
	"switcher":    "ant-switch",
	"floatbutton": "ant-float-btn",
	"borderbeam":  "ant-border-beam",
	"inputnumber": "ant-input-number",
	"colorpicker": "ant-color-picker",
	"treeselect":  "ant-tree-select",
	"calendar":    "ant-picker",
	"datepicker":  "ant-picker",
	"selectbox":   "ant-select",
}

func usesSharedLinks(id string) bool {
	switch id {
	case "form", "breadcrumb", "pagination", "modal", "inputnumber", "slider", "tree", "list", "masonry", "listy", "cascader", "treeselect", "typography", "upload", "image", "notification", "message", "transfer", "mentions", "carousel", "tour", "calendar", "datepicker", "table", "colorpicker":
		return true
	}
	return false
}

// Preserve comment-only CSS slots for the same load and rollback semantics as full styles.
var emptySheet = regexp.MustCompile(`^/\*[^*]*\*/\s*$`)

func (b *builder) style(id, name, css string) (string, error) {
	data := []byte(css)
	if !emptySheet.MatchString(css) {
		if strings.HasPrefix(css, "/* ") {
			css = "/*! " + css[3:]
		}
		var err error
		data, err = b.transform(name, []byte(css), api.LoaderCSS)
		if err != nil {
			return "", err
		}
	}
	file := id + "-" + digest(data)[:12] + ".css"
	b.files[file] = data
	return file, nil
}

func (b *builder) rule(name, key string) (string, error) {
	data, err := b.read("internal/schema/" + name + ".json")
	if err != nil {
		return "", err
	}
	var rules map[string]json.RawMessage
	if err := json.Unmarshal(data, &rules); err != nil {
		return "", err
	}
	var css string
	if err := json.Unmarshal(rules[key], &css); err != nil {
		return "", fmt.Errorf("%s.%s: %w", name, key, err)
	}
	return css, nil
}

func (b *builder) structural(id, name string) (string, error) {
	key := "component"
	if id == "tooltip" {
		key = "parts"
	}
	css, err := b.rule(name, key)
	if err != nil {
		return "", err
	}
	switch id {
	case "button":
		part, err := b.rule("compactstyles/rules", "button")
		if err != nil {
			return "", err
		}
		css += part
	case "layout", "badge":
		key, prefix := "sider", "ant-layout-sider"
		if id == "badge" {
			key, prefix = "ribbon", "ant-ribbon"
		}
		part, err := b.rule(name, key)
		if err != nil {
			return "", err
		}
		css += strings.NewReplacer("__PREFIX__", prefix, "__COMPONENT_PREFIX__", prefix).Replace(part)
	case "tooltip":
		popup, err := b.rule("popupstyles/rules", "parts")
		if err != nil {
			return "", err
		}
		css += strings.ReplaceAll(popup, "__DOMAIN__", "tooltip")
	}
	if usesSharedLinks(id) {
		links, err := b.rule("sharedlinkstyles/rules", "component")
		if err != nil {
			return "", err
		}
		css = links + css
	}
	prefix, ok := prefixes[id]
	if !ok {
		prefix = "ant-" + id
	}
	return strings.NewReplacer("__HASH__", "", "__PREFIX__", prefix, "__TREE_PREFIX__", "ant-select-tree", "__COMPONENT_PREFIX__", prefix, "__ROOT_VARIABLE_PREFIX__", "ant", "__ROOT_PREFIX__", "ant", "__ANT__", "ant", "__ICON_PREFIX__", "anticon", "__KEYFRAME_PREFIX__", "").Replace(css), nil
}

func (b *builder) staticStyles() error {
	resources := b.manifest.Resources
	for _, id := range b.static {
		name := id + "styles/rules"
		switch id {
		case "selectbox":
			name = "selectstyles/rules"
		case "flex", "empty", "skeleton":
			name = "basiccomponentstyles/" + id
		}
		css, err := b.structural(id, name)
		if err != nil {
			return err
		}
		file, err := b.style(id+"-static", "internal/schema/"+name+".json", css)
		if err != nil {
			return err
		}
		r := assetmanifest.Resource{JS: []string{}, CSS: []string{file}, Imports: []string{"base"}}
		switch id {
		case "floatbutton":
			r.Imports = append(r.Imports, "button-static")
		case "form":
			resources["form-carrier-static"] = assetmanifest.Resource{JS: []string{}, CSS: resources["form"].CSS, Imports: []string{"base"}}
			r.Imports = append(r.Imports, "form-carrier-static")
		}
		resources[id+"-static"] = r
	}
	return nil
}
