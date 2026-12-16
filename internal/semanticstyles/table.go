package semanticstyles

import (
	"fmt"
	"github.com/haokejie/antgo-ui/semantic"
)

// TableSlots maps the native default part of each nested semantic group.
func TableSlots(value semantic.Slots) (semantic.Slots, error) {
	value = semantic.Clone(value)
	for _, pair := range [][2]string{{"header", "header.wrapper"}, {"body", "body.wrapper"}, {"pagination", "pagination.root"}} {
		alias, part := pair[0], pair[1]
		if name, present := value.ClassNames[alias]; present {
			if _, duplicate := value.ClassNames[part]; duplicate {
				return semantic.Slots{}, fmt.Errorf("table: %s and %s class names cannot be combined in one declaration", alias, part)
			}
			value.ClassNames[part] = name
			delete(value.ClassNames, alias)
		}
		if style, present := value.Styles[alias]; present {
			if _, duplicate := value.Styles[part]; duplicate {
				return semantic.Slots{}, fmt.Errorf("table: %s and %s styles cannot be combined in one declaration", alias, part)
			}
			value.Styles[part] = style
			delete(value.Styles, alias)
		}
	}
	return value, nil
}
