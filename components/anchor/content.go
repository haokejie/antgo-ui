package anchor

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"reflect"
	"regexp"
	"strconv"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
)

// ComputedValue permits depth 16; the node budget also bounds the unfolded
// copy of shared arrays before constructors allocate their frozen declaration.
const declarationDepth = 16
const declarationNodes = 100000

// React's navigation URL boundary permits ordinary hrefs and rejects this
// executable protocol, including leading C0/space and embedded CR/LF/tab.
// Explicit ASCII pairs avoid Go's wider Unicode case-folding of protocol text.
var javascriptHref = regexp.MustCompile(`^[\x00-\x20]*[jJ][\r\n\t]*[aA][\r\n\t]*[vV][\r\n\t]*[aA][\r\n\t]*[sS][\r\n\t]*[cC][\r\n\t]*[rR][\r\n\t]*[iI][\r\n\t]*[pP][\r\n\t]*[tT][\r\n\t]*:`)

func validateHref(href string) error {
	if javascriptHref.MatchString(href) {
		return fmt.Errorf("anchor: unsafe JavaScript href")
	}
	return nil
}

type declarationSlice struct {
	pointer uintptr
	length  int
	typeOf  reflect.Type
}

type declarationValidator struct {
	remaining int
	stack     map[declarationSlice]bool
}

func newDeclarationValidator() *declarationValidator {
	return &declarationValidator{remaining: declarationNodes, stack: map[declarationSlice]bool{}}
}

func (v *declarationValidator) consume(depth int, kind string) error {
	if depth > declarationDepth {
		return fmt.Errorf("anchor: %s nesting exceeds %d", kind, declarationDepth)
	}
	v.remaining--
	if v.remaining < 0 {
		return fmt.Errorf("anchor: declaration node budget exceeds %d", declarationNodes)
	}
	return nil
}

func (v *declarationValidator) slice(value reflect.Value, kind string) (func(), error) {
	if value.Kind() != reflect.Slice || value.Len() == 0 {
		return func() {}, nil
	}
	// Length distinguishes a finite prefix from the parent slice that owns it.
	identity := declarationSlice{pointer: value.Pointer(), length: value.Len(), typeOf: value.Type()}
	if v.stack[identity] {
		return nil, fmt.Errorf("anchor: cyclic %s", kind)
	}
	v.stack[identity] = true
	return func() { delete(v.stack, identity) }, nil
}

func (v *declarationValidator) title(value any, depth int) error {
	if err := v.consume(depth, "Title"); err != nil {
		return err
	}
	if value == nil {
		return nil
	}
	if _, ok := value.(templ.Component); ok {
		return nil
	}
	if _, ok := value.(content.Node); ok {
		return nil
	}
	array := reflect.ValueOf(value)
	if array.Kind() != reflect.Slice && array.Kind() != reflect.Array {
		return nil
	}
	leave, err := v.slice(array, "Title array")
	if err != nil {
		return err
	}
	defer leave()
	for i := range array.Len() {
		if err = v.title(array.Index(i).Interface(), depth+1); err != nil {
			return err
		}
	}
	return nil
}

func (v *declarationValidator) items(items []Item, depth int) error {
	if items == nil {
		return nil
	}
	if err := v.consume(depth, "Items"); err != nil {
		return err
	}
	leave, err := v.slice(reflect.ValueOf(items), "Items children")
	if err != nil {
		return err
	}
	defer leave()
	for _, item := range items {
		if err = v.consume(depth, "Items"); err != nil {
			return err
		}
		if err = validateHref(item.Href); err != nil {
			return err
		}
		if err = v.title(item.Title, 0); err != nil {
			return err
		}
		if err = v.items(item.Children, depth+1); err != nil {
			return err
		}
	}
	return nil
}

// Constructors validate the whole declaration before this plain snapshot copy.
func freezeTitle(value any) any {
	if value == nil {
		return nil
	}
	if _, ok := value.(templ.Component); ok {
		return value
	}
	if _, ok := value.(content.Node); ok {
		return value
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.Slice || v.Kind() == reflect.Array {
		items := make([]any, v.Len())
		for i := range items {
			items[i] = freezeTitle(v.Index(i).Interface())
		}
		return items
	}
	return value
}

func title(value any) (templ.Component, protocol.ComputedValue, *string, error) {
	undefined := protocol.ComputedValue{Kind: "undefined"}
	if value == nil {
		return templ.NopComponent, undefined, nil, nil
	}
	if component, ok := value.(templ.Component); ok {
		return component, undefined, nil, nil
	}
	if node, ok := value.(content.Node); ok {
		if err := node.Validate(); err != nil {
			return nil, undefined, nil, err
		}
		switch node.Kind() {
		case "":
			return templ.NopComponent, undefined, nil, nil
		case "null":
			return templ.NopComponent, protocol.ComputedValue{Kind: "null"}, nil, nil
		case "text":
			return title(node.TextValue())
		case "number":
			return title(node.NumberValue())
		case "bool":
			return title(node.BoolValue())
		default:
			return contents.Render(node, nil), undefined, nil, nil
		}
	}
	v := reflect.ValueOf(value)
	switch v.Kind() {
	case reflect.String:
		text := v.String()
		raw, _ := json.Marshal(text)
		return contents.Render(content.Text(text), nil), protocol.ComputedValue{Kind: "string", Scalar: raw}, &text, nil
	case reflect.Bool:
		raw, _ := json.Marshal(v.Bool())
		return templ.NopComponent, protocol.ComputedValue{Kind: "boolean", Scalar: raw}, nil, nil
	case reflect.Slice, reflect.Array:
		items := make([]templ.Component, v.Len())
		array := protocol.ComputedArray{Length: v.Len(), Items: map[string]protocol.ComputedValue{}}
		for i := range items {
			component, wire, _, err := title(v.Index(i).Interface())
			if err != nil {
				return nil, undefined, nil, err
			}
			items[i], array.Items[strconv.Itoa(i)] = component, wire
		}
		return render.Group(items...), protocol.ComputedValue{Kind: "array", Array: &array}, nil, nil
	}
	var number float64
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		number = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		number = float64(v.Uint())
	case reflect.Float32, reflect.Float64:
		number = v.Float()
	default:
		return nil, undefined, nil, fmt.Errorf("anchor: unsupported title %T", value)
	}
	if math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991 {
		return nil, undefined, nil, fmt.Errorf("anchor: numeric title must be finite and safe")
	}
	text := themeengine.NumberString(number)
	if number == 0 && math.Signbit(number) {
		text = "-0"
	}
	return contents.Render(content.Number(number), nil), protocol.ComputedValue{Kind: "number", Number: &text}, nil, nil
}

func tag(ctx context.Context, out io.Writer, name string, attrs templ.Attributes, body templ.Component) error {
	if _, err := io.WriteString(out, "<"+name); err != nil {
		return err
	}
	if err := templ.RenderAttributes(ctx, out, attrs); err != nil {
		return err
	}
	if _, err := io.WriteString(out, ">"); err != nil {
		return err
	}
	if body != nil {
		if err := body.Render(ctx, out); err != nil {
			return err
		}
	}
	_, err := io.WriteString(out, "</"+name+">")
	return err
}
