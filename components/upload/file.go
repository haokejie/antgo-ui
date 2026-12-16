package upload

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
)

// File is an immutable metadata record. Browser File bytes and XMLHttpRequest
// objects stay in the Upload controller; Response retains its original type.
type File struct{ data value.Value }

type FileInfo struct {
	UID, Name                                  string
	Size, LastModified                         option.Value[float64]
	Type, URL, ThumbURL, FileName, CrossOrigin option.Value[string]
	Preview, AriaLabel, AriaLabelledBy         option.Value[string]
	Status                                     option.Value[Status]
	Percent                                    option.Value[float64]
	Response, Error, OriginFile, LinkProps     value.Value
	LastModifiedDate, XHR                      value.Value
}

func (File) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"value"}`), nil
}
func (f File) MarshalJSON() ([]byte, error) { return f.data.MarshalJSON() }
func (f *File) UnmarshalJSON(raw []byte) error {
	if f == nil {
		return fmt.Errorf("upload: cannot decode into nil File")
	}
	var data value.Value
	if err := json.Unmarshal(raw, &data); err != nil {
		return err
	}
	if err := validateFile(data); err != nil {
		return err
	}
	f.data = data
	return nil
}
func (f File) Value() value.Value { return f.data }

// FileFromValue keeps all supplied own properties, including undefined values.
func FileFromValue(data value.Value) (File, error) {
	if err := validateFile(data); err != nil {
		return File{}, err
	}
	return File{data: data}, nil
}
func validateFile(data value.Value) error {
	if data.Kind() != "object" {
		return fmt.Errorf("upload: File requires a metadata object")
	}
	for _, name := range []string{"uid", "name"} {
		v, exists, err := data.Lookup(name)
		if err != nil || !exists || v.Kind() != "string" {
			return fmt.Errorf("upload: File.%s requires a string", name)
		}
	}
	return nil
}

func NewFile(info FileInfo) (File, error) {
	fields := map[string]any{"uid": info.UID, "name": info.Name}
	for name, v := range map[string]option.Value[string]{"type": info.Type, "url": info.URL, "thumbUrl": info.ThumbURL, "fileName": info.FileName, "crossOrigin": info.CrossOrigin, "preview": info.Preview, "aria-label": info.AriaLabel, "aria-labelledby": info.AriaLabelledBy} {
		putOption(fields, name, v)
	}
	for name, v := range map[string]option.Value[float64]{"size": info.Size, "lastModified": info.LastModified, "percent": info.Percent} {
		putOption(fields, name, v)
	}
	putOption(fields, "status", info.Status)
	for name, v := range map[string]value.Value{"response": info.Response, "error": info.Error, "originFileObj": info.OriginFile, "linkProps": info.LinkProps, "lastModifiedDate": info.LastModifiedDate, "xhr": info.XHR} {
		if !v.IsUndefined() {
			fields[name] = v
		}
	}
	data, err := encodeValue(fields)
	if err != nil {
		return File{}, err
	}
	return FileFromValue(data)
}
func (f File) Info() (FileInfo, error) {
	var out FileInfo
	if err := validateFile(f.data); err != nil {
		return out, err
	}
	if err := fileField(f.data, "uid", &out.UID); err != nil {
		return out, err
	}
	if err := fileField(f.data, "name", &out.Name); err != nil {
		return out, err
	}
	for name, dst := range map[string]*option.Value[string]{"type": &out.Type, "url": &out.URL, "thumbUrl": &out.ThumbURL, "fileName": &out.FileName, "crossOrigin": &out.CrossOrigin, "preview": &out.Preview, "aria-label": &out.AriaLabel, "aria-labelledby": &out.AriaLabelledBy} {
		if err := readOption(f.data, name, dst); err != nil {
			return out, err
		}
	}
	for name, dst := range map[string]*option.Value[float64]{"size": &out.Size, "lastModified": &out.LastModified, "percent": &out.Percent} {
		if err := readOption(f.data, name, dst); err != nil {
			return out, err
		}
	}
	if err := readOption(f.data, "status", &out.Status); err != nil {
		return out, err
	}
	for name, dst := range map[string]*value.Value{"response": &out.Response, "error": &out.Error, "originFileObj": &out.OriginFile, "linkProps": &out.LinkProps, "lastModifiedDate": &out.LastModifiedDate, "xhr": &out.XHR} {
		v, _, err := f.data.Lookup(name)
		if err != nil {
			return out, err
		}
		*dst = v
	}
	return out, nil
}
func fileField(data value.Value, name string, dst any) error {
	v, _, err := data.Lookup(name)
	if err != nil {
		return err
	}
	return v.Decode(dst)
}
func readOption[T any](data value.Value, name string, dst *option.Value[T]) error {
	v, exists, err := data.Lookup(name)
	if err != nil || !exists || v.IsUndefined() {
		return err
	}
	if v.IsNull() {
		*dst = option.Null[T]()
		return nil
	}
	var decoded T
	if err := v.Decode(&decoded); err != nil {
		return fmt.Errorf("upload: File.%s: %w", name, err)
	}
	*dst = option.Some(decoded)
	return nil
}
func putOption[T any](out map[string]any, name string, v option.Value[T]) {
	if v.IsNull() {
		out[name] = nil
	} else if own, ok := v.Get(); ok {
		out[name] = own
	}
}
func encodeValue(input any) (value.Value, error) {
	wire, err := encodeComputed(input)
	if err != nil {
		return value.Value{}, err
	}
	raw, err := json.Marshal(wire)
	if err != nil {
		return value.Value{}, err
	}
	var out value.Value
	err = json.Unmarshal(raw, &out)
	return out, err
}
func encodeComputed(input any) (protocol.ComputedValue, error) {
	if original, ok := input.(protocol.ComputedValue); ok {
		if err := computed.Validate(original, 0); err != nil {
			return protocol.ComputedValue{}, err
		}
		return original, nil
	}
	if list, ok := input.([]any); ok {
		items := map[string]protocol.ComputedValue{}
		for i, child := range list {
			v, err := encodeComputed(child)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			items[fmt.Sprint(i)] = v
		}
		return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(list), Items: items}}, nil
	}
	if original, ok := input.(value.Value); ok {
		raw, err := original.MarshalJSON()
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		var out protocol.ComputedValue
		err = json.Unmarshal(raw, &out)
		return out, err
	}
	if object, ok := input.(map[string]any); ok {
		fields := map[string]protocol.ComputedValue{}
		for name, child := range object {
			v, err := encodeComputed(child)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			fields[name] = v
		}
		return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}, nil
	}
	raw, err := json.Marshal(input)
	if err != nil {
		return protocol.ComputedValue{}, err
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var decoded any
	if err = decoder.Decode(&decoded); err != nil {
		return protocol.ComputedValue{}, err
	}
	return encodeJSON(decoded)
}
func encodeJSON(input any) (protocol.ComputedValue, error) {
	switch v := input.(type) {
	case nil:
		return protocol.ComputedValue{Kind: "null"}, nil
	case bool:
		raw, _ := json.Marshal(v)
		return protocol.ComputedValue{Kind: "boolean", Scalar: raw}, nil
	case string:
		raw, _ := json.Marshal(v)
		return protocol.ComputedValue{Kind: "string", Scalar: raw}, nil
	case json.Number:
		text := v.String()
		return protocol.ComputedValue{Kind: "number", Number: &text}, nil
	case map[string]any:
		return encodeComputed(v)
	case []any:
		items := map[string]protocol.ComputedValue{}
		for i, child := range v {
			own, err := encodeJSON(child)
			if err != nil {
				return protocol.ComputedValue{}, err
			}
			items[fmt.Sprint(i)] = own
		}
		return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(v), Items: items}}, nil
	default:
		return protocol.ComputedValue{}, fmt.Errorf("upload: unsupported metadata %T", input)
	}
}
