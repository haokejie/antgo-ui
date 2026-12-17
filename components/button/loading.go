package button

import (
	"bytes"
	"context"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/render"
)

type iconView struct {
	Kind    string
	Visible bool
	Content templ.Component
}

func iconClasses(v view, kind string) string {
	if kind == "default" {
		return v.FixedIcon + " " + v.Prefix + "-loading-icon"
	}
	return v.FixedIcon
}

func iconPart(kind string) string {
	if kind == "regular" {
		return "button-icon"
	}
	return "button-icon button-loading-icon"
}

// Each bounded icon branch renders once. Its inert source reserves resources and
// identity, while only the active subtree publishes styles and runtime effects.
func prepareIcons(ctx context.Context, scope *render.Scope, v view) ([]iconView, error) {
	target := ""
	if v.Loading {
		target = "default"
		if v.Props.Loading.Icon != nil {
			target = "custom"
		}
	} else if v.Props.Icon != nil {
		target = "regular"
	}
	branches := []struct {
		kind  string
		child templ.Component
	}{
		{"default", icons.Icon("loading", templ.Attributes{}, icons.Loading(templ.Attributes{}))},
		{"regular", v.Props.Icon},
		{"custom", v.Props.Loading.Icon},
	}
	result := make([]iconView, 0, len(branches))
	for _, branch := range branches {
		if branch.child == nil {
			continue
		}
		if branch.kind == "regular" && !v.Props.LoadingWhen.IsSet() && v.Props.Loading.Active && v.Props.Loading.Delay == 0 {
			continue
		}
		if branch.kind == "custom" && !v.Props.Loading.Active && !v.TransientLoading {
			continue
		}
		visible := branch.kind == target
		restore := func() {}
		if !visible {
			restore = scope.DeferStyles()
		}
		var output bytes.Buffer
		err := iconWrapper(v, branch.kind, branch.child).Render(ctx, &output)
		restore()
		if err != nil {
			return nil, err
		}
		result = append(result, iconView{Kind: branch.kind, Visible: visible, Content: templ.Raw(output.String())})
	}
	return result, nil
}
