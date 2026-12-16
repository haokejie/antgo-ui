package appcontext

import (
	"bytes"
	"fmt"
	"io"
	"strings"

	"golang.org/x/net/html"
)

// Annotate preserves the rendered HTML bytes and marks its top-level elements.
// Existing markers belong to nested transparent Apps and retain their identity.
func Annotate(source []byte, frame Frame) ([]byte, error) {
	marker, err := Marker(frame)
	if err != nil {
		return nil, err
	}
	z := html.NewTokenizer(bytes.NewReader(source))
	var out bytes.Buffer
	depth := 0
	for {
		kind := z.Next()
		if kind == html.ErrorToken {
			if z.Err() == io.EOF {
				if depth != 0 {
					return nil, fmt.Errorf("app: transparent content requires explicitly closed elements")
				}
				return out.Bytes(), nil
			}
			return nil, fmt.Errorf("app: invalid transparent content: %w", z.Err())
		}
		raw := bytes.Clone(z.Raw())
		switch kind {
		case html.StartTagToken, html.SelfClosingTagToken:
			token := z.Token()
			if depth == 0 {
				has := false
				for _, attr := range token.Attr {
					if attr.Key == "data-antgo-app-context" {
						has = true
						break
					}
				}
				if !has {
					// Only the new attribute is serialized; caller text and attributes stay literal.
					n := &html.Node{Type: html.ElementNode, Data: "span", Attr: []html.Attribute{{Key: "data-antgo-app-context", Val: marker}}}
					var attr bytes.Buffer
					if err := html.Render(&attr, n); err != nil {
						return nil, err
					}
					encoded := attr.Bytes()[len("<span") : len(attr.Bytes())-len("></span>")]
					at := len(raw) - 1
					if kind == html.SelfClosingTagToken {
						for at > 0 && raw[at-1] != '/' {
							at--
						}
						if at > 0 {
							at--
						}
					}
					out.Write(raw[:at])
					out.Write(encoded)
					out.Write(raw[at:])
				} else {
					out.Write(raw)
				}
			} else {
				out.Write(raw)
			}
			if kind == html.StartTagToken && !strings.Contains(",area,base,br,col,embed,hr,img,input,link,meta,param,source,track,wbr,", ","+token.Data+",") {
				depth++
			}
		case html.EndTagToken:
			if depth > 0 {
				depth--
			}
			out.Write(raw)
		default:
			out.Write(raw)
		}
	}
}
