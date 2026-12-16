package upload

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"net/http"
	"sync"
)

// RequestStreamWriter sends explicit customRequest callbacks over NDJSON.
// Closing a response does not synthesize success. The caller owns request work
// and should observe its HTTP context when the browser cancels the channel.
type RequestStreamWriter struct {
	writer http.ResponseWriter
	mu     sync.Mutex
}

func NewRequestStreamWriter(w http.ResponseWriter) *RequestStreamWriter {
	w.Header().Set("Content-Type", "application/x-ndjson")
	w.Header().Set("Cache-Control", "no-store")
	return &RequestStreamWriter{writer: w}
}
func (w *RequestStreamWriter) Progress(percent option.Value[float64]) error {
	return w.write(protocol.UploadRequestFrame{Type: "progress", Percent: optionNumberWire(percent)})
}
func (w *RequestStreamWriter) Success(body any) error {
	value, err := encodeComputed(body)
	if err != nil {
		return err
	}
	return w.write(protocol.UploadRequestFrame{Type: "success", Body: &value})
}

// Error preserves explicit callback values. A Go error becomes the browser
// descriptor {name:"Error",message:err.Error()}; it is not a synthetic XHR.
func (w *RequestStreamWriter) Error(failure any, body any) error {
	if err, ok := failure.(error); ok {
		failure = map[string]any{"name": "Error", "message": err.Error()}
	}
	errorValue, err := encodeComputed(failure)
	if err != nil {
		return err
	}
	bodyValue, err := encodeComputed(body)
	if err != nil {
		return err
	}
	return w.write(protocol.UploadRequestFrame{Type: "error", Error: &errorValue, Body: &bodyValue})
}
func (w *RequestStreamWriter) write(frame protocol.UploadRequestFrame) error {
	data, err := protocol.Marshal("UploadRequestFrame", frame)
	if err != nil {
		return err
	}
	data = append(data, '\n')
	w.mu.Lock()
	defer w.mu.Unlock()
	written, err := w.writer.Write(data)
	if err != nil {
		return err
	}
	if written != len(data) {
		return io.ErrShortWrite
	}
	return http.NewResponseController(w.writer).Flush()
}
