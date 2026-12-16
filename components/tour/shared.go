package tour

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"io"
	"strconv"

	"github.com/a-h/templ"
)

type sharedContent struct{ templ.Component }

// Shared keeps a single Go subtree mounted when consecutive steps use the
// returned node in the same Title, Description or Cover slot. ContentRole
// describes the first declaration. Leaving the slot unmounts the subtree.
func Shared(child templ.Component) content.Node {
	return content.View(&sharedContent{child})
}

type sharedSlots map[*sharedContent]Role

func (slots sharedSlots) part(role Role, n content.Node, parts map[string]string) templ.Component {
	shared, ok := n.Component().(*sharedContent)
	if !ok {
		return withRole(role, contents.Render(n, nil))
	}
	fail := func(s string) templ.Component {
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("tour: %s", s) })
	}
	if shared.Component == nil {
		return fail("nil Shared content")
	}
	if role.Part != "title" && role.Part != "description" && role.Part != "cover" {
		return fail("invalid Shared slot " + role.Part)
	}
	first, used := slots[shared]
	if !used {
		first = role
		slots[shared] = role
	}
	if first.Part != role.Part {
		return fail("Shared used in both " + first.Part + " and " + role.Part)
	}
	parts[role.Part] = strconv.Itoa(first.Step)
	if used {
		return templ.NopComponent
	}
	return withRole(role, shared.Component)
}
