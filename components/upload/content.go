package upload

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/value"
	"golang.org/x/net/html"
	"io"
	"maps"
	"slices"
	"strings"
)

func contentSSRProps(p Props, base map[string]any) (map[string]any, error) {
	props := maps.Clone(base)
	if c := p.ShowUploadListConfig; c != nil {
		for name, expression := range map[string]expr.Expression{"showRemoveIconResolve": c.ShowRemoveIconResolve, "showPreviewIconResolve": c.ShowPreviewIconResolve, "showDownloadIconResolve": c.ShowDownloadIconResolve} {
			wire, err := expressionWire(expression)
			if err != nil {
				return nil, err
			}
			if wire != nil {
				props[name] = wire
			}
		}
	}
	return props, nil
}
func nativeRenderCalls(ctx context.Context, p Props, props, contextValue, fileList protocol.ComputedValue) ([]renderCall, error) {
	if len(nativeContentRoles(p)) == 0 {
		return nil, nil
	}
	var plan value.Value
	if err := run(ctx, map[string]any{"props": props, "context": contextValue, "fileList": fileList}, &plan); err != nil {
		return nil, err
	}
	trace, err := child(plan, "renderCalls")
	if err != nil {
		return nil, err
	}
	var calls []renderCall
	if err = trace.Decode(&calls); err != nil {
		return nil, err
	}
	return calls, nil
}

func richContent(n content.Node) bool {
	return n.Kind() == "view" || n.Kind() == "ref" || n.Kind() == "builtin"
}

func validateContentProps(p Props) error {
	if p.Progress != nil && (p.Progress.Format != nil || p.Progress.Rounding != nil || p.Progress.ResolveSemantic != nil) && p.renderer == nil {
		return fmt.Errorf("upload: Progress Go callbacks require NewRenderer")
	}
	roles := contentRoles(p)
	if len(roles) > 0 && p.renderer == nil {
		return fmt.Errorf("upload: Go list content and render callbacks require NewRenderer")
	}
	if c := p.ShowUploadListConfig; c != nil {
		for _, entry := range []struct {
			name   string
			node   content.Node
			render bool
		}{
			{"Extra", c.Extra, c.ExtraRender != nil}, {"PreviewIcon", c.PreviewIcon, c.PreviewIconRender != nil},
			{"RemoveIcon", c.RemoveIcon.Node, c.RemoveIconRender != nil}, {"DownloadIcon", c.DownloadIcon.Node, c.DownloadIconRender != nil},
		} {
			if entry.node.IsSet() && entry.render {
				return fmt.Errorf("upload: %s and %sRender are mutually exclusive", entry.name, entry.name)
			}
			if err := entry.node.Validate(); err != nil {
				return err
			}
		}
		for _, entry := range []struct {
			name             string
			flag, expression bool
		}{
			{"ShowRemoveIcon", c.ShowRemoveIcon.IsSet(), c.ShowRemoveIconResolve.IsSet()},
			{"ShowPreviewIcon", c.ShowPreviewIcon.IsSet(), c.ShowPreviewIconResolve.IsSet()},
			{"ShowDownloadIcon", c.ShowDownloadIcon.IsSet(), c.ShowDownloadIconResolve.IsSet()},
		} {
			if entry.flag && entry.expression {
				return fmt.Errorf("upload: %s and %sResolve are mutually exclusive", entry.name, entry.name)
			}
		}
		for _, icon := range []ActionIcon{c.RemoveIcon, c.DownloadIcon} {
			if icon.OnClick.IsSet() && !richContent(icon.Node) {
				return fmt.Errorf("upload: ActionIcon.OnClick requires an element Node")
			}
		}
	}
	return nil
}

