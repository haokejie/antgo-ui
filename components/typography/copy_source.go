package typography

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"maps"
	"net/url"
	"strings"

	"golang.org/x/net/http/httpguts"
)

func cloneCopyText(raw any) any {
	switch source := raw.(type) {
	case CopyTextSource:
		source.Headers = maps.Clone(source.Headers)
		return source
	case *CopyTextSource:
		if source != nil {
			copy := *source
			copy.Headers = maps.Clone(source.Headers)
			return &copy
		}
	}
	return raw
}

func copySourceWire(source CopyTextSource) (*protocol.TypographyCopyTextSource, error) {
	address := source.URL
	if address == "" || strings.TrimSpace(address) != address || strings.ContainsAny(address, "\\\x00\r\n\t") {
		return nil, fmt.Errorf("typography: copy text URL requires HTTP(S) or a same-origin absolute path")
	}
	parsed, err := url.Parse(address)
	if err != nil {
		return nil, fmt.Errorf("typography: invalid copy text URL: %w", err)
	}
	path := strings.HasPrefix(address, "/") && !strings.HasPrefix(address, "//") && parsed.Scheme == "" && parsed.Host == "" && parsed.Opaque == ""
	httpURL := (strings.EqualFold(parsed.Scheme, "http") || strings.EqualFold(parsed.Scheme, "https")) && parsed.Hostname() != "" && parsed.Opaque == "" && parsed.User == nil
	if !path && !httpURL {
		return nil, fmt.Errorf("typography: copy text URL requires HTTP(S) or a same-origin absolute path")
	}
	headers := maps.Clone(source.Headers)
	if headers == nil {
		headers = map[string]string{}
	}
	for name, value := range headers {
		if !httpguts.ValidHeaderFieldName(name) || !httpguts.ValidHeaderFieldValue(value) {
			return nil, fmt.Errorf("typography: invalid copy text header %q", name)
		}
		for _, character := range value {
			if character > 255 {
				return nil, fmt.Errorf("typography: copy text header %q is not a browser ByteString", name)
			}
		}
	}
	return &protocol.TypographyCopyTextSource{Url: address, Headers: headers, WithCredentials: source.WithCredentials}, nil
}
