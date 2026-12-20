package assets

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestNegotiatedAssets(t *testing.T) {
	bundle, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	handler := bundle.Handler("/assets/")
	url := bundle.URL("/assets/", bundle.Runtime())
	request := func(method, encoding, match, span string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, url, nil)
		req.Header.Set("Accept-Encoding", encoding)
		req.Header.Set("If-None-Match", match)
		req.Header.Set("Range", span)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		return w
	}
	raw := request("GET", "*;q=1, gzip;q=0", "", "")
	if raw.Header().Get("Content-Encoding") != "" || !bytes.Equal(raw.Body.Bytes(), bundle.files[bundle.Runtime()]) {
		t.Fatal("explicit q=0 was ignored")
	}
	zipped := request("GET", "br, GZIP;q=0.8", raw.Header().Get("ETag"), "")
	if !production {
		if zipped.Header().Get("Content-Encoding") != "" {
			t.Fatal("dev assets compressed")
		}
		return
	}
	tag := zipped.Header().Get("ETag")
	if zipped.Code != 200 || zipped.Header().Get("Content-Encoding") != "gzip" || zipped.Header().Get("Vary") != "Accept-Encoding" || tag == raw.Header().Get("ETag") || zipped.Body.Len() >= raw.Body.Len() {
		t.Fatal("negotiated asset representation is incorrect")
	}
	reader, err := gzip.NewReader(zipped.Body)
	if err != nil {
		t.Fatal(err)
	}
	data, err := io.ReadAll(reader)
	if err != nil || !bytes.Equal(data, raw.Body.Bytes()) {
		t.Fatal("asset bytes changed")
	}
	reader.Close()
	if request("GET", "gzip", tag, "").Code != http.StatusNotModified {
		t.Fatal("variant ETag not honored")
	}
	if w := request("HEAD", "gzip", "", ""); w.Code != 200 || w.Body.Len() != 0 || w.Header().Get("ETag") != tag {
		t.Fatal("incorrect HEAD")
	}
	if w := request("GET", "gzip", "", "bytes=0-15"); w.Code != 206 || w.Header().Get("Content-Encoding") != "" || !bytes.Equal(w.Body.Bytes(), data[:16]) {
		t.Fatal("incorrect byte range")
	}
}