func contentRoles(p Props) []string {
	roles := []string{}
	c := p.ShowUploadListConfig
	if c != nil {
		if c.ExtraRender != nil || richContent(c.Extra) {
			roles = append(roles, "extra")
		}
		if c.PreviewIconRender != nil || richContent(c.PreviewIcon) {
			roles = append(roles, "previewIcon")
		}
		if c.RemoveIconRender != nil || richContent(c.RemoveIcon.Node) {
			roles = append(roles, "removeIcon")
		}
		if c.DownloadIconRender != nil || richContent(c.DownloadIcon.Node) {
			roles = append(roles, "downloadIcon")
		}
	}
	if p.IconRender != nil {
		roles = append(roles, "icon")
	}
	if p.ItemRender != nil {
		roles = append(roles, "item")
	}
	if p.Progress != nil && p.Progress.Format != nil {
		roles = append(roles, "progressFormat")
	}
	return roles
}

func nativeContentRoles(p Props) []string {
	return slices.DeleteFunc(contentRoles(p), func(role string) bool { return role == "progressFormat" })
}

func staticListContent(c *ListConfig, out map[string]any) error {
	for _, entry := range []struct {
		name string
		node content.Node
	}{
		{"extra", c.Extra}, {"previewIcon", c.PreviewIcon}, {"removeIcon", c.RemoveIcon.Node}, {"downloadIcon", c.DownloadIcon.Node},
	} {
		if !entry.node.IsSet() || richContent(entry.node) {
			continue
		}
		v, err := nodeValue(entry.node)
		if err != nil {
			return err
		}
		out[entry.name] = v
	}
	return nil
}

func nodeValue(n content.Node) (value.Value, error) {
	if err := n.Validate(); err != nil {
		return value.Value{}, err
	}
	switch n.Kind() {
	case "":
		return value.Value{}, nil
	case "null":
		return encodeValue(nil)
	case "text":
		return encodeValue(n.TextValue())
	case "number":
		return encodeValue(n.NumberValue())
	case "bool":
		return encodeValue(n.BoolValue())
	default:
		return value.Value{}, fmt.Errorf("upload: an element needs an owned content source")
	}
}

// ContentOwner is one File role's lifecycle identity. It does not create a Region.
func ContentOwner(publicID, uid, part string) string {
	sum := sha256.Sum256([]byte(uid))
	return publicID + "-upload-content-" + hex.EncodeToString(sum[:12]) + "-" + part
}

type contentSource struct {
	wire     protocol.UploadContent
	node     content.Node
	role     Role
	body     string
	rendered bool
}
type contentSet struct {
	sources  []*contentSource
	bySource map[string]*contentSource
	lookup   map[string]map[string]any
}

func (s *contentSet) nativeContents() map[string]any {
	result := map[string]any{}
	for uid, roles := range s.lookup {
		result[uid] = roles
	}
	return result
}

type renderCall struct {
	UID  string `json:"uid"`
	Role string `json:"role"`
}

