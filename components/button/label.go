package button

import (
	"reflect"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	contentrender "github.com/haokejie/antgo-ui/internal/contents"
)

type nativeContent interface {
	AntGoButtonContent(buttonfamily.ContentPart) templ.Component
}

// templ represents absent block children by a no-op. Opaque components and
// fragments retain the regular span, and their markup is never parsed.
func prepareLabel(children []templ.Component, part buttonfamily.ContentPart) (direct, scalar bool) {
	if len(children) == 2 {
		last := reflect.ValueOf(children[1])
		if last.Kind() == reflect.Func && last.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer() {
			children = children[:1]
		}
	}
	if len(children) != 1 {
		return false, false
	}
	child := children[0]
	if label, ok := child.(contentrender.ButtonLabel); ok {
		switch label.Node.Kind() {
		case "view":
			child = label.Node.Component()
		case "number", "bool", "null":
			return true, true
		case "text":
			empty := label.Node.TextValue() == ""
			return empty, empty
		}
	}
	if node, ok := child.(nativeContent); ok {
		children[0] = node.AntGoButtonContent(part)
		return true, false
	}
	return false, false
}
