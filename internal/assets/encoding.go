package assets

import (
	"bytes"
	"compress/gzip"
	"strconv"
	"strings"
)

func compressed(data []byte) []byte {
	var dst bytes.Buffer
	// bytes.Buffer has no write failures. Compression happens on the first
	// negotiated request, never while preparing or rendering a document.
	writer := gzip.NewWriter(&dst)
	_, _ = writer.Write(data)
	_ = writer.Close()
	return dst.Bytes()
}

// Prefer an explicit coding over the wildcard, including an explicit q=0.
func acceptsGzip(headers []string) bool {
	wildcard := false
	for _, header := range headers {
		for item := range strings.SplitSeq(header, ",") {
			name, params, hasParams := strings.Cut(item, ";")
			name = strings.TrimSpace(name)
			accepted := true
			if hasParams {
				key, value, ok := strings.Cut(params, "=")
				weight, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
				accepted = ok && strings.EqualFold(strings.TrimSpace(key), "q") && err == nil && weight > 0 && weight <= 1
			}
			if strings.EqualFold(name, "gzip") {
				return accepted
			}
			if name == "*" {
				wildcard = accepted
			}
		}
	}
	return wildcard
}
