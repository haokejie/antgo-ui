package state

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"reflect"
	"strconv"
)

// Sparse is a lossless array: an absent slot differs from a present null or zero.
// Its zero value is an empty array. Values are encoded into model snapshots by New.
type Sparse[T any] struct {
	length  uint32
	entries map[uint32]option.Value[T]
	err     error
}

// NewSparse creates an array from explicit absent, null and value slots.
func NewSparse[T any](slots ...option.Value[T]) Sparse[T] {
	if uint64(len(slots)) > math.MaxUint32 {
		return Sparse[T]{err: fmt.Errorf("state: sparse array exceeds JavaScript array length")}
	}
	result := Sparse[T]{length: uint32(len(slots)), entries: map[uint32]option.Value[T]{}}
	for index, value := range slots {
		if value.IsSet() {
			result.entries[uint32(index)] = value
		}
	}
	return result
}
func (s Sparse[T]) Len() uint32 { return s.length }

// At returns absent for a hole or an index outside Len.
func (s Sparse[T]) At(index uint32) option.Value[T] { return s.entries[index] }

// With returns a copy, extending its length when needed. Absent leaves a hole.
func (s Sparse[T]) With(index uint32, value option.Value[T]) (Sparse[T], error) {
	if s.err != nil {
		return Sparse[T]{}, s.err
	}
	if index == math.MaxUint32 {
		return Sparse[T]{}, fmt.Errorf("state: sparse index exceeds JavaScript array length")
	}
	next := Sparse[T]{length: s.length, entries: map[uint32]option.Value[T]{}}
	for key, item := range s.entries {
		next.entries[key] = item
	}
	if index >= next.length {
		next.length = index + 1
	}
	if value.IsSet() {
		next.entries[index] = value
	} else {
		delete(next.entries, index)
	}
	return next, nil
}

// AntGoSparseElement describes the logical item type without allocating array slots.
func (Sparse[T]) AntGoSparseElement() reflect.Type { return reflect.TypeFor[T]() }
func (s Sparse[T]) MarshalJSON() ([]byte, error) {
	if s.err != nil {
		return nil, s.err
	}
	shape, err := codec.For[Sparse[T]]()
	if err != nil {
		return nil, err
	}
	entries := map[string]json.RawMessage{}
	for index, slot := range s.entries {
		if !slot.IsSet() {
			continue
		}
		value := json.RawMessage("null")
		if item, present := slot.Get(); present {
			encoded, err := json.Marshal(item)
			if err != nil {
				return nil, err
			}
			if bytes.Equal(encoded, []byte("null")) {
				return nil, fmt.Errorf("state: sparse Some cannot encode null; use option.Null")
			}
			value = encoded
		}
		entries[strconv.FormatUint(uint64(index), 10)] = value
	}
	raw, err := json.Marshal(struct {
		Length  uint32                     `json:"length"`
		Entries map[string]json.RawMessage `json:"entries"`
	}{s.length, entries})
	if err != nil {
		return nil, err
	}
	if err = codec.Validate(codec.Partial(shape), raw); err != nil {
		return nil, err
	}
	return raw, nil
}
func (s *Sparse[T]) UnmarshalJSON(raw []byte) error {
	shape, err := codec.For[Sparse[T]]()
	if err != nil {
		return err
	}
	if err = codec.Validate(codec.Partial(shape), raw); err != nil {
		return err
	}
	var wire struct {
		Length  json.Number                `json:"length"`
		Entries map[string]json.RawMessage `json:"entries"`
	}
	if err = json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	length, err := wire.Length.Float64()
	if err != nil {
		return err
	}
	next := Sparse[T]{length: uint32(length), entries: map[uint32]option.Value[T]{}}
	for key, value := range wire.Entries {
		index, err := strconv.ParseUint(key, 10, 32)
		if err != nil {
			return err
		}
		if bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			next.entries[uint32(index)] = option.Null[T]()
			continue
		}
		var item T
		if err = json.Unmarshal(value, &item); err != nil {
			return err
		}
		next.entries[uint32(index)] = option.Some(item)
	}
	*s = next
	return nil
}
