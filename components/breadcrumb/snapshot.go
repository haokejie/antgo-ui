package breadcrumb

import (
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"reflect"
	"slices"
)

type visit struct {
	kind    reflect.Kind
	typ     reflect.Type
	pointer uintptr
	length  int
}
type freezer struct {
	active    map[visit]bool
	remaining int
}

func snapshot[T any](source T) (T, error) {
	var zero T
	v, err := (&freezer{active: map[visit]bool{}, remaining: 100000}).copy(reflect.ValueOf(source), 0)
	if err != nil {
		return zero, err
	}
	if !v.IsValid() {
		return zero, nil
	}
	return v.Interface().(T), nil
}
func (f *freezer) copy(v reflect.Value, depth int) (reflect.Value, error) {
	if !v.IsValid() {
		return v, nil
	}
	f.remaining--
	if depth > 32 || f.remaining < 0 {
		return reflect.Value{}, fmt.Errorf("breadcrumb: declaration exceeds depth or node budget")
	}
	if v.CanInterface() {
		switch x := v.Interface().(type) {
		case templ.Component, content.Node:
			return v, nil
		case option.Value[[]string]:
			if values, ok := x.Get(); ok {
				return reflect.ValueOf(option.Some(slices.Clone(values))), nil
			}
			return v, nil
		}
	}
	identity := visit{kind: v.Kind(), typ: v.Type()}
	switch v.Kind() {
	case reflect.Map:
		if !v.IsNil() {
			identity.pointer = uintptr(v.UnsafePointer())
		}
	case reflect.Pointer:
		if !v.IsNil() {
			identity.pointer = v.Pointer()
		}
	case reflect.Slice:
		if !v.IsNil() {
			identity.pointer = v.Pointer()
			identity.length = v.Len()
		}
	}
	if identity.pointer != 0 {
		if f.active[identity] {
			return reflect.Value{}, fmt.Errorf("breadcrumb: cyclic declaration")
		}
		f.active[identity] = true
		defer delete(f.active, identity)
	}
	next := reflect.New(v.Type()).Elem()
	next.Set(v)
	switch v.Kind() {
	case reflect.Interface, reflect.Pointer:
		if v.IsNil() {
			return next, nil
		}
		value, err := f.copy(v.Elem(), depth+1)
		if err != nil {
			return reflect.Value{}, err
		}
		if v.Kind() == reflect.Pointer {
			next = reflect.New(v.Type().Elem())
			next.Elem().Set(value)
		} else {
			next.Set(value)
		}
	case reflect.Slice, reflect.Array:
		if v.Kind() == reflect.Slice {
			if v.IsNil() {
				return next, nil
			}
			next = reflect.MakeSlice(v.Type(), v.Len(), v.Len())
		}
		for i := 0; i < v.Len(); i++ {
			value, err := f.copy(v.Index(i), depth+1)
			if err != nil {
				return reflect.Value{}, err
			}
			next.Index(i).Set(value)
		}
	case reflect.Map:
		if v.IsNil() {
			return next, nil
		}
		next = reflect.MakeMapWithSize(v.Type(), v.Len())
		iter := v.MapRange()
		for iter.Next() {
			value, err := f.copy(iter.Value(), depth+1)
			if err != nil {
				return reflect.Value{}, err
			}
			next.SetMapIndex(iter.Key(), value)
		}
	case reflect.Struct:
		for i := 0; i < v.NumField(); i++ {
			if v.Type().Field(i).PkgPath != "" {
				continue
			}
			value, err := f.copy(v.Field(i), depth+1)
			if err != nil {
				return reflect.Value{}, err
			}
			next.Field(i).Set(value)
		}
	}
	return next, nil
}