func prepareContents(ctx context.Context, p Props, publicID string, files []File, listType ListType, calls []renderCall, stamp string) (*contentSet, error) {
	set := &contentSet{sources: []*contentSource{}, bySource: map[string]*contentSource{}, lookup: map[string]map[string]any{}}
	version := ""
	if p.renderer != nil {
		version = p.renderer.version
	}
	input, err := fileListValue(files)
	if err != nil {
		return nil, err
	}
	inputJSON, err := json.Marshal(input)
	if err != nil {
		return nil, err
	}
	byUID := map[string]File{}
	for _, file := range files {
		info, err := file.Info()
		if err != nil {
			return nil, err
		}
		if _, exists := byUID[info.UID]; exists && len(contentRoles(p)) > 0 {
			return nil, fmt.Errorf("upload: Renderer requires unique File UIDs")
		}
		byUID[info.UID] = file
		set.lookup[info.UID] = map[string]any{}
	}
	seen := map[string]bool{}
	for _, call := range calls {
		file, exists := byUID[call.UID]
		if !exists || !slices.Contains(contentRoles(p), call.Role) {
			return nil, fmt.Errorf("upload: invalid native render call")
		}
		if seen[call.UID+"\x00"+call.Role] {
			return nil, fmt.Errorf("upload: duplicate native render call")
		}
		seen[call.UID+"\x00"+call.Role] = true
		info, err := file.Info()
		if err != nil {
			return nil, err
		}
		part := call.Role
		owner := ContentOwner(publicID, info.UID, part)
		role := Role{Owner: publicID, PhysicalOwner: owner, Part: part, File: file}
		owned := context.WithValue(render.WithIDNamespace(control.WithoutField(ctx), owner), roleKey{}, role)
		node, click, err := resolveContent(owned, p, part, file, files, listType, publicID)
		if err != nil {
			return nil, err
		}
		if err = node.Validate(); err != nil {
			return nil, err
		}
		rich := richContent(node)
		if click.IsSet() && !rich {
			return nil, fmt.Errorf("upload: ActionIcon.OnClick requires an element Node")
		}
		sum := sha256.Sum256(append([]byte(version+"\x00"+stamp+"\x00"+string(listType)+"\x00"+info.UID+"\x00"+part+"\x00"), inputJSON...))
		source := owner + "-" + hex.EncodeToString(sum[:12])
		wire := protocol.UploadContent{Uid: info.UID, Role: part, Source: source, Rich: rich}
		if rich {
			yes := true
			wire.Node = protocol.ContentNode{Kind: "bool", Boolean: &yes}
		} else {
			encoded, err := contents.Encode(node)
			if err != nil {
				return nil, err
			}
			if encoded == nil {
				wire.Node = protocol.ContentNode{Kind: "undefined"}
			} else {
				wire.Node = *encoded
			}
		}
		wire.OnClick, err = control.Event(owned, click)
		if err != nil {
			return nil, err
		}
		entry := &contentSource{wire: wire, node: node, role: role}
		set.sources = append(set.sources, entry)
		set.bySource[source] = entry
		if rich {
			set.lookup[info.UID][part] = map[string]any{"__uploadNode": true, "type": "AntgoUploadContent", "props": map[string]any{"source": source, "role": part}}
		} else {
			v, err := nodeValue(node)
			if err != nil {
				return nil, err
			}
			set.lookup[info.UID][part] = v
		}
	}
	return set, nil
}

func resolveContent(ctx context.Context, p Props, part string, file File, files []File, listType ListType, publicID string) (content.Node, event.Binding[IconClick], error) {
	var node content.Node
	var click event.Binding[IconClick]
	var err error
	c := p.ShowUploadListConfig
	switch part {
	case "progressFormat":
		info, e := file.Info()
		if e != nil {
			return node, click, e
		}
		resolved, exists := p.progressResolved[info.UID]
		if !exists || !resolved.HasFormat {
			return node, click, fmt.Errorf("upload: missing resolved Progress format")
		}
		node = resolved.Format
	case "extra":
		if c.ExtraRender != nil {
			node, err = c.ExtraRender(ctx, file)
		} else {
			node = c.Extra
		}
	case "previewIcon":
		if c.PreviewIconRender != nil {
			node, err = c.PreviewIconRender(ctx, file)
		} else {
			node = c.PreviewIcon
		}
	case "removeIcon", "downloadIcon":
		icon := c.RemoveIcon
		if part == "downloadIcon" {
			icon = c.DownloadIcon
		}
		if part == "removeIcon" && c.RemoveIconRender != nil {
			icon, err = c.RemoveIconRender(ctx, file)
		}
		if part == "downloadIcon" && c.DownloadIconRender != nil {
			icon, err = c.DownloadIconRender(ctx, file)
		}
		node, click = icon.Node, icon.OnClick
	case "icon":
		node, err = p.IconRender(ctx, IconRenderInfo{File: file, ListType: listType})
	case "item":
		info, e := file.Info()
		if e != nil {
			return node, click, e
		}
		used := false
		origin := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if used {
				return fmt.Errorf("upload: ItemRender Origin can be rendered once")
			}
			used = true
			return originOutlet(ContentOwner(publicID, info.UID, "item")).Render(ctx, w)
		})
		node, err = p.ItemRender(ctx, ItemRenderInfo{Origin: origin, File: file, FileList: slices.Clone(files), Actions: ItemActions{Preview: fileAction{publicID, info.UID, "preview"}, Download: fileAction{publicID, info.UID, "download"}, Remove: fileAction{publicID, info.UID, "remove"}}})
	default:
		return node, click, fmt.Errorf("upload: invalid content role %q", part)
	}
	return node, click, err
}

