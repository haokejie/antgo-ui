// Package jsjson decodes JSON data into native Goja values without evaluating source.
package jsjson

import (
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/dop251/goja"
)

// Decode accepts data only. In particular, it neither evaluates input as
// JavaScript nor passes strings through Go's lossy UTF-16-to-UTF-8 conversion.
// json.Valid supplies the grammar and nesting check used by the prior entry.
func Decode(vm *goja.Runtime, raw []byte) (goja.Value, error) {
	if !json.Valid(raw) {
		return nil, fmt.Errorf("invalid JSON data")
	}
	define, ok := goja.AssertFunction(vm.Get("Object").ToObject(vm).Get("defineProperty"))
	if !ok {
		return nil, fmt.Errorf("JSON data property constructor missing")
	}
	decoder := jsonDataDecoder{vm: vm, raw: raw, define: define}
	return decoder.value()
}

type jsonDataDecoder struct {
	vm     *goja.Runtime
	raw    []byte
	pos    int
	define goja.Callable
}

func (d *jsonDataDecoder) space() {
	for d.pos < len(d.raw) {
		switch d.raw[d.pos] {
		case ' ', '\t', '\n', '\r':
			d.pos++
		default:
			return
		}
	}
}

func (d *jsonDataDecoder) value() (goja.Value, error) {
	d.space()
	switch d.raw[d.pos] {
	case '"':
		return d.text(), nil
	case 'n':
		d.pos += 4
		return goja.Null(), nil
	case 't':
		d.pos += 4
		return d.vm.ToValue(true), nil
	case 'f':
		d.pos += 5
		return d.vm.ToValue(false), nil
	case '{':
		return d.object()
	case '[':
		return d.array()
	default:
		start := d.pos
		for d.pos < len(d.raw) {
			switch d.raw[d.pos] {
			case ',', '}', ']', ' ', '\t', '\n', '\r':
				goto number
			}
			d.pos++
		}
	number:
		n, err := strconv.ParseFloat(string(d.raw[start:d.pos]), 64)
		// JSON.parse rounds to a JS Number, including overflow to infinity.
		if err != nil && !errors.Is(err, strconv.ErrRange) {
			return nil, err
		}
		return d.vm.ToValue(n), nil
	}
}

// text is called only after whole-input JSON validation. Each \u escape is a
// code unit; only literal UTF-8 supplementary characters form a surrogate pair.
func (d *jsonDataDecoder) text() goja.String {
	d.pos++
	units := []uint16{}
	for d.raw[d.pos] != '"' {
		if d.raw[d.pos] == '\\' {
			d.pos++
			switch d.raw[d.pos] {
			case 'u':
				n, _ := strconv.ParseUint(string(d.raw[d.pos+1:d.pos+5]), 16, 16)
				units = append(units, uint16(n))
				d.pos += 5
				continue
			case 'b':
				units = append(units, '\b')
			case 'f':
				units = append(units, '\f')
			case 'n':
				units = append(units, '\n')
			case 'r':
				units = append(units, '\r')
			case 't':
				units = append(units, '\t')
			default:
				units = append(units, uint16(d.raw[d.pos]))
			}
			d.pos++
			continue
		}
		r, size := utf8.DecodeRune(d.raw[d.pos:])
		d.pos += size
		if r <= 0xffff {
			units = append(units, uint16(r))
		} else {
			high, low := utf16.EncodeRune(r)
			units = append(units, uint16(high), uint16(low))
		}
	}
	d.pos++
	return goja.StringFromUTF16(units)
}

func (d *jsonDataDecoder) object() (goja.Value, error) {
	d.pos++
	d.space()
	object := d.vm.NewObject()
	for d.raw[d.pos] != '}' {
		key := d.text()
		d.space()
		d.pos++ // colon, guaranteed by json.Valid
		value, err := d.value()
		if err != nil {
			return nil, err
		}
		descriptor := d.vm.NewObject()
		for name, field := range map[string]goja.Value{"value": value, "writable": d.vm.ToValue(true), "enumerable": d.vm.ToValue(true), "configurable": d.vm.ToValue(true)} {
			if err = descriptor.DefineDataProperty(name, field, goja.FLAG_TRUE, goja.FLAG_TRUE, goja.FLAG_TRUE); err != nil {
				return nil, err
			}
		}
		// A JS string key preserves lone surrogates. defineProperty also makes
		// __proto__/constructor ordinary own data, with last duplicate winning.
		if _, err = d.define(goja.Undefined(), object, key, descriptor); err != nil {
			return nil, err
		}
		d.space()
		if d.raw[d.pos] == '}' {
			break
		}
		d.pos++ // comma
		d.space()
	}
	d.pos++
	return object, nil
}

func (d *jsonDataDecoder) array() (goja.Value, error) {
	d.pos++
	d.space()
	array := d.vm.NewArray()
	for index := 0; d.raw[d.pos] != ']'; index++ {
		value, err := d.value()
		if err != nil {
			return nil, err
		}
		if err = array.DefineDataProperty(strconv.Itoa(index), value, goja.FLAG_TRUE, goja.FLAG_TRUE, goja.FLAG_TRUE); err != nil {
			return nil, err
		}
		d.space()
		if d.raw[d.pos] == ']' {
			break
		}
		d.pos++ // comma
		d.space()
	}
	d.pos++
	return array, nil
}