func originOutlet(owner string) templ.Component {
	return htmlNode("template", templ.Attributes{"data-antgo-upload-origin": owner})
}

func (s *contentSource) render(ctx context.Context) (string, error) {
	if s.rendered {
		return s.body, nil
	}
	if s.wire.Rich && render.FragmentID(ctx) != s.role.PhysicalOwner {
		// PrepareContent already reserves the same owner for a dynamic source.
		scope, err := render.FromContext(ctx)
		if err != nil {
			return "", err
		}
		if err = scope.ClaimID(s.role.PhysicalOwner); err != nil {
			return "", err
		}
	}
	owned := context.WithValue(render.WithIDNamespace(control.WithoutField(ctx), s.role.PhysicalOwner), roleKey{}, s.role)
	var body bytes.Buffer
	if err := contents.Render(s.node, func(name string) templ.Component {
		switch name {
		case "empty.default":
			return empty.DefaultImage()
		case "empty.simple":
			return empty.SimpleImage()
		}
		return nil
	}).Render(owned, &body); err != nil {
		return "", err
	}
	if s.wire.OnClick != nil {
		nodes, err := html.ParseFragment(strings.NewReader(body.String()), nil)
		if err != nil {
			return "", err
		}
		roots := 0
		var visit func(*html.Node)
		visit = func(n *html.Node) {
			if n.Type == html.ElementNode && (n.Data == "html" || n.Data == "head" || n.Data == "body") {
				for c := n.FirstChild; c != nil; c = c.NextSibling {
					visit(c)
				}
				return
			}
			if n.Type == html.ElementNode && n.Data != "template" {
				roots++
			}
			if n.Type == html.TextNode && strings.TrimSpace(n.Data) != "" {
				roots += 2
			}
		}
		for _, node := range nodes {
			visit(node)
		}
		if roots != 1 {
			return "", fmt.Errorf("upload: ActionIcon.OnClick requires one element root")
		}
	}
	if s.wire.Rich {
		var host bytes.Buffer
		attrs := templ.Attributes{"id": s.role.PhysicalOwner, "data-antgo-upload-content-owner": s.role.PhysicalOwner, "data-antgo-upload-content-source": s.wire.Source, "data-antgo-upload-content-role": s.wire.Role}
		if err := htmlNode("span", attrs, templ.Raw(body.String())).Render(owned, &host); err != nil {
			return "", err
		}
		body = host
	}
	s.body, s.rendered = body.String(), true
	return s.body, nil
}
func (s *contentSource) template(ctx context.Context, w io.Writer) error {
	body, err := s.render(ctx)
	if err != nil {
		return err
	}
	return htmlNode("template", templ.Attributes{"data-antgo-upload-source": s.wire.Source}, htmlNode("template", templ.Attributes{"data-antgo-upload-role": s.wire.Role}, templ.Raw(body))).Render(ctx, w)
}
func (s *contentSet) records() []protocol.UploadContent {
	result := make([]protocol.UploadContent, 0, len(s.sources))
	for _, source := range s.sources {
		result = append(result, source.wire)
	}
	return result
}
func (s *contentSet) templates() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		for _, source := range s.sources {
			if source.wire.Rich {
				if err := source.template(ctx, w); err != nil {
					return err
				}
			}
		}
		return nil
	})
}
